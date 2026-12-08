import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";

import { Toaster } from "@/components/ui/sonner";
import { ServiceWorkerRegister } from "@/components/sw-register";
import { SpeedInsights } from "@vercel/speed-insights/next";

import "./globals.css";
import { PRINCIPAL } from "@/lib/theme";
import { scriptAppliquerTheme } from "@/lib/theme-mode";
import { scriptAppliquerAffichage } from "@/lib/affichage";
import { NOM_APPLICATION } from "@/lib/marque";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: NOM_APPLICATION,
  description: "Gestion factures et devis — auto-entrepreneur BTP",
  manifest: "/manifest.json",
  applicationName: NOM_APPLICATION,
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: NOM_APPLICATION,
    startupImage: "/icones/logo-apple-180.png",
  },
  // Icônes sous un NOUVEAU chemin (logo-*, d'après l'image originale) :
  // un téléphone garde l'icône d'accueil en cache tant que son URL ne
  // change pas — renommer est le seul moyen sûr de chasser l'ancienne.
  // Générées par scripts/icones.mjs.
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "32x32" },
      { url: "/icones/logo-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icones/logo-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icones/logo-apple-180.png", sizes: "180x180" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  // Couleur de la barre du navigateur / de la PWA selon le thème du
  // système : un bandeau bleu vif au-dessus d'une app sombre jurait.
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: PRINCIPAL },
    { media: "(prefers-color-scheme: dark)", color: "#0f1115" },
  ],
  // Nécessaire pour que env(safe-area-inset-*) soit renseigné en PWA
  // iPhone (encoche / barre home) — les paddings correspondants sont
  // appliqués dans le layout (app) et les barres fixes.
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // suppressHydrationWarning : le script ci-dessous modifie la
    // classe de <html> avant que React n'arrive, l'écart avec le HTML
    // du serveur est donc attendu.
    <html lang="fr" className={inter.variable} suppressHydrationWarning>
      <head>
        {/* Applique le thème AVANT le premier affichage. Sans ce
            script, la page s'afficherait en clair puis basculerait en
            sombre — un éclair blanc, précisément ce qu'on évite quand
            on travaille le soir. */}
        <script
          dangerouslySetInnerHTML={{ __html: scriptAppliquerTheme() }}
        />
        {/* Taille du texte et contraste choisis sur cet appareil, avant
            le premier affichage (même raison : pas de saut de taille). */}
        <script dangerouslySetInnerHTML={{ __html: scriptAppliquerAffichage() }} />
      </head>
      <body className="font-sans antialiased">
        {children}
        <Toaster />
        <ServiceWorkerRegister />
        {/* Temps réels (LCP, INP…) mesurés depuis les vrais appareils, sans donnée personnelle. */}
        <SpeedInsights />
      </body>
    </html>
  );
}
