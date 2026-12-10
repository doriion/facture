/**
 * Service Worker de NG Gestion.
 *
 * Objectif : ouvrir l'app en un instant sur le téléphone et rester
 * consultable sans réseau (sous-sol, cave, zone blanche).
 *
 * - /_next/static/* (fichiers hachés, immuables) : cache d'abord.
 * - Icônes, manifest, favicon : cache d'abord, rafraîchi en arrière-plan.
 * - Pages (navigations) : RÉSEAU D'ABORD avec un délai plafonné ; si le
 *   réseau est absent ou trop lent, la dernière version de la MÊME page
 *   est servie depuis le cache (données du dernier passage), sinon la
 *   page /hors-ligne. Chaque page reçue du réseau est mise en cache ;
 *   une page déjà en cache s'affiche IMMÉDIATEMENT et se rafraîchit
 *   sur place dès que le serveur répond (ouverture instantanée).
 *   Les pages sont donc conservées sur l'appareil : le cache est vidé à
 *   la déconnexion (message VIDER_PAGES) et à chaque nouvelle version.
 * - Préchauffage : après connexion, la page envoie PRECHAUFFER et les
 *   écrans principaux sont mis en cache en tâche de fond, pour être
 *   lisibles hors ligne même sans les avoir ouverts.
 * - API, actions serveur (POST), Supabase, PDF : réseau, sans cache.
 *
 * Rappels push : l'évènement `push` affiche la notification envoyée par
 * /api/cron/rappels-push ; un tap dessus ouvre (ou ramène) l'app sur le
 * jour du rendez-vous.
 *
 * Changer VERSION invalide les anciens caches à l'activation : le build
 * (scripts/stamper-sw.mjs) l'estampille avec le SHA du commit, chaque
 * déploiement est donc une nouvelle version.
 *
 * Mise à jour : le nouveau SW ATTEND (pas de skipWaiting automatique) ;
 * la page propose « Nouvelle version — recharger » et lui envoie
 * SKIP_WAITING. Sans ça, un onglet ouvert gardait ses anciens scripts
 * avec le nouveau SW : les chunks de l'ancien build n'existaient plus
 * et « Planifier » ne s'ouvrait plus.
 */

const VERSION = "v8";
const CACHE_STATIQUE = `ng-statique-${VERSION}`;
const CACHE_PAGES = `ng-pages-${VERSION}`;
const CACHE_PHOTOS = `ng-photos-${VERSION}`;
/** Photos conservées pour le hors ligne (les plus anciennes sont évincées). */
const MAX_PHOTOS = 300;
const PAGE_HORS_LIGNE = "/hors-ligne";

/**
 * Au-delà, on sert la copie en cache (réseau mobile qui rame) et la page
 * est prévenue (PAGE_PERIMEE) pour l'afficher. 4 s coupaient des pages
 * lentes mais vivantes.
 */
const DELAI_RESEAU_MS = 8000;
/**
 * Écrans mis en cache d'avance après connexion : ceux qu'on consulte
 * vraiment sans réseau sur le chantier. Chaque entrée coûte un rendu
 * serveur complet ; huit écrans en série ralentissaient la navigation
 * qui suivait l'ouverture.
 */
const PAGES_A_PRECHAUFFER = ["/accueil", "/agenda", "/taches", "/interventions", "/clients"];
/** Pages jamais gardées en cache (sans intérêt hors ligne, ou sensibles). */
const PAGES_SANS_CACHE = ["/login", "/exports", "/parametres"];
/** Nombre maximal de pages conservées (les plus anciennes sont évincées). */
const MAX_PAGES = 120;

self.addEventListener("install", (event) => {
  event.waitUntil(precacherPage(PAGE_HORS_LIGNE).catch(() => {}));
});

