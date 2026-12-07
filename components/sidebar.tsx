"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, ChevronRight } from "lucide-react";

import { cn } from "@/lib/utils";
import { NAV_ITEMS } from "@/lib/constants";
import { LogoMarque } from "@/components/logo-marque";
import { NOM_APPLICATION } from "@/lib/marque";

/**
 * Sidebar de navigation principale. Met en surbrillance la route active.
 * `badgeTaches` : nombre de tâches du jour/en retard, affiché sur
 * l'entrée « À faire ».
 */
export function Sidebar({ badgeTaches = 0 }: { badgeTaches?: number }) {
  const pathname = usePathname();
  const visibles = NAV_ITEMS.filter((item) => !item.mobileSeulement);
  const principaux = visibles.filter((item) => !item.secondaire);
  const secondaires = visibles.filter((item) => item.secondaire);
  const estActif = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  // « Plus » : replié, sauf si l'écran courant s'y trouve.
  const [plusOuvert, setPlusOuvert] = useState(() => secondaires.some((item) => estActif(item.href)));

  const lien = (item: (typeof NAV_ITEMS)[number]) => {
    const isActive = estActif(item.href);
    const Icon = item.icon;
    return (
      <Link
        key={item.href}
        href={item.href}
        className={cn(
          "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
          isActive
            ? "bg-primary text-primary-foreground"
            : "text-foreground/80 hover:bg-accent hover:text-accent-foreground",
        )}
      >
        <Icon className="size-4 shrink-0" />
        <span className="truncate">{item.label}</span>
        {item.href === "/taches" && badgeTaches > 0 && (
          <span
            className={cn(
              "ml-auto rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums",
              isActive ? "bg-primary-foreground/20" : "bg-destructive text-destructive-foreground",
            )}
          >
            {badgeTaches}
          </span>
        )}
      </Link>
    );
  };

  return (
    <aside className="hidden w-64 shrink-0 flex-col border-r bg-card md:flex">
      <div className="flex h-16 items-center border-b px-6">
        <Link href="/dashboard" className="flex items-center gap-2">
          <LogoMarque taille={32} />
          <span className="text-base font-semibold">{NOM_APPLICATION}</span>
        </Link>
      </div>
      <nav className="flex-1 space-y-1 overflow-y-auto p-3">
        {principaux.map(lien)}
        {secondaires.length > 0 && (
          <div className="pt-2">
            <button
              type="button"
              onClick={() => setPlusOuvert((v) => !v)}
              aria-expanded={plusOuvert}
              className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-accent-foreground"
            >
              {plusOuvert ? <ChevronDown className="size-4 shrink-0" /> : <ChevronRight className="size-4 shrink-0" />}
              Plus
              {!plusOuvert && <span className="ml-auto text-xs">{secondaires.length}</span>}
            </button>
            {plusOuvert && <div className="mt-1 space-y-1">{secondaires.map(lien)}</div>}
          </div>
        )}
      </nav>
      <div className="border-t p-3 text-xs text-muted-foreground">
        <p>Auto-entrepreneur BTP</p>
        <p className="mt-0.5">Franchise TVA — art. L.223-3 CIBS</p>
      </div>
    </aside>
  );
}
