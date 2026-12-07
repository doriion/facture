import { aujourdhuiParis } from "@/lib/dates";
import { TuilesAccueil } from "@/components/accueil/tuiles-accueil";
import { PushBanniere } from "@/components/push-banniere";

export const metadata = { title: "Accueil — NG Gestion" };

/**
 * Accueil du téléphone : de grandes tuiles vers les écrans et les
 * actions choisis par l'utilisateur (mémorisés sur l'appareil). Aucune
 * lecture en base : la page est légère, mise en cache par le service
 * worker et s'affiche instantanément à l'ouverture de l'app.
 */
export default function AccueilPage() {
  return (
    <div className="space-y-4">
      {/* Tant que ce téléphone n'est pas abonné, les rappels et le récap du
          matin ne lui parviennent pas : proposé ici sans « plus tard ». */}
      <PushBanniere persistante />
      <TuilesAccueil dateDuJour={aujourdhuiParis()} />
    </div>
  );
}