self.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type === "SKIP_WAITING") self.skipWaiting();
  if (data.type === "VIDER_PAGES" || data.type === "VIDER_TOUT") {
    // Déconnexion : pages ET photos/signatures (données personnelles).
    event.waitUntil(
      Promise.all([caches.delete(CACHE_PAGES), caches.delete(CACHE_PHOTOS)])
        .then(() => precacherPage(PAGE_HORS_LIGNE))
        .catch(() => {}),
    );
  }
  if (data.type === "PRECHAUFFER") {
    event.waitUntil(prechauffer());
  }
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((cles) =>
        Promise.all(
          cles
            .filter((c) => c.startsWith("ng-") && !c.endsWith(VERSION))
            .map((c) => caches.delete(c)),
        ),
      )
      // La page hors-ligne est re-mise en cache à chaque activation :
      // celle du build précédent référençait des scripts disparus.
      .then(() => precacherPage(PAGE_HORS_LIGNE).catch(() => {}))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Photos et signatures (URL signées du Storage Supabase) : cache
  // d'abord, clé SANS le jeton (il change à chaque affichage) — les
  // photos d'intervention et de tâches restent visibles sans réseau.
  if (
    url.origin !== self.location.origin &&
    url.hostname.endsWith(".supabase.co") &&
    url.pathname.includes("/storage/v1/object/sign/")
  ) {
    event.respondWith(photoCacheDAbord(req, url));
    return;
  }
  if (url.origin !== self.location.origin) return;

  // Fichiers hachés : cache d'abord.
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheDAbord(req, CACHE_STATIQUE));
    return;
  }
  // Icônes, manifest, favicon : cache d'abord, mise à jour en arrière-plan.
  if (
    url.pathname.startsWith("/icones/") ||
    url.pathname === "/manifest.json" ||
    url.pathname === "/favicon.ico"
  ) {
    event.respondWith(cachePuisReseau(req, CACHE_STATIQUE));
    return;
  }
  // Pages : réseau d'abord (délai plafonné), copie en cache en secours.
  // Les PDF (/api/…/pdf ouverts dans un onglet) et le lien public de
  // signature ne sont PAS interceptés : le délai plafonné renvoyait
  // « Pas de connexion » à la place d'un PDF un peu long à produire.
  if (req.mode === "navigate") {
    if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/c/")) return;
    event.respondWith(pageCacheDAbordPuisReseau(req, event));
  }
  // Le reste (API, PDF, RSC, Supabase) passe par le réseau, sans interception.
});

function pageCachable(url) {
  if (url.pathname.startsWith("/api/")) return false;
  if (url.pathname.startsWith("/c/")) return false;
  return !PAGES_SANS_CACHE.some((p) => url.pathname === p || url.pathname.startsWith(p + "/"));
}

/**
 * OUVERTURE IMMÉDIATE : une page déjà vue est affichée tout de suite
 * depuis le cache, et la version fraîche est demandée en même temps au
 * serveur. Quand elle arrive, le cache est mis à jour et la page est
 * prévenue (PAGE_RAFRAICHIE) : elle recharge ses données sur place,
 * sans clignoter. Session expirée côté serveur (redirection vers
 * /login) : la page est prévenue (SESSION_EXPIREE) et s'y rend. Sans
 * copie en cache (premier passage) : réseau d'abord, comme avant.
 */
async function pageCacheDAbordPuisReseau(req, event) {
  const url = new URL(req.url);
  if (!pageCachable(url)) return pageReseauPuisCache(req, event);
  const cache = await caches.open(CACHE_PAGES);
  const cle = cleDePage(url);
  const enCache = await cache.match(cle);
  if (!enCache) return pageReseauPuisCache(req, event);

  event.waitUntil(
    (async () => {
      let message = null;
      try {
        const reponse = await fetch(req);
        const versLogin = reponse.redirected || new URL(reponse.url || cle).pathname.startsWith("/login");
        if (versLogin) {
          message = { type: "SESSION_EXPIREE" };
        } else if (reponse.ok && reponse.type === "basic") {
          await cache.put(cle, reponse.clone());
          limiterPages(cache).catch(() => {});
          message = { type: "PAGE_RAFRAICHIE" };
        } else {
          message = { type: "PAGE_RAFRAICHIE", echec: true };
        }
      } catch {
        // Pas de réseau : la copie affichée est la dernière connue.
        message = { type: "PAGE_PERIMEE", date: enCache.headers.get("date") || "" };
      }
      await prevenirClient(event, message);
    })(),
  );
  return enCache;
}

/**
 * Envoie un message à la page issue de cette navigation. Le client
 * n'existe qu'une fois la page engagée : on réessaie quelques instants.
 */
