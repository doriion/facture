import "server-only";

import { randomUUID } from "node:crypto";

import { createServiceClient } from "@/lib/supabase/service";
import { aujourdhuiParis } from "@/lib/dates";
import { ajouterJours, libelleJour } from "@/lib/agenda-vues";
import { heureLisible } from "@/lib/visite-entretien";
import { normaliserHoraires } from "@/lib/horaires-visites";
import { nomExpediteur, occupationsAgenda, type Profil } from "@/lib/visites/proposer";
import {
  chantierDuJour,
  HORIZON_PLANNING_JOURS,
  MAX_DEMANDES_EN_ATTENTE,
  couleurProposee,
  creneauDesHoraires,
  demiJournees,
  horairesDuJour,
  journeeParDefaut,
  libelleCreneau,
  joursPlanning,
  type DemandePlanning,
  type DemiJournees,
  type JourPlanning,
} from "@/lib/planning-partage";
import { buildDemandePlanningEmail, isEmailConfigured, sendEmail } from "@/lib/email";
import { envoyerNotification, pushConfigure } from "@/lib/push/envoi";

export type PlanningPublic = {
  etat: "ok" | "introuvable" | "indisponible";
  prestataireNom: string;
  jours: JourPlanning[];
  /** Jours travaillés (1 = lundi … 7 = dimanche) : colonnes du calendrier. */
  joursTravailles: number[];
  journee: { debut: string; fin: string };
  /** Créneaux prêts à cocher : journée, matin, après-midi. */
  creneaux: DemiJournees;
  /** Couleur proposée à un nouveau demandeur (libre parmi les demandes en attente). */
  couleurProposee: string;
};

type Resolu = { pub: PlanningPublic; profil: Profil | null; nbEnAttente: number };

/**
 * Planning d'un artisan par le jeton de son lien public — CÔTÉ SERVEUR
 * UNIQUEMENT (service role). Rien de ce qui sort d'ici ne porte un nom
 * de client, une adresse ou un intitulé de rendez-vous : seulement
 * l'état de chaque jour et les heures prises.
 */
async function resoudre(token: string): Promise<Resolu> {
  const vide: PlanningPublic = {
    etat: "introuvable",
    prestataireNom: "Votre artisan",
    jours: [],
    joursTravailles: [1, 2, 3, 4, 5],
    journee: journeeParDefaut(),
    creneaux: demiJournees(),
    couleurProposee: couleurProposee([]),
  };
  if (!token || token.length < 16) return { pub: vide, profil: null, nbEnAttente: 0 };
  let service: ReturnType<typeof createServiceClient>;
  try {
    service = createServiceClient();
  } catch (e) {
    console.error("Lien public planning — service indisponible :", e);
    return { pub: { ...vide, etat: "indisponible" }, profil: null, nbEnAttente: 0 };
  }
  const { data: profil, error } = await service.from("profil_entreprise").select("*").eq("planning_token", token).maybeSingle();
  if (error) return { pub: { ...vide, etat: "indisponible" }, profil: null, nbEnAttente: 0 };
  if (!profil) return { pub: vide, profil: null, nbEnAttente: 0 };

  const depuis = ajouterJours(aujourdhuiParis(), 1);
  const jusquau = ajouterJours(depuis, HORIZON_PLANNING_JOURS - 1);
  const horaires = normaliserHoraires(profil.horaires_visites);
  const [occupations, { data: demandes }] = await Promise.all([
    occupationsAgenda(service, profil.user_id, depuis, jusquau, undefined, profil.external_calendar_url),
    service
      .from("demandes_planning")
      .select("date_jour, heure_debut, heure_fin, couleur")
      .eq("user_id", profil.user_id)
      .eq("statut", "en_attente")
      .gte("date_jour", depuis),
  ]);
  return {
    profil,
    nbEnAttente: demandes?.length ?? 0,
    pub: {
      etat: "ok",
      prestataireNom: nomExpediteur(profil),
      jours: joursPlanning({
        depuis,
        jours: HORIZON_PLANNING_JOURS,
        occupations,
        demandes: (demandes ?? []).map((d) => ({ date: d.date_jour, debut: d.heure_debut, fin: d.heure_fin })),
        horaires,
      }),
      joursTravailles: horaires.jours,
      journee: journeeParDefaut(horaires),
      creneaux: demiJournees(horaires),
      couleurProposee: couleurProposee((demandes ?? []).map((d) => d.couleur)),
    },
  };
}

