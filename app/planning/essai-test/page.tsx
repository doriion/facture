import { DemandePlanningForm } from "@/components/planning/demande-planning-form";
import { joursPlanning, demiJournees, COULEURS_DEMANDE } from "@/lib/planning-partage";
export const dynamic = "force-dynamic";
export default function P() {
  const jours = joursPlanning({ depuis: "2026-12-14", jours: 14, occupations: [
    { date_start: "2026-12-14", date_end: "2026-12-14", heure_debut: "08:00:00", heure_fin: "11:30:00" },
    { date_start: "2026-12-15", date_end: "2026-12-15", heure_debut: "14:00:00", heure_fin: "16:00:00" },
  ], demandes: ["2026-12-16", { date: "2026-12-17", debut: "08:00:00", fin: "12:00:00" }] });
  return (
    <main className="p-4 max-w-2xl mx-auto">
      <DemandePlanningForm token="abcdefghijklmnopqrstuvwxyz" jours={jours} joursTravailles={[1,2,3,4,5]} creneaux={demiJournees()} prestataireNom="Nathan" couleurProposee={COULEURS_DEMANDE[1]!.hex} />
    </main>
  );
}