async function prevenirClient(event, message) {
  const idClient = event.resultingClientId;
  if (!idClient) return;
  for (let i = 0; i < 20; i++) {
    const client = await self.clients.get(idClient);
    if (client) {
      client.postMessage(message);
      return;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
}

async function pageReseauPuisCache(req, event) {
  const url = new URL(req.url);
  const cachable = pageCachable(url);
  const cache = await caches.open(CACHE_PAGES);
  // Clé sans paramètres de navigation Next (ex. ?_rsc=) — mais on garde
  // les vrais paramètres (date de l'agenda, filtres) : ce sont des pages
  // différentes.
  const cle = cleDePage(url);

  try {
    const reponse = await avecDelai(fetch(req), DELAI_RESEAU_MS);
    // Une réponse redirigée (session expirée → /login) ne doit pas être
    // conservée sous la clé de l'écran demandé.
    const versLogin = reponse.redirected || new URL(reponse.url || cle).pathname.startsWith("/login");
    if (reponse && reponse.ok && cachable && reponse.type === "basic" && !versLogin) {
      cache.put(cle, reponse.clone()).then(() => limiterPages(cache)).catch(() => {});
    }
    return reponse;
  } catch {
    if (cachable) {
      const enCache = await cache.match(cle);
      if (enCache) {
        signalerPagePerimee(event, enCache);
        return enCache;
      }
    }
    return (await cache.match(PAGE_HORS_LIGNE)) || Response.error();
  }
}

/**
 * Prévient la page servie depuis le cache qu'elle est une copie (réseau
 * lent ou absent) : le bandeau « dernière version connue » s'affiche.
 * Le client d'une navigation n'existe qu'une fois la page engagée : on
 * réessaie quelques instants.
 */
function signalerPagePerimee(event, reponse) {
  const date = reponse.headers.get("date") || "";
  const idClient = event.resultingClientId;
  if (!idClient) return;
  event.waitUntil(
    (async () => {
      for (let i = 0; i < 12; i++) {
        await new Promise((r) => setTimeout(r, 500));
        const client = await self.clients.get(idClient);
        if (client) {
          client.postMessage({ type: "PAGE_PERIMEE", date });
          return;
        }
      }
    })(),
  );
}

function cleDePage(url) {
  const u = new URL(url.href);
  u.searchParams.delete("_rsc");
  return u.href;
}

function avecDelai(promesse, ms) {
  return new Promise((resoudre, rejeter) => {
    const t = setTimeout(() => rejeter(new Error("délai réseau dépassé")), ms);
    promesse.then(
      (v) => {
        clearTimeout(t);
        resoudre(v);
      },
      (e) => {
        clearTimeout(t);
        rejeter(e);
      },
    );
  });
}

async function limiterPages(cache) {
  const cles = await cache.keys();
  if (cles.length <= MAX_PAGES) return;
  // Les entrées sont dans l'ordre d'insertion : on retire les plus anciennes.
  const aSupprimer = cles.slice(0, cles.length - MAX_PAGES);
  await Promise.all(
    aSupprimer
      .filter((r) => new URL(r.url).pathname !== PAGE_HORS_LIGNE)
      .map((r) => cache.delete(r)),
  );
}

async function prechauffer() {
  for (const chemin of PAGES_A_PRECHAUFFER) {
    try {
      await precacherPage(chemin);
    } catch {
      // Sans réseau, on réessaiera à la prochaine ouverture.
    }
  }
}

/**
 * Met une page en cache AVEC les scripts et feuilles de style qu'elle
 * référence (/_next/static/…) : une page servie hors ligne sans ses
 * chunks tombait sur « Une erreur est survenue » (ChunkLoadError).
 * Une redirection vers /login (session absente) n'est pas gardée.
 */
async function precacherPage(chemin) {
  const reponse = await fetch(chemin, { credentials: "same-origin", redirect: "follow" });
  if (!reponse.ok || reponse.type !== "basic") return;
  if (reponse.redirected || new URL(reponse.url).pathname.startsWith("/login")) return;
  const html = await reponse.clone().text();
  const pages = await caches.open(CACHE_PAGES);
  await pages.put(new URL(chemin, self.location.origin).href, reponse);
  await precacherRessources(html);
}

async function precacherRessources(html) {
  const statique = await caches.open(CACHE_STATIQUE);
  const urls = new Set();
  const re = /(?:src|href)="(\/_next\/static\/[^"]+)"/g;
  let m;
  while ((m = re.exec(html)) !== null) urls.add(m[1].replace(/&amp;/g, "&"));
  await Promise.all(
    Array.from(urls).map(async (u) => {
      if (await statique.match(u)) return;
      try {
        const r = await fetch(u);
        if (r.ok) await statique.put(u, r);
      } catch {
        // Ressource manquante : la page restera dégradée hors ligne.
      }
    }),
  );
}

