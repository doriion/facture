"use client";

import { MessageSquare } from "lucide-react";

import { lienSms, lienSmsAvecTexte, modelesSms } from "@/lib/agenda-contact";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

/**
 * Bouton « SMS » avec des messages prêts : j'arrive, retard,
 * confirmation du rendez-vous (date et heure si connues), terminé. Le
 * texte s'ouvre dans Messages, il ne reste qu'à envoyer.
 */
export function SmsRapide({
  telephone,
  dateTexte,
  heure,
  signature,
  size = "lg",
  variant = "outline",
  className,
}: {
  telephone: string;
  /** « demain », « jeudi 12 décembre »… pour la confirmation. */
  dateTexte?: string | null;
  heure?: string | null;
  /** Signature ajoutée en fin de message (prénom, entreprise). */
  signature?: string | null;
  size?: "default" | "sm" | "lg";
  variant?: "default" | "outline" | "ghost";
  className?: string;
}) {
  const modeles = modelesSms({ signature, dateTexte, heure });
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" size={size} variant={variant} className={className}>
          <MessageSquare className="size-4" />
          SMS
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-72">
        {modeles.map((m) => (
          <DropdownMenuItem key={m.libelle} asChild>
            <a href={lienSmsAvecTexte(telephone, m.texte)} className="flex flex-col items-start gap-0.5">
              <span className="font-medium">{m.libelle}</span>
              <span className="line-clamp-2 text-xs text-muted-foreground">{m.texte}</span>
            </a>
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <a href={lienSms(telephone)}>Message libre</a>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
