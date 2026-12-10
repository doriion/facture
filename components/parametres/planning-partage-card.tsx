"use client";

import { useEffect, useState, useTransition } from "react";
import { CalendarSearch, Check, Copy, Link2Off, Loader2, MessageCircle, MessageSquare, RefreshCw, Share2 } from "lucide-react";
import QRCode from "qrcode";
import { toast } from "sonner";

import { activerLienPlanningAction, desactiverLienPlanningAction } from "@/lib/actions/planning-partage";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

/**
 * Lien de planning partagé : à envoyer aux collaborateurs et donneurs
 * d'ordre, qui voient les jours libres et occupés (sans nom de client)
 * et demandent des jours. Les demandes arrivent dans l'agenda.
 */
export function PlanningPartageCard({ lienInitial }: { lienInitial: string | null }) {
  const [lien, setLien] = useState<string | null>(lienInitial);
  const [enCours, demarrer] = useTransition();
  const [copie, setCopie] = useState(false);
  const [qr, setQr] = useState<string | null>(null);
  const [partageNatif, setPartageNatif] = useState(false);

  // Le QR code se scanne depuis un autre téléphone ; la feuille de partage
  // (SMS, WhatsApp, e-mail…) existe sur téléphone et quelques navigateurs.
  useEffect(() => {
    setPartageNatif(typeof navigator !== "undefined" && typeof navigator.share === "function");
    if (!lien) {
      setQr(null);
      return;
    }
    QRCode.toDataURL(lien, { margin: 1, width: 320, errorCorrectionLevel: "M" })
      .then(setQr)
      .catch(() => setQr(null));
  }, [lien]);

  /** Petit mot envoyé avec le lien, compréhensible sans explication. */
  const texteInvitation = lien
    ? `Bonjour, voici mon planning : ${lien}\nTouchez les jours qui vous arrangent et envoyez votre demande, je vous confirme ensuite.`
    : "";

  const partager = async () => {
    if (!lien) return;
    try {
      await navigator.share({ title: "Mon planning", text: texteInvitation });
    } catch {
      // Feuille fermée sans envoyer : rien à signaler.
    }
  };

  const activer = (regenerer: boolean) =>
    demarrer(async () => {
      const res = await activerLienPlanningAction(regenerer);
      if (!res.ok) {
        toast.error("Lien non créé", { description: res.error });
        return;
      }
      setLien(res.data);
      toast.success(regenerer ? "Nouveau lien créé — l'ancien ne fonctionne plus." : "Lien de planning créé.");
    });

  const desactiver = () =>
    demarrer(async () => {
      const res = await desactiverLienPlanningAction();
      if (!res.ok) {
        toast.error("Lien non désactivé", { description: res.error });
        return;
      }
      setLien(null);
      toast.success("Lien désactivé.");
    });

  const copier = async () => {
    if (!lien) return;
    try {
      await navigator.clipboard.writeText(lien);
      setCopie(true);
      setTimeout(() => setCopie(false), 2000);
      toast.success("Lien copié");
    } catch {
      toast.error("Impossible de copier — sélectionnez et copiez manuellement.");
    }
  };

  return (
    <Card id="planning-partage" className="scroll-mt-6">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CalendarSearch className="size-5 text-primary" />
          Planning partagé
        </CardTitle>
        <CardDescription>
          Un lien à envoyer par e-mail ou SMS à ceux qui vous font travailler. Ils voient vos jours libres et occupés,
          toujours à jour avec l&apos;agenda, sans nom de client ni adresse, et demandent les jours dont ils ont
          besoin. Vous acceptez ou refusez chaque demande depuis l&apos;agenda. Pour bloquer des jours (vacances),
          posez une indisponibilité dans l&apos;agenda.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!lien ? (
          <Button onClick={() => activer(false)} disabled={enCours}>
            {enCours ? <Loader2 className="size-4 animate-spin" /> : <CalendarSearch className="size-4" />}
            Créer mon lien de planning
          </Button>
        ) : (
          <>
            <div className="flex gap-2">
              <Input readOnly value={lien} className="font-mono text-xs" onFocus={(e) => e.currentTarget.select()} aria-label="Lien de planning" />
              <Button variant="outline" size="icon" onClick={copier} title="Copier">
                {copie ? <Check className="size-4 text-emerald-600" /> : <Copy className="size-4" />}
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              {partageNatif ? (
                <Button type="button" onClick={partager}>
                  <Share2 className="size-4" />
                  Envoyer le lien…
                </Button>
              ) : (
                <Button asChild>
                  <a href={`sms:?&body=${encodeURIComponent(texteInvitation)}`}>
                    <MessageSquare className="size-4" />
                    Envoyer par SMS
                  </a>
                </Button>
              )}
              <Button asChild variant="outline">
                <a href={`https://wa.me/?text=${encodeURIComponent(texteInvitation)}`} target="_blank" rel="noopener noreferrer">
                  <MessageCircle className="size-4" />
                  WhatsApp
                </a>
              </Button>
            </div>
            {qr && (
              <div className="flex items-center gap-4 rounded-lg border p-3">
                {/* eslint-disable-next-line @next/next/no-img-element -- image générée localement (data URL) */}
                <img src={qr} alt="QR code du lien de planning" width={112} height={112} className="size-28 shrink-0 rounded bg-white" />
                <p className="text-sm text-muted-foreground">
                  Sur place, montrez ce QR code : la personne le scanne avec l&apos;appareil photo de son téléphone et arrive directement sur votre planning.
                </p>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="outline" size="sm" disabled={enCours}>
                    <RefreshCw className="size-4" />
                    Changer de lien
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Changer de lien ?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Le lien actuel cesse tout de suite de fonctionner : il faudra renvoyer le nouveau à ceux qui
                      l&apos;utilisent. Les demandes déjà reçues restent dans l&apos;agenda.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Annuler</AlertDialogCancel>
                    <AlertDialogAction onClick={() => activer(true)}>Changer de lien</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="outline" size="sm" disabled={enCours}>
                    <Link2Off className="size-4" />
                    Désactiver
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Désactiver le lien ?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Plus personne ne verra votre planning ni ne pourra envoyer de demande avec ce lien.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Annuler</AlertDialogCancel>
                    <AlertDialogAction onClick={desactiver}>Désactiver</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
              <p className="text-xs text-muted-foreground">
                Toute personne qui a ce lien voit vos jours libres et occupés.
              </p>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