export async function getPlanningParToken(token: string): Promise<PlanningPublic> {
  return (await resoudre(token)).pub;
}

export type ResultatDemande =
  | { ok: true; jours: string[]; lot_id: string; couleur: string }
  | { ok: false; error: string; code: 400 | 404 | 409 | 429 | 503 };

/**
 * Demande de jours depuis le lien public : chaque jour est revérifié
 * contre l'agenda du moment, puis la demande attend la réponse de
 * l'artisan (e-mail + notification). Rien n'entre dans l'agenda avant
 * qu'il accepte.
 */
export async function demanderJours(token: string, demande: DemandePlanning): Promise<ResultatDemande> {
  const { pub, profil, nbEnAttente } = await resoudre(token);
  if (pub.etat === "indisponible") {
    return { ok: false, code: 503, error: "Service momentanément indisponible — réessayez dans quelques minutes." };
  }
  if (pub.etat !== "ok" || !profil) return { ok: false, code: 404, error: "Ce lien n'est plus valable." };

  const jours = [...new Set(demande.jours)].sort();
  // Chaque jour est revérifié pour le créneau demandé : la journée
  // entière exige un jour vide ; une demi-journée, que cette moitié soit libre.
  const libres = new Map(pub.jours.filter((j) => j.etat === "libre").map((j) => [j.date, j.libres ?? ["journee"]]));
  const pris = jours.filter((j) => !libres.get(j)?.includes(creneauDesHoraires(horairesDuJour(demande, j), pub.creneaux)));
  if (pris.length > 0) {
    return {
      ok: false,
      code: 409,
      error: `${pris.map((j) => libelleJour(j)).join(", ")} : ${pris.length > 1 ? "ces jours ne sont plus libres" : "ce jour n'est plus libre"} pour ce créneau. Le planning vient d'être mis à jour.`,
    };
  }
  if (nbEnAttente + jours.length > MAX_DEMANDES_EN_ATTENTE) {
    return { ok: false, code: 429, error: `Trop de demandes en attente : contactez directement ${pub.prestataireNom}.` };
  }

  const service = createServiceClient();
  const lot_id = randomUUID();
  const contact = demande.contact?.trim() || null;
  const message = demande.message?.trim() || null;
  // Jamais sans couleur : celle choisie, sinon celle proposée (libre),
  // renvoyée au visiteur qui la garde pour ses demandes suivantes.
  const couleur = demande.couleur?.trim() ? couleurProposee([], demande.couleur) : pub.couleurProposee;
  const { error } = await service.from("demandes_planning").insert(
    jours.map((date_jour) => ({
      user_id: profil.user_id,
      lot_id,
      date_jour,
      heure_debut: `${horairesDuJour(demande, date_jour).debut}:00`,
      heure_fin: `${horairesDuJour(demande, date_jour).fin}:00`,
      demandeur_nom: demande.nom.trim(),
      demandeur_contact: contact,
      message,
      couleur,
      ...chantierDuJour(demande, date_jour),
    })),
  );
  if (error) {
    // 23505 : quelqu'un vient de demander l'un de ces jours.
    if (error.code === "23505") {
      return { ok: false, code: 409, error: "L'un de ces jours vient d'être demandé par quelqu'un d'autre. Le planning vient d'être mis à jour." };
    }
    return { ok: false, code: 503, error: "La demande n'a pas pu être enregistrée — réessayez dans quelques minutes." };
  }

  // Chaque jour avec son créneau (« le matin ») quand ils diffèrent ;
  // sinon le créneau commun une seule fois.
  const creneauxJours = jours.map((j) => libelleCreneau(horairesDuJour(demande, j), pub.creneaux));
  const memeCreneau = creneauxJours.every((c) => c === creneauxJours[0]);
  // Même chose pour le chantier : commun (en tête) ou propre à chaque jour.
  const chantiersJours = jours.map((j) => chantierDuJour(demande, j));
  const memeChantier = chantiersJours.every((c) => c.chantier === chantiersJours[0]!.chantier && c.adresse === chantiersJours[0]!.adresse);
  const chantier = memeChantier ? chantiersJours[0]!.chantier : null;
  const adresse = memeChantier ? chantiersJours[0]!.adresse : null;
  const joursTexte = jours.map((j, i) => {
    const creneau = memeCreneau ? "" : ` (${creneauxJours[i]})`;
    const lieu = memeChantier ? "" : [chantiersJours[i]!.chantier, chantiersJours[i]!.adresse].filter(Boolean).join(", ");
    return `${libelleJour(j)}${creneau}${lieu ? ` — ${lieu}` : ""}`;
  });
  const plage = memeCreneau ? `${creneauxJours[0]} (${heureLisible(demande.debut)} – ${heureLisible(demande.fin)})` : "selon le jour";
  const titre = `${demande.nom.trim()} demande ${jours.length > 1 ? `${jours.length} jours` : "un jour"}`;
  const corps = `${[chantier, joursTexte.join(", ")].filter(Boolean).join(" — ")}, ${plage}.`;
  try {
    if (profil.email_pro && isEmailConfigured()) {
      const email = buildDemandePlanningEmail({ titre, corps, nom: demande.nom.trim(), contact, message, chantier, adresse, joursTexte, plage });
      await sendEmail({ to: profil.email_pro, subject: email.subject, html: email.html, text: email.text });
    }
    if (pushConfigure()) {
      const { data: abonnements } = await service
        .from("push_abonnements")
        .select("endpoint, p256dh, auth")
        .eq("user_id", profil.user_id);
      for (const a of abonnements ?? []) {
        // Deux boutons sous la notification (Android, bureau) : la réponse
        // part sans ouvrir l'application. Sans boutons (iPhone), le clic ouvre l'agenda.
        const r = await envoyerNotification(a, {
          titre,
          corps,
          url: "/agenda",
          tag: `planning-${lot_id}`,
          actions: [
            { action: "accepter", title: "Accepter" },
            { action: "refuser", title: "Refuser" },
          ],
          data: { lot_id },
        });
        if (r.resultat === "expire") {
          await service.from("push_abonnements").delete().eq("endpoint", a.endpoint).eq("user_id", profil.user_id);
        }
      }
    }
  } catch (e) {
    // La demande est enregistrée : un avis qui ne part pas ne l'annule pas.
    console.error("Planning partagé — avis à l'artisan non parti :", e);
  }
  return { ok: true, jours, lot_id, couleur };
}

