import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  CalendarClock,
  CalendarPlus,
  FileSignature,
  FileText,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  ScrollText,
  Wrench, Navigation, Receipt } from "lucide-react";

import { getClient } from "@/lib/actions/clients";
import { statutAffichageDevis } from "@/lib/validations/devis";
import { aujourdhuiParis, dateParis } from "@/lib/dates";
import { statutAffichageFacture } from "@/lib/factures-transitions";
import { AjouterTacheButton } from "@/components/taches/ajouter-tache-button";
import { ClientFormDialog } from "@/components/clients/client-form-dialog";
import { DeleteClientDialog } from "@/components/clients/delete-client-dialog";
import { StatutBadge } from "@/components/factures/statut-badge";
import { StatutBadgeDevis } from "@/components/devis/statut-badge";
import { Button } from "@/components/ui/button";
import { ActionsFiche } from "@/components/actions-fiche";
import { adresseClient, lienAppel, lienItineraire, lienSms } from "@/lib/agenda-contact";
import { carnetEquipements } from "@/lib/equipements-client";
import { LABELS_TYPE_INTERVENTION } from "@/lib/validations/intervention";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  formatDateFr,
  formatEuros,
  formatSiret,
  TYPES_CLIENT,
} from "@/lib/format";

export const metadata = { title: "Détail client — NG Gestion" };

/**
 * Page de détail d'un client : infos + historique factures et devis.
 */