async function photoCacheDAbord(req, url) {
  const cache = await caches.open(CACHE_PHOTOS);
  const cle = url.origin + url.pathname;
  const enCache = await cache.match(cle);
  if (enCache) return enCache;
  // Requête CORS explicite (le Storage Supabase l'autorise) : une balise
  // <img> fait une requête no-cors dont la réponse est opaque — un 400
  // (jeton expiré) ou un 404 (photo supprimée) était mis en cache pour
  // toujours et servait une image cassée. Avec un vrai statut, seules
  // les réponses 200 sont gardées.
  try {
    const reponse = await fetch(new Request(req.url, { mode: "cors", credentials: "omit" }));
    if (reponse.ok) {
      cache.put(cle, reponse.clone()).then(() => limiterCache(cache, MAX_PHOTOS)).catch(() => {});
    }
    return reponse;
  } catch {
    // CORS refusé ou réseau absent : requête d'origine, sans mise en cache.
    return fetch(req);
  }
}

async function limiterCache(cache, max) {
  const cles = await cache.keys();
  if (cles.length <= max) return;
  await Promise.all(cles.slice(0, cles.length - max).map((r) => cache.delete(r)));
}

async function cacheDAbord(req, nomCache) {
  const cache = await caches.open(nomCache);
  const enCache = await cache.match(req);
  if (enCache) return enCache;
  const reponse = await fetch(req);
  if (reponse.ok) cache.put(req, reponse.clone());
  return reponse;
}

async function cachePuisReseau(req, nomCache) {
  const cache = await caches.open(nomCache);
  const enCache = await cache.match(req);
  const rafraichir = fetch(req)
    .then((reponse) => {
      if (reponse.ok) cache.put(req, reponse.clone());
      return reponse;
    })
    .catch(() => enCache);
  return enCache || rafraichir;
}

// ---------------------------------------------------------------------------
// Rappels push
// ---------------------------------------------------------------------------
self.addEventListener("push", (event) => {
  let contenu = { titre: "NG Gestion", corps: "", url: "/agenda", tag: undefined, actions: [], data: {} };
  try {
    if (event.data) contenu = { ...contenu, ...event.data.json() };
  } catch {
    if (event.data) contenu.corps = event.data.text();
  }
  event.waitUntil(
    self.registration.showNotification(contenu.titre, {
      body: contenu.corps,
      icon: "/icones/logo-192.png",
      badge: "/icones/logo-192.png",
      tag: contenu.tag,
      renotify: Boolean(contenu.tag),
      actions: Array.isArray(contenu.actions) ? contenu.actions.slice(0, 2) : [],
      data: Object.assign({ url: contenu.url }, contenu.data || {}),
    }),
  );
});

/**
 * Réponse à une demande de planning depuis les boutons de la
 * notification (Accepter / Refuser), sans ouvrir l'application : la
 * session de l'artisan voyage avec les cookies. Le résultat s'affiche
 * dans une nouvelle notification.
 */
function repondreDemandePlanning(lotId, reponse) {
  return fetch("/api/planning/demandes/repondre", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ lot_id: lotId, reponse }),
  })
    .then((r) => r.json().then((corps) => ({ ok: r.ok && corps.ok, nombre: corps.nombre, erreur: corps.error })))
    .catch(() => ({ ok: false }))
    .then((res) => {
      const titre = res.ok
        ? reponse === "acceptee"
          ? res.nombre > 1
            ? res.nombre + " rendez-vous ajoutés à l'agenda"
            : "Rendez-vous ajouté à l'agenda"
          : "Demande refusée : le jour redevient libre"
        : "Réponse non enregistrée";
      return self.registration.showNotification(titre, {
        body: res.ok ? "" : res.erreur || "Ouvrez l'agenda pour répondre à la demande.",
        icon: "/icones/logo-192.png",
        badge: "/icones/logo-192.png",
        tag: "planning-reponse-" + lotId,
        data: { url: "/agenda" },
      });
    });
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const donnees = event.notification.data || {};
  if ((event.action === "accepter" || event.action === "refuser") && donnees.lot_id) {
    event.waitUntil(repondreDemandePlanning(donnees.lot_id, event.action === "accepter" ? "acceptee" : "refusee"));
    return;
  }
  const url = new URL(donnees.url || "/agenda", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((fenetres) => {
      for (const f of fenetres) {
        if ("focus" in f) {
          if ("navigate" in f) f.navigate(url).catch(() => {});
          return f.focus();
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});