export type StatutDemandePublique = { lot_id: string; date_jour: string; heure_debut: string; heure_fin: string; statut: string };

/**
 * Où en sont les demandes d'un visiteur : seulement celles dont il
 * connaît les identifiants de lot (gardés sur son téléphone). Rien
 * d'autre ne sort — ni nom, ni les demandes des autres.
 */
export async function statutsDemandes(token: string, lotIds: string[]): Promise<StatutDemandePublique[]> {
  const { pub, profil } = await resoudre(token);
  if (pub.etat !== "ok" || !profil || lotIds.length === 0) return [];
  const service = createServiceClient();
  const { data } = await service
    .from("demandes_planning")
    .select("lot_id, date_jour, heure_debut, heure_fin, statut")
    .eq("user_id", profil.user_id)
    .in("lot_id", lotIds.slice(0, 50))
    .order("date_jour");
  return (data ?? []).map((d) => ({ ...d, heure_debut: d.heure_debut.slice(0, 5), heure_fin: d.heure_fin.slice(0, 5) }));
}

/**
 * Le visiteur retire une demande encore en attente (il connaît son
 * identifiant de lot, gardé sur son téléphone) : le créneau redevient
 * libre sur le lien. Une demande déjà traitée ne bouge pas.
 */
export async function annulerDemande(token: string, lotId: string, dateJour: string): Promise<{ ok: boolean; annulee: boolean }> {
  const { pub, profil } = await resoudre(token);
  if (pub.etat !== "ok" || !profil) return { ok: false, annulee: false };
  const service = createServiceClient();
  const { data, error } = await service
    .from("demandes_planning")
    .delete()
    .eq("user_id", profil.user_id)
    .eq("lot_id", lotId)
    .eq("date_jour", dateJour)
    .eq("statut", "en_attente")
    .select("id");
  if (error) return { ok: false, annulee: false };
  return { ok: true, annulee: (data ?? []).length > 0 };
}
