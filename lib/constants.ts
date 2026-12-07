/**
 * Constantes partagées (libellés, configuration UI).
 */

import type { LucideIcon } from "lucide-react";
import {
  LayoutGrid,
  LayoutDashboard,
  ListTodo,
  FileText,
  FileSignature,
  Users,
  Package,
  Wrench,
  Snowflake,
  CalendarClock,
  CalendarDays,
  ScrollText,
  FileSpreadsheet,
  Settings,
  TrendingUp,
} from "lucide-react";

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  description?: string;
  /** Écran pensé pour le téléphone : absent de la barre latérale (PC). */
  mobileSeulement?: boolean;
  /** Écran occasionnel : rangé sous « Plus » dans la barre latérale (PC). */
  secondaire?: boolean;
};

/**
 * Navigation latérale principale (sidebar).
 * Ordre = ordre d'affichage.
 */
export const NAV_ITEMS: NavItem[] = [
  {
    href: "/accueil",
    label: "Accueil",
    icon: LayoutGrid,
    description: "Grandes tuiles vers vos écrans (téléphone)",
    mobileSeulement: true,
  },
  {
    href: "/dashboard",
    secondaire: true,
    label: "Tableau de bord",
    icon: LayoutDashboard,
  },
  {
    href: "/taches",
    label: "À faire",
    icon: ListTodo,
    description: "Pense-bête : notes, photos, rappels",
  },
  {
    href: "/agenda",
    label: "Agenda",
    icon: CalendarDays,
    description: "Vue calendrier des interventions et facturation",
  },
  {
    href: "/factures",
    label: "Factures",
    icon: FileText,
    description: "Factures et encaissements",
  },
  {
    href: "/devis",
    label: "Devis",
    icon: FileSignature,
    description: "Devis et signature en ligne",
  },
  {
    href: "/clients",
    label: "Clients",
    icon: Users,
    description: "Fiches, historique, contacts",
  },
  {
    href: "/produits",
    secondaire: true,
    label: "Catalogue",
    icon: Package,
    description: "Prestations et tarifs",
  },
  {
    href: "/interventions",
    label: "Interventions",
    icon: Wrench,
    description: "Suivi chantiers + fluides frigo",
  },
  {
    href: "/fiches-gaz",
    secondaire: true,
    label: "Fiches gaz",
    icon: Snowflake,
    description: "CERFA 15497 et bons de réception, signature du client",
  },
  {
    href: "/contrats",
    secondaire: true,
    label: "Contrats d'entretien",
    icon: ScrollText,
    description: "Contrats signés en ligne et calculateur",
  },
  {
    href: "/maintenance",
    secondaire: true,
    label: "Échéancier des visites",
    icon: CalendarClock,
    description: "Prochaines visites d'entretien à planifier",
  },
  {
    href: "/exports",
    secondaire: true,
    label: "Export URSSAF",
    icon: FileSpreadsheet,
    description: "CSV trimestriel pour déclaration",
  },
  {
    href: "/marges",
    secondaire: true,
    label: "Marges",
    icon: TrendingUp,
    description: "Par chantier et par mois (interne)",
  },
  {
    href: "/parametres",
    label: "Paramètres",
    icon: Settings,
  },
];

// Les seuils micro-entreprise (franchise TVA, plafond micro) sont
// désormais centralisés dans lib/seuils-micro.ts — à vérifier chaque
// année en loi de finances.
