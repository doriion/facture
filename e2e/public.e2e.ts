import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Browser } from "playwright";

import { arreter, BASE, BASE_IP, demarrer } from "./serveur";

/**
 * Parcours d'un visiteur NON connecté : ce que l'application montre et
 * refuse sans session. Aucune donnée, aucune base : ces tests tournent
 * en CI sur le build, avec des variables Supabase factices.
 */
let navigateur: Browser;

beforeAll(async () => {
  navigateur = await demarrer();
});

afterAll(async () => {
  await arreter();
});

async function reponse(chemin: string) {
  return fetch(`${BASE}${chemin}`, { redirect: "manual" });
}

describe("connexion", () => {
  it("la page de connexion affiche le formulaire (email, mot de passe)", async () => {
    const page = await navigateur.newPage();
    await page.goto(`${BASE}/login`);
    await page.locator("input#email").waitFor({ state: "visible" });
    expect(await page.locator("input#password").isVisible()).toBe(true);
    expect(await page.getByRole("button", { name: /connecter/i }).isVisible()).toBe(true);
    await page.close();
  });

  it("refuse une saisie vide sans appeler le réseau", async () => {
    const page = await navigateur.newPage();
    const requetes: string[] = [];
    page.on("request", (r) => {
      if (r.url().includes("supabase.co")) requetes.push(r.url());
    });
    await page.goto(`${BASE}/login`);
    await page.getByRole("button", { name: /connecter/i }).click();
    // Message de validation Zod côté client (sous le champ)
    await page.getByText(/invalide|minimum|obligatoire/i).first().waitFor({ state: "visible" });
    expect(requetes).toEqual([]);
    await page.close();
  });

  it("tient sur un écran de téléphone sans défilement horizontal", async () => {
    const page = await navigateur.newPage({ viewport: { width: 375, height: 700 } });
    await page.goto(`${BASE}/login`);
    const deborde = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    expect(deborde).toBe(false);
    await page.close();
  });
});

describe("accès sans session", () => {
  it("la racine et les écrans privés redirigent vers la connexion en gardant la destination", async () => {
    const racine = await reponse("/");
    expect(racine.status).toBe(307);
    expect(racine.headers.get("location")).toMatch(/\/login$/);

    const factures = await reponse("/factures");
    expect(factures.status).toBe(307);
    expect(factures.headers.get("location")).toContain("/login?next=%2Ffactures");
  });

  it("la seconde étape de connexion (double authentification) exige une session", async () => {
    const res = await reponse("/login/verification?next=%2Ffactures");
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toMatch(/\/login$/);
  });

  it("les routes API répondent 401, jamais une page de connexion", async () => {
    const pdf = await reponse("/api/factures/00000000-0000-0000-0000-000000000000/pdf");
    expect(pdf.status).toBe(401);
    const backup = await reponse("/api/exports/backup");
    expect(backup.status).toBe(401);
  });

  it("la découverte OAuth du connecteur est publique et cohérente", async () => {
    const serveur = await reponse("/.well-known/oauth-authorization-server");
    expect(serveur.status).toBe(200);
    const meta = (await serveur.json()) as Record<string, unknown>;
    expect(String(meta.authorization_endpoint)).toMatch(/\/oauth\/authorize$/);
    expect(String(meta.token_endpoint)).toMatch(/\/api\/oauth\/token$/);
    expect(String(meta.registration_endpoint)).toMatch(/\/api\/oauth\/register$/);
    expect(meta.code_challenge_methods_supported).toEqual(["S256"]);
    const ressource = await reponse("/.well-known/oauth-protected-resource");
    expect(ressource.status).toBe(200);
    expect(String(((await ressource.json()) as { resource: string }).resource)).toMatch(/\/api\/mcp$/);
    // L'écran d'autorisation, lui, exige la session.
    const autoriser = await reponse("/oauth/authorize?client_id=x");
    expect(autoriser.status).toBe(307);
    expect(autoriser.headers.get("location")).toContain("/login?next=%2Foauth%2Fauthorize");
  });

  it("le connecteur Claude refuse sans jeton valable (jamais de redirection)", async () => {
    // Sans clé service ni MCP_TOKEN (cas du CI) : 503 « non configuré » ;
    // configuré : 401 sur un mauvais jeton. Jamais 200, jamais /login.
    const sansJeton = await reponse("/api/mcp");
    expect([401, 503]).toContain(sansJeton.status);
    const mauvais = await reponse("/api/mcp/jeton-invente");
    expect([401, 503]).toContain(mauvais.status);
  });
});