export default async function ClientDetailPage(
  props: {
    params: Promise<{ id: string }>;
  }
) {
  const params = await props.params;
  const { client, factures, devis, interventions, entretiens, contrats } = await getClient(
    params.id,
  );

  if (!client) {
    notFound();
  }
  const equipements = carnetEquipements(interventions);
  const aujourdhui = aujourdhuiParis();

  return (
    <div className="space-y-6">
      <div>
        <Button variant="ghost" size="sm" asChild className="mb-2 max-md:hidden">
          <Link href="/clients">
            <ArrowLeft className="size-4" />
            Retour aux clients
          </Link>
        </Button>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{client.nom}</h1>
            <div className="mt-1 flex items-center gap-2">
              <Badge variant="secondary">
                {TYPES_CLIENT[client.type as keyof typeof TYPES_CLIENT] ??
                  client.type}
              </Badge>
              {client.raison_sociale && (
                <span className="text-sm text-muted-foreground">
                  {client.raison_sociale}
                </span>
              )}
            </div>
          </div>
          <ActionsFiche>
            {client.telephone && (
              <Button variant="outline" asChild>
                <a href={lienAppel(client.telephone)}>
                  <Phone className="size-4" />
                  Appeler
                </a>
              </Button>
            )}
            {client.telephone && (
              <Button variant="outline" asChild>
                <a href={lienSms(client.telephone)}>
                  <MessageSquare className="size-4" />
                  SMS
                </a>
              </Button>
            )}
            {adresseClient(client) && (
              <Button variant="outline" asChild>
                <a href={lienItineraire(adresseClient(client)!)} target="_blank" rel="noopener">
                  <Navigation className="size-4" />
                  Itinéraire
                </a>
              </Button>
            )}
            <Button asChild>
              <Link href={`/interventions/nouvelle?client=${client.id}`}>
                <CalendarPlus className="size-4" />
                Planifier une intervention
              </Link>
            </Button>
            {client.est_donneur_ordre && (
              <Button variant="outline" asChild>
                <Link href={`/factures/releve?donneur=${client.id}`}>
                  <Receipt className="size-4" />
                  Préparer le relevé
                </Link>
              </Button>
            )}
            <Button variant="outline" asChild>
              <Link href={`/contrats/nouveau?client=${client.id}`}>
                <ScrollText className="size-4" />
                Créer un contrat
              </Link>
            </Button>
            <AjouterTacheButton
              lienLabel={client.nom}
              clientId={client.id}
            />
            <ClientFormDialog
              client={client}
              trigger={<Button variant="outline">Modifier</Button>}
            />
            <DeleteClientDialog
              clientId={client.id}
              clientNom={client.nom}
              trigger={<Button variant="outline">Supprimer</Button>}
            />
          </ActionsFiche>
        </div>
      </div>

      {/* Téléphone : appeler / y aller en un tap, en tête de fiche */}
      {(client.telephone || adresseClient(client)) && (
        <div className="flex gap-2 md:hidden">
          {client.telephone && (
            <>
              <Button asChild variant="outline" size="lg" className="flex-1">
                <a href={lienAppel(client.telephone)}>
                  <Phone className="size-4" />
                  Appeler
                </a>
              </Button>
              <Button asChild variant="outline" size="lg" className="flex-1">
                <a href={lienSms(client.telephone)}>
                  <MessageSquare className="size-4" />
                  SMS
                </a>
              </Button>
            </>
          )}
          {adresseClient(client) && (
            <Button asChild variant="outline" size="lg" className="flex-1">
              <a href={lienItineraire(adresseClient(client)!)} target="_blank" rel="noopener">
                <MapPin className="size-4" />
                Y aller
              </a>
            </Button>
          )}
        </div>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Coordonnées</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {(client.adresse_ligne1 || client.code_postal || client.ville) && (
              <div className="flex gap-2">
                <MapPin className="size-4 shrink-0 text-muted-foreground" />
                <div>
                  {client.adresse_ligne1 && <p>{client.adresse_ligne1}</p>}
                  {client.adresse_ligne2 && <p>{client.adresse_ligne2}</p>}
                  {(client.code_postal || client.ville) && (
                    <p>
                      {client.code_postal} {client.ville}
                    </p>
                  )}
                  {client.pays && client.pays !== "France" && (
                    <p>{client.pays}</p>
                  )}
                </div>
              </div>
            )}
            {client.email && (
              <div className="flex gap-2">
                <Mail className="size-4 shrink-0 text-muted-foreground" />
                <a
                  href={`mailto:${client.email}`}
                  className="hover:underline"
                >
                  {client.email}
                </a>
              </div>
            )}
            {client.telephone && (
              <div className="flex gap-2">
                <Phone className="size-4 shrink-0 text-muted-foreground" />
                <a
                  href={lienAppel(client.telephone)}
                  className="hover:underline"
                >
                  {client.telephone}
                </a>
              </div>
            )}
            {client.siret && (
              <div className="border-t pt-3">
                <p className="text-xs text-muted-foreground">SIRET</p>
                <p className="font-mono text-sm">
                  {formatSiret(client.siret)}
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Notes</CardTitle>
          </CardHeader>
          <CardContent>
            {client.notes ? (
              <p className="whitespace-pre-wrap text-sm">{client.notes}</p>
            ) : (
              <p className="text-sm text-muted-foreground">Aucune note.</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Terrain : ce qui a été fait chez ce client, sur quel matériel,
          et l'entretien prévu — avant les documents comptables. */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Wrench className="size-5 text-primary" />
            Interventions
          </CardTitle>
          <CardDescription>
            {interventions.length === 0
              ? "Aucune intervention enregistrée chez ce client."
              : `${interventions.length} intervention${interventions.length > 1 ? "s" : ""}, la plus récente en premier.`}
          </CardDescription>
        </CardHeader>
        {interventions.length > 0 && (
          <CardContent>
            <ul className="divide-y">
              {interventions.map((i) => {
                const materiel = [i.equipement_marque, i.equipement_modele, i.equipement_num_serie]
                  .filter(Boolean)
                  .join(" · ");
                return (
                  <li key={i.id}>
                    <Link href={`/interventions/${i.id}`} className="block py-2.5 text-sm hover:bg-accent/40">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium">
                          {LABELS_TYPE_INTERVENTION[i.type as keyof typeof LABELS_TYPE_INTERVENTION] ?? i.type}{" "}
                          {i.date_fin && i.date_fin !== i.date_intervention
                            ? `du ${formatDateFr(i.date_intervention)} au ${formatDateFr(i.date_fin)}`
                            : `du ${formatDateFr(i.date_intervention)}`}
                        </span>
                        {i.facture ? (
                          <span className="shrink-0 font-mono text-xs text-muted-foreground">{i.facture.numero}</span>
                        ) : i.date_intervention <= aujourdhui ? (
                          <Badge variant="outline" className="shrink-0 font-normal text-muted-foreground">
                            Non facturée
                          </Badge>
                        ) : null}
                      </div>
                      {i.description && (
                        <p className="line-clamp-2 text-xs text-muted-foreground">{i.description}</p>
                      )}
                      {materiel && <p className="text-xs text-muted-foreground">{materiel}</p>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </CardContent>
        )}
      </Card>

      {(equipements.length > 0 || entretiens.length > 0 || contrats.length > 0) && (
        <div className="grid gap-6 md:grid-cols-2">
          {equipements.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Wrench className="size-5 text-primary" />
                  Carnet d&apos;entretien
                </CardTitle>
                <CardDescription>
                  Un carnet par matériel (marque, modèle, n° de série), avec l&apos;historique des passages et des fluides.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="divide-y text-sm">
                  {equipements.map((e) => (
                    <li key={e.cle} className="py-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="font-medium">
                            {[e.marque, e.modele].filter(Boolean).join(" ") || "Matériel"}
                            {e.fluide ? ` · ${e.fluide}` : ""}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {e.numSerie ? `N° de série ${e.numSerie} · ` : ""}
                            {e.nbInterventions} passage{e.nbInterventions > 1 ? "s" : ""}
                            {e.kgAjoute > 0 || e.kgRecupere > 0
                              ? ` · fluide : ${e.kgAjoute} kg ajoutés, ${e.kgRecupere} kg récupérés`
                              : ""}
                          </p>
                        </div>
                        {/* Même client, même matériel, date à poser. */}
                        <Button asChild size="sm" variant="outline">
                          <Link href={`/interventions/nouvelle?source=${e.interventions[0]!.id}`}>
                            <CalendarPlus className="size-4" />
                            Planifier
                          </Link>
                        </Button>
                      </div>
                      <ul className="mt-2 space-y-1 border-l-2 border-muted pl-3">
                        {e.interventions.slice(0, 5).map((i) => (
                          <li key={i.id} className="text-xs">
                            <Link href={`/interventions/${i.id}`} className="hover:underline">
                              <span className="font-medium text-foreground">{formatDateFr(i.date_intervention)}</span>
                              <span className="text-muted-foreground">
                                {" · "}
                                {LABELS_TYPE_INTERVENTION[i.type as keyof typeof LABELS_TYPE_INTERVENTION] ?? i.type}
                                {i.description ? ` — ${i.description}` : ""}
                                {Number(i.fluide_frigo_kg_ajoute ?? 0) > 0 ? ` · +${i.fluide_frigo_kg_ajoute} kg` : ""}
                                {Number(i.fluide_frigo_kg_recupere ?? 0) > 0 ? ` · −${i.fluide_frigo_kg_recupere} kg récupérés` : ""}
                                {i.facture ? ` · ${i.facture.numero}` : ""}
                              </span>
                            </Link>
                          </li>
                        ))}
                        {e.interventions.length > 5 && (
                          <li className="text-xs text-muted-foreground">
                            + {e.interventions.length - 5} passage{e.interventions.length - 5 > 1 ? "s" : ""} plus ancien{e.interventions.length - 5 > 1 ? "s" : ""}
                          </li>
                        )}
                      </ul>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}

          {(entretiens.length > 0 || contrats.length > 0) && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <CalendarClock className="size-5 text-primary" />
                  Entretien
                </CardTitle>
                <CardDescription>Visites prévues et contrats signés.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                {entretiens.map((e) => (
                  <Link key={e.id} href={`/maintenance/${e.id}`} className="block rounded-md border p-2 hover:bg-accent/40">
                    <p className="font-medium">{e.intitule || e.equipement || "Entretien"}</p>
                    <p className="text-xs text-muted-foreground">
                      {e.prochaine_visite
                        ? e.prochaine_visite < aujourdhui
                          ? `Visite en retard depuis le ${formatDateFr(e.prochaine_visite)}`
                          : `Prochaine visite le ${formatDateFr(e.prochaine_visite)}`
                        : e.statut === "actif"
                          ? "Visite à convenir avec le client"
                          : "Pas de visite planifiée"}
                      {e.statut !== "actif" ? ` · ${e.statut}` : ""}
                    </p>
                  </Link>
                ))}
                {contrats.map((c) => (
                  <Link key={c.id} href={`/contrats/${c.id}`} className="block rounded-md border p-2 hover:bg-accent/40">
                    <p className="font-medium">Contrat {c.numero ?? ""}</p>
                    <p className="text-xs text-muted-foreground">
                      {c.statut}
                      {c.signed_at ? ` · signé le ${formatDateFr(dateParis(c.signed_at))}` : ""}
                    </p>
                  </Link>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="size-5 text-primary" />
            Factures
          </CardTitle>
          <CardDescription>
            {factures.length} facture{factures.length > 1 ? "s" : ""} enregistrée
            {factures.length > 1 ? "s" : ""}.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {factures.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Aucune facture pour ce client.
            </p>
          ) : (
            <>
            {/* Téléphone : cartes (le tableau débordait) */}
            <ul className="divide-y md:hidden">
              {factures.map((f) => (
                <li key={f.id}>
                  <Link href={`/factures/${f.id}`} className="flex items-center justify-between gap-3 py-3">
                    <span className="min-w-0">
                      <span className="block font-mono text-sm font-medium">{f.numero}</span>
                      <span className="block text-xs text-muted-foreground">{formatDateFr(f.date_emission)}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <StatutBadge statut={statutAffichageFacture(f, aujourdhuiParis())} />
                      <span className="tabular-nums">
                        {f.type_facture === "avoir" ? "− " : ""}
                        {formatEuros(Number(f.total_ht))}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <Table className="max-md:hidden">
              <TableHeader>
                <TableRow>
                  <TableHead>Numéro</TableHead>
                  <TableHead>Émission</TableHead>
                  <TableHead>Statut</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {factures.map((f) => {
                  const statutAffiche = statutAffichageFacture(f, aujourdhuiParis());
                  return (
                    <TableRow key={f.id}>
                      <TableCell className="font-mono text-sm">
                        <Link
                          href={`/factures/${f.id}`}
                          className="hover:underline"
                        >
                          {f.numero}
                        </Link>
                      </TableCell>
                      <TableCell>{formatDateFr(f.date_emission)}</TableCell>
                      <TableCell>
                        <StatutBadge statut={statutAffiche} />
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {f.type_facture === "avoir" ? "− " : ""}
                        {formatEuros(Number(f.total_ht))}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileSignature className="size-5 text-primary" />
            Devis
          </CardTitle>
          <CardDescription>
            {devis.length} devis enregistré{devis.length > 1 ? "s" : ""}.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {devis.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Aucun devis pour ce client.
            </p>
          ) : (
            <>
            <ul className="divide-y md:hidden">
              {devis.map((d) => (
                <li key={d.id}>
                  <Link href={`/devis/${d.id}`} className="flex items-center justify-between gap-3 py-3">
                    <span className="min-w-0">
                      <span className="block font-mono text-sm font-medium">{d.numero}</span>
                      <span className="block text-xs text-muted-foreground">
                        {formatDateFr(d.date_emission)} · valable jusqu&apos;au {formatDateFr(d.date_validite)}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <StatutBadgeDevis statut={statutAffichageDevis(d.statut, d.date_validite)} />
                      <span className="tabular-nums">{formatEuros(Number(d.total_ht))}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <Table className="max-md:hidden">
              <TableHeader>
                <TableRow>
                  <TableHead>Numéro</TableHead>
                  <TableHead>Émission</TableHead>
                  <TableHead>Validité</TableHead>
                  <TableHead>Statut</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {devis.map((d) => (
                  <TableRow key={d.id}>
                    <TableCell className="font-mono text-sm">
                      <Link
                        href={`/devis/${d.id}`}
                        className="hover:underline"
                      >
                        {d.numero}
                      </Link>
                    </TableCell>
                    <TableCell>{formatDateFr(d.date_emission)}</TableCell>
                    <TableCell>{formatDateFr(d.date_validite)}</TableCell>
                    <TableCell>
                      <StatutBadgeDevis
                        statut={statutAffichageDevis(
                          d.statut,
                          d.date_validite,
                        )}
                      />
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatEuros(Number(d.total_ht))}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