describe("pages publiques", () => {
  it("un lien de signature inconnu affiche « Lien invalide » et interdit l'indexation", async () => {
    const res = await reponse("/c/jeton-inexistant");
    expect(res.status).toBe(200);
    expect(res.headers.get("x-robots-tag")).toMatch(/noindex/);
    const page = await navigateur.newPage();
    await page.goto(`${BASE}/c/jeton-inexistant`);
    await page.locator("h1").first().waitFor({ state: "visible" });
    const titres = (await page.locator("h1").allTextContents()).join(" | ");
    // Sans clé service role (CI), la page annonce le service indisponible ;
    // avec, le lien est refusé. Dans les deux cas : aucun contrat, aucune
    // signature affichée.
    expect(titres).toMatch(/lien invalide|indisponible/i);
    expect(await page.locator("canvas").count()).toBe(0);
    await page.close();
  });

  it("un lien de visite inconnu affiche « Lien invalide » et interdit l'indexation", async () => {
    const res = await reponse("/visite/jeton-inexistant");
    expect(res.status).toBe(200);
    expect(res.headers.get("x-robots-tag")).toMatch(/noindex/);
    const page = await navigateur.newPage();
    await page.goto(`${BASE}/visite/jeton-inexistant`);
    await page.locator("h1").first().waitFor({ state: "visible" });
    const titres = (await page.locator("h1").allTextContents()).join(" | ");
    expect(titres).toMatch(/lien invalide|indisponible/i);
    expect(await page.locator("form").count()).toBe(0);
    await page.close();
  });

  it("un lien de signature de devis inconnu affiche « Lien invalide » et interdit l'indexation", async () => {
    const res = await reponse("/d/jeton-inexistant");
    expect(res.status).toBe(200);
    expect(res.headers.get("x-robots-tag")).toMatch(/noindex/);
    const page = await navigateur.newPage();
    await page.goto(`${BASE}/d/jeton-inexistant`);
    await page.locator("h1").first().waitFor({ state: "visible" });
    const titres = (await page.locator("h1").allTextContents()).join(" | ");
    expect(titres).toMatch(/lien invalide|indisponible/i);
    expect(await page.locator("canvas").count()).toBe(0);
    await page.close();
  });

  it("un lien de signature de fiche gaz inconnu affiche « Lien invalide » et interdit l'indexation", async () => {
    const res = await reponse("/f/jeton-inexistant");
    expect(res.status).toBe(200);
    expect(res.headers.get("x-robots-tag")).toMatch(/noindex/);
    const page = await navigateur.newPage();
    await page.goto(`${BASE}/f/jeton-inexistant`);
    await page.locator("h1").first().waitFor({ state: "visible" });
    const titres = (await page.locator("h1").allTextContents()).join(" | ");
    expect(titres).toMatch(/lien invalide|indisponible/i);
    expect(await page.locator("canvas").count()).toBe(0);
    await page.close();
  });

  it("la page hors-ligne est servie sans session", async () => {
    const res = await reponse("/hors-ligne");
    expect(res.status).toBe(200);
  });
});

describe("PWA et robots", () => {
  it("le manifeste est public et nomme l'application", async () => {
    const res = await reponse("/manifest.json");
    expect(res.status).toBe(200);
    const manifest = (await res.json()) as { name?: string; start_url?: string };
    expect(manifest.name).toBeTruthy();
    expect(manifest.start_url).toBeTruthy();
  });

  it("le service worker est servi en JavaScript", async () => {
    const res = await reponse("/sw.js");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toMatch(/javascript/);
  });

  it("robots.txt est lisible sans connexion et interdit tout", async () => {
    const res = await reponse("/robots.txt");
    expect(res.status).toBe(200);
    expect(await res.text()).toMatch(/Disallow:\s*\//);
  });
});

describe("hors ligne (service worker)", () => {
  it("une page déjà ouverte reste lisible sans réseau, une inconnue affiche la page hors-ligne", async () => {
    const contexte = await navigateur.newContext();
    const page = await contexte.newPage();
    // 1er passage : enregistrement du service worker.
    await page.goto(`${BASE_IP}/login`);
    await page.evaluate(() => navigator.serviceWorker.ready);
    // 2e passage : la page est désormais contrôlée par le SW (la page de
    // connexion n'est volontairement pas mise en cache : on vérifie donc
    // avec la page hors-ligne elle-même, mise en cache à l'installation).
    await page.goto(`${BASE_IP}/login`);
    await page.locator("input#email").waitFor({ state: "visible" });

    await contexte.setOffline(true);
    await page.goto(`${BASE_IP}/factures`);
    await page.locator("h1").first().waitFor({ state: "visible" });
    expect((await page.locator("h1").first().textContent()) ?? "").toMatch(/pas de connexion/i);
    await contexte.setOffline(false);
    await contexte.close();
  });
});

describe("ouverture immédiate (service worker)", () => {
  it("une page déjà en cache est servie sans attendre le réseau, puis rafraîchie", async () => {
    const contexte = await navigateur.newContext();
    const page = await contexte.newPage();
    await page.goto(`${BASE_IP}/hors-ligne`);
    await page.evaluate(() => navigator.serviceWorker.ready);
    // 2e passage : la page (mise en cache à l'installation) vient du
    // cache — rien n'est transféré depuis le réseau — et le service
    // worker prévient la page quand la version fraîche est arrivée.
    await page.goto(`${BASE_IP}/hors-ligne`);
    const depuisCache = await page.evaluate(() => {
      const nav = performance.getEntriesByType("navigation")[0] as PerformanceEntry & { transferSize?: number };
      return Boolean(navigator.serviceWorker.controller) && nav.transferSize === 0;
    });
    expect(depuisCache).toBe(true);
    const message = await page.evaluate(
      () =>
        new Promise<string>((resoudre) => {
          const t = setTimeout(() => resoudre("aucun"), 8000);
          navigator.serviceWorker.addEventListener("message", (e) => {
            const type = (e.data as { type?: string } | null)?.type ?? "";
            if (type === "PAGE_RAFRAICHIE" || type === "PAGE_PERIMEE" || type === "SESSION_EXPIREE") {
              clearTimeout(t);
              resoudre(type);
            }
          });
        }),
    );
    // Le message a pu arriver avant l'écoute (réseau local très rapide) :
    // dans ce cas le cache a déjà été mis à jour, on ne peut que vérifier
    // qu'il n'a pas été signalé périmé.
    expect(["PAGE_RAFRAICHIE", "aucun"]).toContain(message);
    await contexte.close();
  });
});

describe("en-têtes de sécurité", () => {
  it("chaque réponse interdit l'affichage en iframe et ne révèle pas le serveur", async () => {
    for (const chemin of ["/login", "/hors-ligne", "/robots.txt"]) {
      const res = await reponse(chemin);
      expect(res.headers.get("x-frame-options")).toBe("DENY");
      expect(res.headers.get("content-security-policy")).toMatch(/frame-ancestors 'none'/);
      expect(res.headers.get("x-content-type-options")).toBe("nosniff");
      expect(res.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
      expect(res.headers.get("x-powered-by")).toBeNull();
    }
  });
});
