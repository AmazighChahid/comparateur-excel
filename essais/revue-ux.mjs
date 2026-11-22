import { copyFile, mkdir, readdir, rename, rm, utimes, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { launch, sleep } from "./cdp.mjs";

const PORT = 9360;
const projet = fileURLToPath(new URL("..", import.meta.url)).replace(/\\$/, "");
const atelier = `${process.env.LOCALAPPDATA}\\Temp\\cmpxl-rux`;
const url = (chemin) => `file:///${chemin.replace(/\\/g, "/").replace(/ /g, "%20")}`;
const page = url(`${atelier}\\dist\\index.html`);
const suivi = `${atelier}\\essai\\Suivi ATLAS`;
const volume = `${atelier}\\essai\\Volume`;
const etats = `${atelier}\\essai\\Etats`;
const captures = `${atelier}\\captures`;
const telechargements = `${atelier}\\telechargements`;
const NOMS = { "08": "Suivi coûts projet ATLAS - 2026-08.xlsx", "09": "Suivi coûts projet ATLAS - 2026-09.xlsx", "10": "Suivi coûts projet ATLAS - 2026-10.xlsx" };
const DATES = { "08": "2026-09-04T17:30:00", "09": "2026-10-05T17:30:00", "10": "2026-11-04T17:30:00" };
const JUMEAU = "Suivi coûts projet ATLAS - 2026-10 jumeau.xlsx";
const ILLISIBLE = "Suivi coûts projet ATLAS - 2026-07.xlsx";
const CODES = { Enter: [13, "Enter", "\r"], Escape: [27, "Escape"], Tab: [9, "Tab"], " ": [32, "Space", " "], ArrowDown: [40, "ArrowDown"], ArrowUp: [38, "ArrowUp"], ArrowLeft: [37, "ArrowLeft"], ArrowRight: [39, "ArrowRight"], Home: [36, "Home"], End: [35, "End"], F1: [112, "F1"], F7: [118, "F7"], F10: [121, "F10"], "?": [188, "Comma", "?"], ",": [188, "Comma", ","] };
const ALT = 1, CTRL = 2, MAJ = 8;
const releves = [], textes = {};
let e, film, passe = "";

/* ───────── Outils ───────── */

const releve = (libelle, detail = "") => {
  releves.push(`[${passe}] ${libelle}${detail === "" ? "" : ` : ${typeof detail === "string" ? detail : JSON.stringify(detail)}`}`);
  console.log(releves.at(-1));
};
const texte = (s) => JSON.stringify(s);
const essai = (nom) => `document.querySelector('[data-essai="${nom}"]')`;
const option = (conteneur, cle) => `[...document.querySelectorAll('${conteneur} .ec-option')].find((o) => o.dataset.cle === ${texte(cle)})`;
const parTexte = (selecteur, contenu) => `[...document.querySelectorAll('${selecteur}')].find((x) => x.textContent.includes(${texte(contenu)}))`;
const cellule = (cle, colonne) => `document.querySelector('.te-c[data-cle=${texte(cle)}][data-colonne=${texte(colonne)}]')`;
const transition = () => sleep(450);

/** Capture de la fenêtre (ou d'une zone), et texte visible de l'écran gardé pour la relecture des textes. */
const capture = async (nom, zone = null) => {
  const { data } = await e.send("Page.captureScreenshot", { format: "png", ...(zone ? { clip: { ...zone, scale: 1 } } : {}) });
  await writeFile(`${captures}\\${nom}.png`, Buffer.from(data, "base64"));
  textes[nom] = await e.evaluate("document.body.innerText").catch(() => "");
};
/** Même écran en sombre puis en clair (habillage posé directement ; la bascule animée est filmée à part). */
const deux = async (nom, attente = 600) => {
  await sleep(attente);
  await capture(`${nom}-sombre`);
  await e.evaluate(`document.documentElement.dataset.habillage = "clair"`);
  await sleep(450);
  await capture(`${nom}-clair`);
  await e.evaluate(`document.documentElement.dataset.habillage = "sombre"`);
  await sleep(200);
};
const exiger = async (libelle, expression, delai = 10000) => {
  const v = await e.until(`!!(${expression})`, delai);
  if (!v) {
    await capture(`${passe}-echec-${releves.length}`);
    throw new Error(`${libelle} : jamais vrai (${expression})`);
  }
};
const toucher = async (nom, modifiers = 0) => {
  const [code, codeNom, car] = CODES[nom] ?? [nom.toUpperCase().charCodeAt(0), `Key${nom.toUpperCase()}`, modifiers & MAJ ? nom.toUpperCase() : nom];
  const avecTexte = car && !(modifiers & (CTRL | ALT));
  await e.send("Input.dispatchKeyEvent", { type: avecTexte ? "keyDown" : "rawKeyDown", key: CODES[nom] ? nom : car, code: codeNom, windowsVirtualKeyCode: code, modifiers, ...(avecTexte ? { text: car } : {}) });
  await e.send("Input.dispatchKeyEvent", { type: "keyUp", key: CODES[nom] ? nom : car, code: codeNom, windowsVirtualKeyCode: code, modifiers });
  await sleep(80);
};
const point = async (cible) => {
  const p = await e.evaluate(`(() => { const x = ${cible}; if (!x) return null; const r = x.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  if (!p) throw new Error("élément introuvable : " + cible);
  return p;
};
/** Clic sans défilement préalable (la grille et les cartes ne bougent pas). */
const cliquer = async (cible, modifiers = 0) => {
  const p = await point(cible);
  await e.mouse("mouseMoved", p.x, p.y, { modifiers });
  await e.mouse("mousePressed", p.x, p.y, { buttons: 1, modifiers });
  await e.mouse("mouseReleased", p.x, p.y, { modifiers });
  await sleep(120);
};
const clicDroit = async (cible) => {
  const p = await point(cible);
  await e.mouse("mouseMoved", p.x, p.y);
  await e.send("Input.dispatchMouseEvent", { type: "mousePressed", x: p.x, y: p.y, button: "right", buttons: 2, clickCount: 1 });
  await e.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: p.x, y: p.y, button: "right", buttons: 0, clickCount: 1 });
  await sleep(450);
};
const survolerPoint = async (cible, dx = 0, dy = 0) => { const p = await point(cible); await e.mouse("mouseMoved", p.x + dx - 12, p.y + dy); await e.mouse("mouseMoved", p.x + dx, p.y + dy); };
/** Pointeur posé dans le vide de la barre du haut (ni tableau, ni bouton), focus rendu au document. */
const eloigner = async () => { await e.mouse("mouseMoved", 720, 22); await e.evaluate("document.activeElement?.blur(); true"); await sleep(500); };
const choisirDansListe = async (declencheur, libelle) => {
  for (let i = 0; i < 3 && !(await e.until(`!!(${parTexte(".liste-options .option", libelle)})`, i ? 1500 : 1)); i++) await e.click(declencheur);
  await exiger(`liste ouverte pour « ${libelle} »`, parTexte(".liste-options .option", libelle));
  await e.click(parTexte(".liste-options .option", libelle));
  await e.until(`!document.querySelector(".liste-options")`, 2000);
};
const etape = (id) => essai(`etape-${id}`);
const suivant = async (id) => {
  for (let k = 0; k < 3 && !(await e.evaluate(`!!${etape(id)}`)); k++) { await e.click(essai("etape-suivante")); await e.until(`!!${etape(id)}`, 6000); }
  await exiger(`étape « ${id} »`, etape(id));
  await transition();
};
/** Fait défiler la grille jusqu'à rendre la cellule, puis la centre. */
const amener = async (cle, colonne) => {
  const ok = await e.evaluate(`(async () => { const d = document.querySelector('.rv-vue .te-defilement'); for (let h = 0; h <= d.scrollHeight; h += 240) { d.scrollTop = h; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); const c = ${cellule(cle, colonne)}; if (c) { c.scrollIntoView({ block: "center", inline: "center", behavior: "instant" }); return true; } } return false; })()`);
  if (!ok) throw new Error(`cellule ${cle} · ${colonne} introuvable`);
  await sleep(400);
};
const survoler = async (cle, colonne) => { await amener(cle, colonne); await survolerPoint(cellule(cle, colonne)); await sleep(700); };
const ongletTableau = async (nom) => {
  for (let i = 0; i < 4 && !(await e.evaluate(`${parTexte('[role="tab"]', nom)}?.getAttribute("aria-selected") === "true"`)); i++) { await e.click(parTexte('[role="tab"]', nom)); await sleep(600); }
  await exiger(`grille de ${nom}`, `document.querySelector('.rv-vue .te-l')`);
  await sleep(700);
};
const menuVersions = async (libelle) => {
  await e.click(essai("versions"));
  await exiger(`entrée « ${libelle} »`, parTexte('[role^="menuitem"]', libelle));
  await e.click(parTexte('[role^="menuitem"]', libelle));
  await sleep(600);
};
const versVue = async (libelle, signal) => {
  for (let i = 0; i < 4 && !(await e.evaluate(`!!(${signal})`)); i++) { await e.click(`[...document.querySelectorAll('.rv-barre [role="radio"]')].find((x) => x.textContent.trim() === ${texte(libelle)})`); await e.until(`!!(${signal})`, 2500); }
  await exiger(`vue ${libelle}`, signal);
  await sleep(600);
};
const ouvrirVolet = async () => {
  if (await e.evaluate(`!!document.querySelector('[data-essai="ecart-volet"]')`)) return;
  await e.click(essai("deplier-volet"));
  await exiger("volet ouvert", `document.querySelector('[data-essai="ecart-volet"]')`);
  await sleep(500);
};
/** Rectangles et propriétés d'éléments, pour les relevés de disposition. */
const rect = (expression) => e.evaluate(`(() => { const x = ${expression}; if (!x) return null; const r = x.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), l: Math.round(r.width), h: Math.round(r.height) }; })()`);

/** Film d'écran : une seconde connexion DevTools reçoit chaque image peinte ; elle accepte aussi l'avertissement de fermeture d'un brouillon. */
async function brancherFilm() {
  const cibles = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
  const ws = new WebSocket(cibles.find((t) => t.type === "page" && t.url.startsWith("file:")).webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let images = [], numero = 0;
  ws.onmessage = (message) => {
    const msg = JSON.parse(message.data);
    if (msg.method === "Page.javascriptDialogOpening") ws.send(JSON.stringify({ id: ++numero, method: "Page.handleJavaScriptDialog", params: { accept: true } }));
    if (msg.method !== "Page.screencastFrame") return;
    images.push({ t: msg.params.metadata.timestamp ? msg.params.metadata.timestamp * 1000 : Date.now(), data: msg.params.data });
    ws.send(JSON.stringify({ id: ++numero, method: "Page.screencastFrameAck", params: { sessionId: msg.params.sessionId } }));
  };
  const envoyer = (method, params = {}) => ws.send(JSON.stringify({ id: ++numero, method, params }));
  envoyer("Page.enable");
  /** Cinq images d'une transition : la dernière avant le geste, puis les plus proches des instants voulus (ms après le geste), la dernière en fin ; réunies en une planche. */
  const filmer = async (nom, geste, { instants = [60, 140, 240], duree = 900, zone = null, colonnes = 3 } = {}) => {
    images = [];
    envoyer("Page.startScreencast", { format: "jpeg", quality: 85, everyNthFrame: 1 });
    await sleep(300);
    const t0 = Date.now();
    await geste();
    await sleep(duree);
    envoyer("Page.stopScreencast");
    await sleep(150);
    const avant = images.filter((i) => i.t < t0).at(-1) ?? images[0];
    const apres = images.filter((i) => i.t >= t0);
    if (!avant || apres.length < 2) { releve(`film ${nom}`, `${apres.length} image(s) seulement après le geste`); return null; }
    const choix = [avant, ...instants.map((ms) => apres.find((i) => i.t - t0 >= ms) ?? apres.at(-1)), apres.at(-1)].map((i) => ({ ...i, ms: Math.round(i.t - t0) }));
    await planche(`${nom}`, choix, { zone, colonnes });
    releve(`film ${nom}`, `${apres.length} images en ${duree} ms ; retenues à ${choix.map((i) => i.ms).join(", ")} ms du geste`);
    return apres.length;
  };
  return { filmer, fermer: () => ws.close() };
}

/** Planche des cinq images, recadrées sur `zone` (px de la page), composée dans la page par un canevas hors du document. */
async function planche(nom, images, { zone = null, colonnes = 3 } = {}) {
  const donnees = texte(images.map((i) => ({ d: i.data, ms: i.ms })));
  const b64 = await e.evaluate(`(async () => { const images = ${donnees}, zone = ${texte(zone)}; const lues = await Promise.all(images.map((i) => new Promise((ok, ko) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ko(new Error("image illisible")); im.src = "data:image/jpeg;base64," + i.d; }))); const z = zone ?? { x: 0, y: 0, l: lues[0].naturalWidth, h: lues[0].naturalHeight }; const col = Math.min(${colonnes}, lues.length), rangs = Math.ceil(lues.length / col), largeur = Math.min(z.l, Math.floor(1900 / col)), hauteur = Math.round(largeur * z.h / z.l); const c = document.createElement("canvas"); c.width = col * largeur + (col - 1) * 6; c.height = rangs * (hauteur + 24); const g = c.getContext("2d"); g.fillStyle = "#7f7f7f"; g.fillRect(0, 0, c.width, c.height); lues.forEach((im, k) => { const x = (k % col) * (largeur + 6), y = Math.floor(k / col) * (hauteur + 24); g.drawImage(im, z.x, z.y, z.l, z.h, x, y + 24, largeur, hauteur); g.fillStyle = "#000"; g.font = "bold 15px Segoe UI"; g.fillText((k + 1) + " · " + (k === 0 ? "avant" : "+" + images[k].ms + " ms"), x + 6, y + 17); }); return c.toDataURL("image/png").split(",")[1]; })()`);
  await writeFile(`${captures}\\${nom}.png`, Buffer.from(b64, "base64"));
}

/** Temps du geste à l'état voulu, mesuré dans la page : de l'appui (ou de la touche) à la première image où l'expression est vraie. */
async function mesurer(libelle, geste, condition, delai = 30000) {
  await e.evaluate(`window.__geste = null; for (const t of ["pointerdown", "keydown"]) window.addEventListener(t, () => { window.__geste ??= performance.now(); }, { capture: true, once: true }); true`);
  await geste();
  const ms = await e.evaluate(`new Promise((fin) => { const debut = performance.now(); const tour = () => { const ok = !!(${condition}); if (ok) requestAnimationFrame(() => fin(Math.round(performance.now() - (window.__geste ?? debut)))); else if (performance.now() - debut > ${delai}) fin(-1); else requestAnimationFrame(tour); }; tour(); })`);
  releve(`délai : ${libelle}`, ms < 0 ? "jamais atteint" : `${ms} ms`);
  return ms;
}

/* ───────── Session et montage ───────── */

async function demarrer(profil, { aide = false, largeur = 1600, hauteur = 1000 } = {}) {
  const dossier = `${atelier}\\${profil}`;
  await rm(dossier, { recursive: true, force: true });
  e = await launch({ port: PORT, profile: dossier, width: largeur, height: hauteur, args: ["--allow-file-access-from-files"] });
  await e.send("Browser.grantPermissions", { permissions: ["clipboardReadWrite", "clipboardSanitizedWrite"] });
  await e.send("Emulation.setFocusEmulationEnabled", { enabled: true });
  await e.send("Page.addScriptToEvaluateOnNewDocument", { source: `new MutationObserver((m, o) => { if (document.querySelector('[data-essai="ouverture"], .ac-liste, .rv-barre')) { window.__premierAffichage = performance.now(); o.disconnect(); } }).observe(document, { subtree: true, childList: true });` });
  await e.downloads(telechargements);
  await e.goto(page);
  film = await brancherFilm();
  if (!aide) {
    await e.evaluate(`localStorage.setItem("comparateur-excel.aide.visite", "true"); localStorage.setItem("comparateur-excel.aide.astuces", JSON.stringify("clicDroit,versions,glisser")); true`);
    await e.goto(page);
  }
}
async function arreter() {
  film?.fermer();
  await e.close();
  const erreurs = e.errors.filter((m) => !m.includes("essai/Etats/Introuvable") && !m.includes("Introuvable"));
  releve("erreurs de la page", erreurs.length ? erreurs.join(" | ") : "aucune");
  await sleep(1200);
}
async function ouvrirDossier(dossier, nombre = 3) {
  await exiger("accueil", `document.querySelector(".ac-chemin input")`);
  await e.click(`document.querySelector(".ac-chemin input")`);
  await e.fill(dossier);
  await e.click(essai("ouvrir-chemin"));
  await exiger("dossier ouvert", `document.querySelectorAll('[data-essai="classeurs"] .ec-option').length >= ${nombre}`);
}
/** Monte une comparaison depuis l'accueil, dossier ouvert : principal, tableau, version comparée (tableau repris ou choisi). */
async function monter(principal, tableau, compare, { tableauCompare = null, responsable = true } = {}) {
  await e.click(option('[data-essai="classeurs"]', principal));
  await exiger("nouvelle revue proposée", essai("nouvelle-revue"), 60000);
  await e.click(essai("nouvelle-revue"));
  await exiger("montage", etape("tableau"));
  await transition();
  await e.click(option('[data-essai="tableaux-principal"]', tableau));
  await suivant("version");
  await e.click(option('[data-essai="classeurs-compares"]', compare));
  await exiger(`tableau de ${compare}`, `${essai("tableau-repris")} || ${essai("tableaux-compares")}`, 60000);
  if (tableauCompare) await e.click(option('[data-essai="tableaux-compares"]', tableauCompare));
  await suivant("colonnes");
  if (responsable && (await e.evaluate(`!!document.querySelector('[data-essai="correspondance"] [data-colonne="Pilote du lot"] .liste-declencheur')`))) await choisirDansListe(`document.querySelector('[data-essai="correspondance"] [data-colonne="Pilote du lot"] .liste-declencheur')`, "Responsable");
  await suivant("pivot");
  await exiger("pivot proposé", `document.querySelector('[data-essai="candidats-pivot"] .ec-option.choisie')`, 30000);
  await e.click(essai("etape-suivante"));
  await exiger("écran de revue et grille", `document.querySelector('.rv-barre') && document.querySelector('.rv-vue .te-l')`, 30000);
  await sleep(900);
}
async function ajouterTableau(principal, compare) {
  await e.click(`document.querySelector('[data-essai="pied-revue"] button[aria-label="Ajouter un tableau"]')`);
  await exiger("montage d'un tableau", etape("tableau"));
  await transition();
  await e.click(option('[data-essai="tableaux-principal"]', principal));
  await suivant("version");
  if (compare) await e.click(option('[data-essai="tableaux-compares"]', compare));
  await suivant("colonnes");
  await suivant("pivot");
  await e.click(essai("etape-suivante"));
  await exiger(`onglet ${principal}`, `${parTexte('[role="tab"]', principal)}?.getAttribute("aria-selected") === "true"`);
  await sleep(700);
}
async function ajouterAout() {
  await menuVersions("Ajouter une version comparée");
  await exiger("montage d'une version", etape("version"));
  await transition();
  await e.click(option('[data-essai="classeurs-compares"]', NOMS["08"]));
  await exiger("tableaux de 08 lus", `${essai("tableau-repris")} || ${essai("tableaux-compares")}`);
  if (await e.evaluate(`!!${parTexte('[role="radio"]', "T_Risques · Août 2026")}`)) {
    await e.click(parTexte('[role="radio"]', "T_Risques · Août 2026"));
    await exiger("T_Risques en 08 : liste", essai("tableaux-compares"));
    await e.click(option('[data-essai="tableaux-compares"]', "TableauRisques"));
  }
  await suivant("colonnes");
  await choisirDansListe(`document.querySelector('[data-essai="correspondance"] [data-colonne="Pilote du lot"] .liste-declencheur')`, "Responsable");
  await e.click(essai("etape-suivante"));
  await exiger("version 08 ajoutée", `${essai("versions")}?.dataset.versions.includes("Août 2026")`);
  await sleep(700);
}
/** Revue complète du jeu d'essai : 10 face à 09 et 08, quatre tableaux ; T_CAT face à septembre affiché. */
async function revueComplete({ tableaux = true, aout = true } = {}) {
  await ouvrirDossier(suivi);
  await monter(NOMS["10"], "T_CAT", NOMS["09"]);
  if (tableaux) {
    await ajouterTableau("T_Risques", "TableauRisques");
    await ajouterTableau("T_Provisions", null);
    await ajouterTableau("T_Chronique", null);
  }
  if (aout) await ajouterAout();
  await ongletTableau("T_CAT");
  if (aout) await menuVersions("Face à Septembre 2026");
  await sleep(600);
}

/** Écran au repos : relevé de ce que l'œil rencontre hors du tableau. */
const auRepos = () => e.evaluate(`(() => { const vue = document.querySelector('.rv-vue').getBoundingClientRect(), d = document.querySelector('.rv-vue .te-defilement')?.getBoundingClientRect(); const premiere = document.querySelector('.rv-vue .te-corps .te-l:not([aria-hidden]) .te-c')?.getBoundingClientRect(); const entetes = document.querySelector('.rv-vue .te-entetes')?.getBoundingClientRect(); const visibles = (sel) => [...document.querySelectorAll(sel)].filter((x) => { const r = x.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(x).visibility !== "hidden" && getComputedStyle(x).opacity !== "0"; }); const hors = visibles('.rv-haut button, .rv-haut [role="radio"], .rv-bas button, .rv-bas [role="tab"], .rv-place-volet button').map((b) => (b.getAttribute("aria-label") || b.textContent.trim()).slice(0, 30)); return { vueHaut: Math.round(vue.top), vueLargeur: Math.round(vue.width / innerWidth * 1000) / 10, grilleGauche: Math.round(d?.left ?? -1), entetes: Math.round(entetes?.top ?? -1), premiereCellule: Math.round(premiere?.top ?? -1), coins: document.querySelectorAll('.rv-vue .gr-coin').length, commandes: hors.length, libelles: hors.join(" · ") }; })()`);

/** Débordements : éléments de la barre, du pied ou de l'écran coupés ou sortis de la fenêtre. */
const debordements = () => e.evaluate(`(() => { const r = []; for (const sel of [".rv-barre", ".rv-bas-pied", ".ac", ".mo", ".ec", ".pr", ".sy-editeur"]) for (const x of document.querySelectorAll(sel)) if (x.scrollWidth > x.clientWidth + 1) r.push(sel + " : " + x.scrollWidth + " > " + x.clientWidth); for (const x of document.querySelectorAll("button, [role=tab], [role=radio], h1, h2, h3, label, .bouton")) { const b = x.getBoundingClientRect(); if (b.width && (b.right > innerWidth + 1 || b.bottom > innerHeight + 1 || b.left < -1)) r.push("hors fenêtre : " + (x.getAttribute("aria-label") || x.textContent.trim()).slice(0, 30) + " " + Math.round(b.left) + "," + Math.round(b.top)); if (x.scrollWidth > x.clientWidth + 2 && getComputedStyle(x).textOverflow === "ellipsis") r.push("tronqué : " + (x.getAttribute("aria-label") || x.textContent.trim()).slice(0, 40)); } return [...new Set(r)].slice(0, 12); })()`);

/* ───────── Passes ───────── */

/** Premier lancement, profil neuf : accueil vide, essai sur l'exemple, montage, visite guidée, astuces. */
async function premier() {
  await demarrer("profil", { aide: true });
  await exiger("accueil", `document.querySelector('[data-essai="ouverture"]')`);
  await sleep(1500);
  const temps = await e.evaluate(`({ premier: Math.round(window.__premierAffichage ?? -1), dcl: Math.round(performance.getEntriesByType("navigation")[0]?.domContentLoadedEventEnd ?? -1), fcp: Math.round(performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? -1) })`);
  releve("premier affichage (ms depuis la navigation)", temps);
  releve("actions de l'accueil vide", await e.evaluate(`[...document.querySelectorAll('[data-essai="ouverture"] button, [data-essai="ouverture"] input')].map((b) => (b.textContent.trim() || b.placeholder || b.getAttribute("aria-label")) + (b.disabled ? " (grisé)" : "")).join(" | ")`));
  await deux("premier-01-accueil-vide");
  // « Essayer avec l'exemple » : où mène-t-il ?
  if (await e.evaluate(`!!${essai("essayer-exemple")}`)) {
    await film.filmer("premier-02-film-exemple", () => e.click(essai("essayer-exemple")), { instants: [80, 200, 400], duree: 1500 });
    await exiger("exemple ouvert", `document.querySelectorAll('[data-essai="classeurs"] .ec-option').length >= 3`);
    await sleep(800);
    await capture("premier-03-exemple-liste");
    releve("après « Essayer avec l'exemple »", await e.evaluate(`document.querySelector(".ec, .ac")?.innerText.replace(/\\s+/g, " ").slice(0, 400)`));
  } else releve("« Essayer avec l'exemple »", "absent de l'accueil");
  // Classeur 10 de l'exemple : détail, puis montage de T_CAT face à 09
  await e.click(option('[data-essai="classeurs"]', NOMS["10"]));
  await exiger("classeur 10 lu", essai("nouvelle-revue"));
  await sleep(700);
  await capture("premier-04-classeur-detail-sombre");
  await e.click(essai("nouvelle-revue"));
  await exiger("montage", etape("tableau"));
  await sleep(800);
  await capture("premier-05-montage-tableau-vide-sombre");
  await e.click(option('[data-essai="tableaux-principal"]', "T_CAT"));
  await sleep(900);
  await deux("premier-06-montage-tableau");
  await suivant("version");
  await sleep(500);
  await capture("premier-07-montage-version-vide-sombre");
  await e.click(option('[data-essai="classeurs-compares"]', NOMS["09"]));
  await exiger("T_CAT repris", essai("tableau-repris"));
  await sleep(700);
  await capture("premier-08-montage-version-sombre");
  await suivant("colonnes");
  await sleep(600);
  await deux("premier-09-montage-colonnes");
  await choisirDansListe(`document.querySelector('[data-essai="correspondance"] [data-colonne="Pilote du lot"] .liste-declencheur')`, "Responsable");
  await suivant("pivot");
  await sleep(1200);
  await deux("premier-10-montage-pivot");
  await e.click(essai("etape-suivante"));
  await exiger("revue ouverte", `document.querySelector('.rv-barre') && document.querySelector('.rv-vue .te-l')`, 30000);
  // Visite guidée : elle paraît d'elle-même au premier affichage de la revue
  const visite = await e.until(`!!${essai("visite")}`, 8000);
  releve("visite guidée au premier affichage de la revue", visite ? "paraît" : "ne paraît pas");
  for (let i = 1; visite && i <= 6 && (await e.evaluate(`!!${essai("visite")}`)); i++) {
    await sleep(1100);
    await capture(`premier-11-visite-${i}-sombre`);
    releve(`visite, repère ${i}`, await e.evaluate(`${essai("visite")}?.innerText.replace(/\\s+/g, " ")`));
    if (i === 1) { await e.evaluate(`document.documentElement.dataset.habillage = "clair"`); await sleep(450); await capture("premier-11-visite-1-clair"); await e.evaluate(`document.documentElement.dataset.habillage = "sombre"`); await sleep(200); }
    await e.click(essai("visite-suivant"));
    await sleep(300);
  }
  await eloigner();
  await sleep(600);
  await capture("premier-12-revue-apres-visite-sombre");
  // Astuces : clic droit au premier survol d'une cellule ; versions à la première carte qui en a deux ; glisser à la première palette des widgets
  await survoler("atl-1.2", "Engagé");
  const astuce1 = await e.until(`${essai("astuce")}?.innerText ?? null`, 4000);
  await capture("premier-13-astuce-clic-droit-sombre");
  releve("astuce au premier survol d'une cellule", astuce1 ?? "aucune");
  await eloigner();
  await ajouterAout();
  await ongletTableau("T_CAT");
  await menuVersions("Face à Septembre 2026");
  await e.evaluate("document.querySelector('.rv-vue .te-defilement').focus(); true");
  await toucher("Home", CTRL);
  await toucher("F7");
  const astuce2 = await e.until(`${essai("astuce")}?.innerText ?? null`, 4000);
  await sleep(500);
  await capture("premier-14-astuce-versions-sombre");
  releve("astuce à la première carte à deux versions", astuce2 ?? "aucune");
  await toucher("Escape");
  await versVue("Synthèse", `document.querySelector('[data-essai="page"]')`);
  await capture("premier-15-synthese-vide-sombre");
  await e.click(essai("ajouter-widget"));
  await exiger("carte « Ajouter »", `document.querySelector('[data-essai="carte-ajout"] .sy-tuile')`);
  const astuce3 = await e.until(`${essai("astuce")}?.innerText ?? null`, 4000);
  await sleep(600);
  await capture("premier-16-astuce-glisser-sombre");
  releve("astuce à la première carte « Ajouter »", astuce3 ?? "aucune");
  await toucher("Escape");
  await arreter();
}

/** Écran de revue au repos, sombre et clair, et ses voisins : ce qui reste autour du tableau. */
async function repos() {
  await demarrer("profil-repos");
  await revueComplete();
  await eloigner();
  await sleep(900);
  releve("au repos, 1600 × 1000", await auRepos());
  await deux("repos-01-T_CAT-1600", 300);
  // Rien survolé, mais pointeur sur le tableau : ce qui paraît sous la souris immobile
  await survolerPoint(cellule("atl-1.2.1", "Coût validé"));
  await sleep(900);
  await capture("repos-02-survol-cellule-sombre");
  await eloigner();
  for (const nom of ["T_Risques", "T_Provisions", "T_Chronique"]) {
    await ongletTableau(nom);
    await eloigner();
    await capture(`repos-03-${nom}-sombre`);
  }
  await ongletTableau("T_CAT");
  await versVue("Synthèse", `document.querySelector('[data-essai="page"]')`);
  await e.click(essai("compositions"));
  await sleep(500);
  await capture("repos-04-menu-compositions-sombre");
  const premiereComposition = await e.evaluate(`[...document.querySelectorAll('[role^="menuitem"]')].map((x) => x.textContent.trim()).join(" | ")`);
  releve("compositions proposées", premiereComposition);
  await e.click(`document.querySelector('[role^="menuitem"]')`);
  await sleep(2200);
  await eloigner();
  await deux("repos-05-synthese-composee", 400);
  await versVue("Tableau", `document.querySelector('.rv-vue .te-l')`);
  await arreter();
}

/** Tout ce qui est masqué, appelé : volet, outils, cartes, mini-carte, menus, aide. */
async function demande() {
  await demarrer("profil-demande");
  await revueComplete();
  await eloigner();
  // Le rail : que dit-il de lui-même ? (infobulle, libellé)
  releve("rail du volet", await e.evaluate(`(() => { const r = ${essai("rail-volet")}; return { libelles: [...r.querySelectorAll("button, [aria-label], [title]")].map((x) => x.getAttribute("aria-label") || x.title || x.textContent.trim()).join(" | "), texte: r.innerText.replace(/\\s+/g, " ") }; })()`));
  await survolerPoint(essai("deplier-volet"));
  await sleep(1200);
  await capture("demande-01-rail-survol-sombre");
  await eloigner();
  await e.click(essai("deplier-volet"));
  await exiger("volet ouvert", `document.querySelector('[data-essai="ecart-volet"]')`);
  await sleep(900);
  await deux("demande-02-volet-flottant", 200);
  await e.click(essai("menu-filtres"));
  await sleep(700);
  await capture("demande-03-carte-filtrer-sombre");
  await toucher("Escape");
  await sleep(300);
  await survolerPoint(`[...document.querySelectorAll('[data-essai="ecart-volet"]')][1]`);
  await sleep(700);
  await capture("demande-04-volet-survol-ecart-sombre");
  await e.click(essai("ancrer-volet"));
  await sleep(900);
  await eloigner();
  await deux("demande-05-volet-ancre", 200);
  await e.click(`${parTexte('[data-essai="ecart-volet"]', "Avancement")}?.querySelector(".vl-tete") ?? document.querySelector('[data-essai="ecart-volet"] .vl-tete')`);
  await sleep(1200);
  await capture("demande-06-volet-ecart-deplie-sombre");
  await e.click(essai("ancrer-volet"));
  await sleep(300);
  await toucher("Escape");
  await toucher("Escape");
  await toucher("Escape");
  await sleep(700);
  // Outils de la vue
  await survolerPoint(essai("loupe"));
  await sleep(900);
  await capture("demande-07-infobulle-loupe-sombre", { x: 900, y: 0, width: 700, height: 160 });
  releve("infobulle de la loupe", await e.evaluate(`document.querySelector('[role="tooltip"]')?.innerText ?? "aucune"`));
  await e.click(essai("loupe"));
  await sleep(300);
  await e.send("Input.insertText", { text: "Hugo" });
  await sleep(800);
  await capture("demande-08-recherche-sombre");
  await toucher("Escape");
  await sleep(300);
  await e.click(essai("outil-affichage"));
  await sleep(700);
  await deux("demande-09-carte-affichage", 100);
  await toucher("Escape");
  await sleep(300);
  await e.click(essai("outil-annoter"));
  await sleep(700);
  await capture("demande-10-carte-annoter-sombre");
  await toucher("Escape");
  await sleep(300);
  // Jauge et Enregistrer : bulles
  await survolerPoint(essai("jauge-revue"));
  await sleep(1000);
  await capture("demande-11-bulle-jauge-sombre");
  await survolerPoint(essai("etat-enregistrement"));
  await sleep(1000);
  await capture("demande-12-infobulle-enregistrer-sombre", { x: 900, y: 0, width: 700, height: 200 });
  await eloigner();
  // Mini-carte compacte, puis déployée
  await survoler("atl-3.1.1", "CAT");
  await capture("demande-13-mini-carte-compacte-sombre");
  await cliquer(cellule("atl-3.1.1", "CAT"));
  await sleep(1100);
  await deux("demande-14-mini-carte-deployee", 100);
  await toucher("Escape");
  await eloigner();
  // Mini-carte d'un texte long et d'une ligne ajoutée
  await survoler("atl-1.2.3", "Commentaire").catch(async () => releve("texte long", "cellule ATL-1.2.3 · Commentaire absente"));
  await capture("demande-15-mini-carte-texte-long-sombre");
  await eloigner();
  // Sélection : barre d'état du pied
  await amener("atl-1.2.1", "Budget initial");
  await cliquer(cellule("atl-1.2.1", "Budget initial"));
  await cliquer(cellule("atl-1.2.2", "Coût validé"), MAJ);
  await sleep(600);
  await e.mouse("mouseMoved", 800, 600);
  await sleep(500);
  await capture("demande-16-selection-pied-sombre");
  releve("pied avec sélection", await e.evaluate(`document.querySelector('.rv-bas')?.innerText.replace(/\\s+/g, " ")`));
  await toucher("Escape");
  // Clic droit : cellule, en-tête, onglet
  await amener("atl-1", "Engagé");
  await clicDroit(cellule("atl-1", "Engagé"));
  await capture("demande-17-menu-cellule-sombre");
  releve("menu de la cellule", await e.evaluate(`[...document.querySelectorAll('.menu .menu-element')].map((x) => x.innerText.replace(/\\s+/g, " ")).join(" | ")`));
  await toucher("Escape");
  await clicDroit(`document.querySelector('.rv-vue [data-entete="CAT"]')`);
  await capture("demande-18-menu-entete-sombre");
  await e.click(parTexte(".menu-element", "Réglages de la colonne"));
  await sleep(800);
  await deux("demande-19-reglages-colonne", 100);
  await toucher("Escape");
  await sleep(300);
  await clicDroit(parTexte('[role="tab"]', "T_Risques"));
  await capture("demande-20-menu-onglet-sombre");
  await toucher("Escape");
  // Menu « ⋯ », sous-menu Exporter, sélecteur des versions
  await e.click(essai("menu-plus"));
  await sleep(600);
  const p = await point(parTexte('[role^="menuitem"]', "Exporter"));
  await e.mouse("mouseMoved", p.x, p.y);
  await sleep(700);
  await deux("demande-21-menu-plus-exporter", 100);
  await toucher("Escape");
  await toucher("Escape");
  await sleep(300);
  await e.click(essai("versions"));
  await sleep(700);
  await capture("demande-22-menu-versions-sombre");
  await toucher("Escape");
  await sleep(300);
  // Palette, raccourcis, aide, préférences
  await eloigner();
  await toucher("k", CTRL);
  await exiger("palette", essai("palette-commandes"));
  await sleep(600);
  await deux("demande-23-palette", 100);
  await e.send("Input.insertText", { text: "atl-3" });
  await sleep(700);
  await capture("demande-24-palette-ecart-sombre");
  await toucher("Escape");
  await sleep(400);
  await eloigner();
  await toucher("?", MAJ);
  await sleep(800);
  await capture("demande-25-raccourcis-sombre");
  await toucher("Escape");
  await sleep(400);
  await toucher("F1");
  await sleep(900);
  await deux("demande-26-aide", 100);
  await toucher("Escape");
  await sleep(400);
  await toucher(",", CTRL);
  await sleep(800);
  await capture("demande-27-preferences-sombre");
  await toucher("Escape");
  await sleep(400);
  // Mini-carte de survol : se ferme-t-elle quand le pointeur quitte le tableau vers la barre ?
  await survoler("atl-3.2.1", "Dépensé");
  const ouverteSurvol = await e.evaluate(`!!${essai("mini-carte")}`);
  await e.mouse("mouseMoved", 720, 22);
  await sleep(900);
  releve("mini-carte de survol, pointeur parti vers la barre", { ouverteAuSurvol: ouverteSurvol, encoreOuverte900ms: await e.evaluate(`!!${essai("mini-carte")}`) });
  await capture("demande-27b-carte-apres-depart-sombre");
  await e.mouse("mouseMoved", 720, 960);
  await sleep(900);
  releve("mini-carte de survol, pointeur parti vers le pied", await e.evaluate(`!!${essai("mini-carte")}`) ? "encore ouverte" : "fermée");
  // Mode épuré, barre rappelée au toucher du haut ; une cellule est active (clic droit plus haut)
  await e.evaluate("document.querySelector('.rv-vue .te-defilement').focus(); true");
  await toucher("e", CTRL | MAJ);
  await sleep(900);
  await e.mouse("mouseMoved", 1500, 960);
  await sleep(400);
  await deux("demande-28-epure", 100);
  await e.mouse("mouseMoved", 800, 1);
  await sleep(900);
  await capture("demande-29-epure-barre-sombre");
  releve("mode épuré : focus quand la barre revient", await e.evaluate(`(document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.className ?? "").toString().slice(0, 60)`));
  await e.mouse("mouseMoved", 1500, 960);
  await sleep(500);
  await e.evaluate("document.querySelector('.rv-vue .te-defilement').focus(); true");
  await toucher("Escape");
  await sleep(700);
  const apres1 = await e.evaluate(`document.querySelector(".rv")?.dataset.epure`);
  if (apres1 === "true") { await toucher("Escape"); await sleep(700); }
  releve("mode épuré, une cellule active : Échap", { premierEchap: apres1 === "true" ? "reste en mode épuré" : "quitte", secondEchap: apres1 === "true" ? ((await e.evaluate(`document.querySelector(".rv")?.dataset.epure`)) === "true" ? "reste en mode épuré" : "quitte") : "—" });
  if ((await e.evaluate(`document.querySelector(".rv")?.dataset.epure`)) === "true") { await toucher("e", CTRL | MAJ); await sleep(700); }
  // Synthèse : carte Ajouter, réglages d'un widget en carte
  await versVue("Synthèse", `document.querySelector('[data-essai="page"]')`);
  await e.click(essai("ajouter-widget"));
  await sleep(800);
  await deux("demande-30-carte-ajout", 100);
  await toucher("Escape");
  await e.click(essai("compositions"));
  await sleep(500);
  await e.click(`document.querySelector('[role^="menuitem"]')`);
  await sleep(2000);
  const premierWidget = await e.evaluate(`document.querySelector(".sy-cadre")?.dataset.widget ?? null`);
  if (premierWidget) {
    const c = await point(`document.querySelector('.sy-cadre[data-widget="${premierWidget}"]')`);
    await e.mouse("mouseMoved", c.x, c.y);
    await e.mouse("mousePressed", c.x, c.y, { buttons: 1 });
    await e.mouse("mouseReleased", c.x, c.y);
    await sleep(300);
    await toucher("Enter");
    await sleep(900);
    await deux("demande-31-reglages-widget", 100);
    await toucher("Escape");
  }
  // Présentation : ouverture, un pas, liste des pas
  await versVue("Tableau", `document.querySelector('.rv-vue .te-l')`);
  await e.click(essai("presenter"));
  await exiger("présentation", essai("presentation"));
  await sleep(1300);
  await deux("demande-32-presentation-ouverture", 100);
  await e.click(parTexte('[data-essai="ouverture-presentation"] [role="radio"]', "Tous"));
  await sleep(500);
  await e.evaluate(`document.activeElement?.blur(); document.querySelector('[data-essai="presentation"]').focus(); true`);
  await toucher("ArrowRight");
  await sleep(1500);
  await deux("demande-33-presentation-pas", 100);
  await toucher("g");
  await sleep(800);
  await capture("demande-34-presentation-liste-sombre");
  await toucher("Escape");
  await toucher("Escape");
  await sleep(800);
  await arreter();
}

/** États : erreurs à l'accueil, chargement, écriture refusée, volet vide, palette sans résultat, page figée, version introuvable. */
async function etatsPasse() {
  await demarrer("profil-etats");
  await exiger("accueil", `document.querySelector(".ac-chemin input")`);
  await e.click(`document.querySelector(".ac-chemin input")`);
  await e.fill(`${etats}\\Introuvable`);
  await e.click(essai("ouvrir-chemin"));
  await e.until(`document.querySelector('[data-essai="ouverture"] .encart-erreur, [data-essai="ouverture"] [role="alert"]')`, 6000);
  await sleep(600);
  await deux("etats-01-dossier-introuvable", 100);
  releve("erreur du dossier introuvable", await e.evaluate(`document.querySelector('[data-essai="ouverture"] .encart-erreur, [data-essai="ouverture"] [role="alert"]')?.innerText.replace(/\\s+/g, " ") ?? "aucune"`));
  // Dossier des états : 10, 09, jumeau de 10, classeur illisible
  await e.click(`document.querySelector(".ac-chemin input")`);
  await e.fill(etats);
  await e.click(essai("ouvrir-chemin"));
  await exiger("dossier des états", `document.querySelectorAll('[data-essai="classeurs"] .ec-option').length >= 4`);
  await e.click(option('[data-essai="classeurs"]', ILLISIBLE));
  await sleep(2500);
  await deux("etats-02-classeur-illisible", 100);
  releve("classeur illisible", await e.evaluate(`document.querySelector('[data-essai="detail"]')?.innerText.replace(/\\s+/g, " ").slice(0, 300) ?? document.querySelector(".ac")?.innerText.replace(/\\s+/g, " ").slice(0, 300)`));
  // Revue 10 face au jumeau : aucun écart
  await monter(NOMS["10"], "T_CAT", JUMEAU, { responsable: false });
  await eloigner();
  await capture("etats-03-revue-sans-ecart-sombre");
  await e.click(essai("deplier-volet"));
  await sleep(1000);
  await deux("etats-04-volet-vide", 100);
  await toucher("Escape");
  await sleep(300);
  // Palette sans résultat
  await toucher("k", CTRL);
  await exiger("palette", essai("palette-commandes"));
  await e.send("Input.insertText", { text: "zzqx" });
  await sleep(700);
  await capture("etats-05-palette-sans-resultat-sombre");
  await toucher("Escape");
  await sleep(400);
  // Synthèse vide
  await versVue("Synthèse", `document.querySelector('[data-essai="page"]')`);
  await eloigner();
  await deux("etats-06-synthese-vide", 100);
  await versVue("Tableau", `document.querySelector('.rv-vue .te-l')`);
  // Écriture refusée (pas de droit d'écriture) : replis
  await eloigner();
  await toucher("s", CTRL);
  await exiger("replis proposés", essai("replis"));
  await sleep(800);
  await deux("etats-07-ecriture-refusee", 100);
  releve("encart d'écriture refusée", await e.evaluate(`${essai("incident")}?.innerText.replace(/\\s+/g, " ")`));
  await survolerPoint(essai("etat-enregistrement"));
  await sleep(900);
  await capture("etats-08-bouton-refuse-sombre", { x: 800, y: 0, width: 800, height: 200 });
  await eloigner();
  await arreter();

  // Gros classeur : chargement (Volume B), puis revue enregistrée et rouverte, version introuvable
  await demarrer("profil-etats2");
  await ouvrirDossier(volume, 2);
  await e.click(option('[data-essai="classeurs"]', "Volume B.xlsx"));
  await sleep(250);
  await capture("etats-09-lecture-volume-sombre");
  await exiger("Volume B lu", essai("nouvelle-revue"), 60000);
  await e.click(`document.querySelector('button[aria-label="Changer de dossier"]')`);
  await exiger("saisie d'un chemin", `document.querySelector(".ac-chemin input")`);
  await ouvrirDossier(suivi);
  await monter(NOMS["10"], "T_CAT", NOMS["09"]);
  await ajouterAout();
  await ongletTableau("T_CAT");
  await menuVersions("Face à Septembre 2026");
  await toucher("s", CTRL);
  await exiger("replis proposés", essai("replis"));
  await e.click(essai("telecharger-classeur"));
  let recu = null;
  for (let i = 0; i < 150 && !recu; i++) { recu = (await readdir(telechargements)).find((n) => n === NOMS["10"]) ?? null; await sleep(150); }
  if (!recu) throw new Error("classeur complété non téléchargé");
  await sleep(500);
  await copyFile(`${telechargements}\\${NOMS["10"]}`, `${suivi}\\${NOMS["10"]}`);
  await utimes(`${suivi}\\${NOMS["10"]}`, new Date(DATES["10"]), new Date(DATES["10"]));
  await rm(`${telechargements}\\${NOMS["10"]}`, { force: true });
  await sleep(600);
  await capture("etats-10-apres-telechargement-sombre");
  await toucher("s", CTRL);
  await sleep(2500);
  await capture("etats-11-reenregistrement-sombre");
  releve("messages après Ctrl+S, classeur replacé", await e.evaluate(`[...document.querySelectorAll(".message")].map((m) => m.innerText.replace(/\\s+/g, " ")).join(" | ")`));
  await e.click(essai("accueil"));
  await exiger("accueil", `document.querySelectorAll('[data-essai="classeurs"] .ec-option').length >= 3`);
  await transition();
  await e.click(option('[data-essai="classeurs"]', NOMS["10"]));
  await exiger("revue proposée", essai("ouvrir-revue"));
  await sleep(600);
  await deux("etats-12-accueil-revue-existante", 100);
  await film.filmer("etats-13-film-reouverture", () => e.click(essai("ouvrir-revue")), { instants: [100, 300, 700], duree: 2500 });
  await exiger("revue rouverte", `document.querySelector('.rv-vue .te-l')`, 20000);
  // Version introuvable
  const archive = "Suivi coûts projet ATLAS - 2026-08 (archive).xlsx";
  await rename(`${suivi}\\${NOMS["08"]}`, `${suivi}\\${archive}`);
  await e.click(essai("accueil"));
  await exiger("accueil", `document.querySelectorAll('[data-essai="classeurs"] .ec-option').length >= 3`);
  await transition();
  await e.click(`document.querySelector('button[aria-label="Actualiser la liste"]')`);
  await exiger("liste actualisée", option('[data-essai="classeurs"]', archive));
  await e.click(option('[data-essai="classeurs"]', NOMS["10"]));
  await exiger("revue proposée", essai("ouvrir-revue"));
  await e.click(essai("ouvrir-revue"));
  await exiger("version introuvable", essai("introuvable"), 15000);
  await sleep(600);
  await deux("etats-14-version-introuvable", 100);
  await rename(`${suivi}\\${archive}`, `${suivi}\\${NOMS["08"]}`);
  await arreter();

  // Page figée : exportée par la palette, rouverte dans un Edge neuf
  await demarrer("profil-etats3");
  await ouvrirDossier(suivi);
  await monter(NOMS["09"], "T_CAT", NOMS["08"]);
  await toucher("k", CTRL);
  await exiger("palette", `document.activeElement?.getAttribute("role") === "combobox"`);
  await e.send("Input.insertText", { text: "page figée" });
  await e.until(`document.querySelector('[data-essai="palette-commandes"] [role="option"][aria-selected="true"]')?.dataset.id === "export:page-figee"`, 3000);
  await toucher("Enter");
  let figee = null;
  for (let i = 0; i < 150 && !figee; i++) { figee = (await readdir(telechargements)).find((n) => n.endsWith(".html") && !n.endsWith(".crdownload")) ?? null; await sleep(150); }
  await arreter();
  if (!figee) throw new Error("page figée non téléchargée");
  await demarrer("profil-figee");
  await e.goto(url(`${telechargements}\\${figee}`));
  await exiger("page figée : grille", `document.querySelector('.rv-vue .te-l')`, 20000);
  await sleep(1500);
  await eloigner();
  await deux("etats-15-page-figee", 100);
  releve("page figée : barre", await e.evaluate(`document.querySelector(".rv-barre")?.innerText.replace(/\\s+/g, " ")`));
  await survoler("atl-1", "Engagé");
  await capture("etats-16-page-figee-carte-sombre");
  await eloigner();
  await versVue("Synthèse", `document.querySelector('[data-essai="page"], [data-essai="page-lecture"]')`);
  await capture("etats-17-page-figee-synthese-sombre");
  await arreter();
}

/** Tailles d'écran : accueil, montage, revue, synthèse, présentation à 1366, 1920 et 2560 px. */
async function tailles() {
  await demarrer("profil-tailles");
  await ouvrirDossier(suivi);
  await e.click(option('[data-essai="classeurs"]', NOMS["10"]));
  await exiger("classeur 10 lu", essai("nouvelle-revue"));
  const formats = [[1366, 768], [1920, 1080], [2560, 1440]];
  const tour = async (nom) => {
    for (const [l, h] of formats) {
      await e.send("Emulation.setDeviceMetricsOverride", { width: l, height: h, deviceScaleFactor: 1, mobile: false });
      await sleep(900);
      await capture(`tailles-${nom}-${l}`);
      const d = await debordements();
      releve(`${nom} à ${l} × ${h}`, d.length ? d.join(" ; ") : "rien ne déborde");
      if (nom === "revue") releve(`revue au repos à ${l} × ${h}`, await auRepos());
    }
    await e.send("Emulation.clearDeviceMetricsOverride");
    await sleep(600);
  };
  await tour("accueil");
  await e.click(essai("nouvelle-revue"));
  await exiger("montage", etape("tableau"));
  await transition();
  await e.click(option('[data-essai="tableaux-principal"]', "T_CAT"));
  await suivant("version");
  await e.click(option('[data-essai="classeurs-compares"]', NOMS["09"]));
  await exiger("T_CAT repris", essai("tableau-repris"));
  await suivant("colonnes");
  await tour("montage-colonnes");
  await choisirDansListe(`document.querySelector('[data-essai="correspondance"] [data-colonne="Pilote du lot"] .liste-declencheur')`, "Responsable");
  await suivant("pivot");
  await e.click(essai("etape-suivante"));
  await exiger("revue", `document.querySelector('.rv-vue .te-l')`, 30000);
  await ajouterTableau("T_Risques", "TableauRisques");
  await ongletTableau("T_CAT");
  await eloigner();
  await tour("revue");
  await versVue("Synthèse", `document.querySelector('[data-essai="page"]')`);
  await e.click(essai("compositions"));
  await sleep(500);
  await e.click(`document.querySelector('[role^="menuitem"]')`);
  await sleep(2200);
  await eloigner();
  await tour("synthese");
  await versVue("Tableau", `document.querySelector('.rv-vue .te-l')`);
  await e.click(essai("presenter"));
  await exiger("présentation", essai("presentation"));
  await e.click(parTexte('[data-essai="ouverture-presentation"] [role="radio"]', "Tous"));
  await e.evaluate(`document.activeElement?.blur(); document.querySelector('[data-essai="presentation"]').focus(); true`);
  await toucher("ArrowRight");
  await sleep(1500);
  await tour("presentation");
  await toucher("Escape");
  await arreter();
}

/** Mouvement : chaque transition majeure en cinq images (planche), puis quelques-unes en mouvement réduit. */
async function mouvement() {
  await demarrer("profil-mouvement");
  await ouvrirDossier(suivi);
  await e.click(option('[data-essai="classeurs"]', NOMS["10"]));
  await exiger("classeur 10 lu", essai("nouvelle-revue"));
  await sleep(600);
  await film.filmer("mvt-01-accueil-montage", () => e.click(essai("nouvelle-revue")), { instants: [40, 120, 220] });
  await e.click(option('[data-essai="tableaux-principal"]', "T_CAT"));
  await sleep(700);
  await film.filmer("mvt-02-etape-suivante", () => e.click(essai("etape-suivante")), { instants: [40, 120, 220] });
  await e.click(option('[data-essai="classeurs-compares"]', NOMS["09"]));
  await exiger("T_CAT repris", essai("tableau-repris"));
  await suivant("colonnes");
  await choisirDansListe(`document.querySelector('[data-essai="correspondance"] [data-colonne="Pilote du lot"] .liste-declencheur')`, "Responsable");
  await suivant("pivot");
  await sleep(800);
  await film.filmer("mvt-03-montage-revue", () => e.click(essai("etape-suivante")), { instants: [80, 200, 400], duree: 1600 });
  await exiger("revue", `document.querySelector('.rv-vue .te-l')`, 30000);
  await ajouterTableau("T_Risques", "TableauRisques");
  await ajouterAout();
  await ongletTableau("T_CAT");
  await menuVersions("Face à Septembre 2026");
  await eloigner();
  await film.filmer("mvt-04-onglet-tableau", () => e.click(parTexte('[role="tab"]', "T_Risques")), { instants: [40, 120, 240], duree: 1000 });
  await ongletTableau("T_CAT");
  await eloigner();
  await film.filmer("mvt-05-vers-synthese", () => e.click(`[...document.querySelectorAll('.rv-barre [role="radio"]')].find((x) => x.textContent.trim() === "Synthèse")`), { instants: [60, 140, 260], duree: 1000 });
  await sleep(500);
  await film.filmer("mvt-06-vers-tableau", () => e.click(`[...document.querySelectorAll('.rv-barre [role="radio"]')].find((x) => x.textContent.trim() === "Tableau")`), { instants: [60, 140, 260], duree: 1000 });
  await exiger("grille", `document.querySelector('.rv-vue .te-l')`);
  await eloigner();
  await film.filmer("mvt-07-volet-ouverture", () => e.click(essai("deplier-volet")), { instants: [40, 100, 180], duree: 800, zone: { x: 0, y: 0, l: 800, h: 600 } });
  await sleep(300);
  await film.filmer("mvt-08-volet-ancrage", () => e.click(essai("ancrer-volet")), { instants: [40, 100, 180], duree: 800, zone: { x: 0, y: 0, l: 1000, h: 500 } });
  await film.filmer("mvt-09-volet-ecart-vise", () => e.click(`[...document.querySelectorAll('[data-essai="ecart-volet"]')].at(-1)`), { instants: [100, 300, 600], duree: 1600 });
  await e.click(essai("ancrer-volet"));
  await sleep(300);
  await film.filmer("mvt-10-volet-fermeture", () => toucher("Escape"), { instants: [40, 100, 180], duree: 700, zone: { x: 0, y: 0, l: 800, h: 600 } });
  await toucher("Escape");
  await eloigner();
  // Mini-carte : naissance au survol, glissement vers la voisine, déploiement au clic
  await amener("atl-1", "Engagé");
  const a = await point(cellule("atl-1", "Engagé")), b = await point(cellule("atl-1.1", "Engagé"));
  const zoneCarte = { x: Math.max(0, Math.round(a.x - 200)), y: Math.max(0, Math.round(a.y - 120)), l: 760, h: 520 };
  await film.filmer("mvt-11-mini-carte-naissance", async () => { await e.mouse("mouseMoved", a.x - 10, a.y); await e.mouse("mouseMoved", a.x, a.y); }, { instants: [250, 320, 420], duree: 1000, zone: zoneCarte });
  await film.filmer("mvt-12-mini-carte-glisse", async () => { await e.mouse("mouseMoved", b.x, b.y - 4); await e.mouse("mouseMoved", b.x, b.y); }, { instants: [40, 100, 200], duree: 900, zone: zoneCarte });
  await film.filmer("mvt-13-mini-carte-deploiement", () => cliquer(cellule("atl-1.1", "Engagé")), { instants: [40, 120, 220], duree: 900, zone: zoneCarte });
  await film.filmer("mvt-14-mini-carte-version", () => cliquer(`${essai("mini-carte")}.querySelector('[aria-label="Version précédente"]')`), { instants: [40, 120, 220], duree: 900, zone: zoneCarte });
  await toucher("Escape");
  await eloigner();
  await e.evaluate("document.querySelector('.rv-vue .te-defilement').focus(); true");
  await film.filmer("mvt-15-version-alt-gauche", () => toucher("ArrowLeft", ALT), { instants: [60, 160, 300], duree: 1200 });
  await toucher("ArrowRight", ALT);
  await sleep(800);
  await eloigner();
  await film.filmer("mvt-16-carte-affichage", () => e.click(essai("outil-affichage")), { instants: [30, 80, 150], duree: 600, zone: { x: 700, y: 0, l: 900, h: 640 } });
  await toucher("Escape");
  await sleep(300);
  await film.filmer("mvt-17-menu-plus", () => e.click(essai("menu-plus")), { instants: [30, 80, 150], duree: 600, zone: { x: 1000, y: 0, l: 600, h: 640 } });
  await toucher("Escape");
  await sleep(300);
  await eloigner();
  await film.filmer("mvt-18-palette", () => toucher("k", CTRL), { instants: [30, 80, 150], duree: 600 });
  await e.send("Input.insertText", { text: "risq" });
  await sleep(400);
  await film.filmer("mvt-19-palette-vers-tableau", () => toucher("Enter"), { instants: [60, 160, 300], duree: 1200 });
  await ongletTableau("T_CAT");
  await eloigner();
  await film.filmer("mvt-20-epure", () => toucher("e", CTRL | MAJ), { instants: [40, 120, 220], duree: 800 });
  await toucher("Escape");
  await sleep(700);
  await film.filmer("mvt-21-presentation-entree", () => e.click(essai("presenter")), { instants: [60, 160, 300], duree: 1200 });
  await e.click(parTexte('[data-essai="ouverture-presentation"] [role="radio"]', "Tous"));
  await e.evaluate(`document.activeElement?.blur(); document.querySelector('[data-essai="presentation"]').focus(); true`);
  await sleep(400);
  await film.filmer("mvt-22-presentation-premier-pas", () => toucher("ArrowRight"), { instants: [80, 200, 400], duree: 1400 });
  await film.filmer("mvt-23-presentation-pas-suivant", () => toucher("ArrowRight"), { instants: [80, 200, 400], duree: 1400 });
  await film.filmer("mvt-24-presentation-sortie", () => toucher("Escape"), { instants: [60, 160, 300], duree: 1000 });
  await sleep(500);
  await eloigner();
  // Synthèse : dépôt d'un widget, ouverture des réglages
  await versVue("Synthèse", `document.querySelector('[data-essai="page"]')`);
  await e.click(essai("ajouter-widget"));
  await exiger("carte « Ajouter »", `document.querySelector('[data-essai="carte-ajout"] .sy-tuile')`);
  await sleep(500);
  const tuile = await point(`document.querySelector('.sy-carte-ajout .sy-tuile[data-sorte="indicateur"]')`);
  const cible = await e.evaluate(`(() => { const r = document.querySelector('[data-essai="page"]').getBoundingClientRect(); return { x: r.left + r.width * 0.3, y: r.top + r.height * 0.35 }; })()`);
  await film.filmer("mvt-25-glisser-widget", async () => {
    await e.mouse("mouseMoved", tuile.x, tuile.y);
    await e.mouse("mousePressed", tuile.x, tuile.y, { buttons: 1 });
    for (let i = 1; i <= 16; i++) { await e.mouse("mouseMoved", tuile.x + (cible.x - tuile.x) * (i / 16), tuile.y + (cible.y - tuile.y) * (i / 16), { buttons: 1 }); await sleep(18); }
  }, { instants: [100, 200, 300], duree: 300 });
  await film.filmer("mvt-26-depot-widget", () => e.mouse("mouseReleased", cible.x, cible.y), { instants: [60, 160, 400], duree: 1200 });
  await sleep(600);
  await film.filmer("mvt-27-reglages-widget", () => toucher("Enter"), { instants: [40, 100, 200], duree: 700 });
  await toucher("Escape");
  await toucher("Escape");
  await versVue("Tableau", `document.querySelector('.rv-vue .te-l')`);
  // Habillage : dévoilement circulaire depuis le menu « ⋯ »
  await e.click(essai("menu-plus"));
  await exiger("menu « ⋯ »", parTexte('[role^="menuitem"]', "Habillage"));
  await film.filmer("mvt-28-habillage", () => e.click(parTexte('[role^="menuitem"]', "Habillage")), { instants: [40, 120, 200], duree: 900 });
  await sleep(500);
  await e.evaluate(`document.documentElement.dataset.habillage = "sombre"; localStorage.setItem("comparateur-excel.habillage", "sombre"); true`);
  // Message avec « Annuler » (suppression d'un onglet de tableau)
  await eloigner();
  await clicDroit(parTexte('[role="tab"]', "T_Risques"));
  releve("menu de l'onglet", await e.evaluate(`[...document.querySelectorAll('.menu .menu-element')].map((x) => x.innerText.replace(/\\s+/g, " ")).join(" | ")`));
  const retirer = await e.evaluate(`!!${parTexte(".menu .menu-element", "Retirer")}`);
  if (retirer) await film.filmer("mvt-29-message-annuler", () => e.click(parTexte(".menu .menu-element", "Retirer")), { instants: [60, 160, 300], duree: 1200 });
  else await toucher("Escape");
  await sleep(500);
  await capture("mvt-30-message-sombre");
  // Mouvement réduit émulé
  await e.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await eloigner();
  await film.filmer("mvt-31-reduit-volet", () => e.click(essai("deplier-volet")), { instants: [40, 100, 180], duree: 600, zone: { x: 0, y: 0, l: 800, h: 600 } });
  await toucher("Escape");
  await eloigner();
  await amener("atl-1", "Engagé");
  const c = await point(cellule("atl-1", "Engagé"));
  await film.filmer("mvt-32-reduit-mini-carte", async () => { await e.mouse("mouseMoved", c.x - 10, c.y); await e.mouse("mouseMoved", c.x, c.y); }, { instants: [250, 320, 420], duree: 900, zone: { x: Math.max(0, Math.round(c.x - 200)), y: Math.max(0, Math.round(c.y - 120)), l: 760, h: 520 } });
  await eloigner();
  await film.filmer("mvt-33-reduit-synthese", () => e.click(`[...document.querySelectorAll('.rv-barre [role="radio"]')].find((x) => x.textContent.trim() === "Synthèse")`), { instants: [40, 100, 200], duree: 700 });
  await e.send("Emulation.setEmulatedMedia", { features: [] });
  await arreter();
}

/** Clavier seul : ordre de tabulation, anneau de focus, Échap, retour du focus. */
async function clavier() {
  await demarrer("profil-clavier");
  await exiger("accueil", `document.querySelector(".ac-chemin input")`);
  const focus = () => e.evaluate(`(() => { const a = document.activeElement; if (!a || a === document.body) return { nom: "body" }; const s = getComputedStyle(a); const anneau = (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) || /rgb/.test(s.boxShadow); const r = a.getBoundingClientRect(); return { nom: (a.getAttribute("aria-label") || a.textContent.trim() || a.placeholder || a.tagName).slice(0, 40), role: a.getAttribute("role") ?? a.tagName.toLowerCase(), anneau, visible: r.width > 0 && r.bottom > 0 && r.top < innerHeight, contour: s.outlineStyle + " " + s.outlineWidth + " " + s.outlineColor + " / " + s.boxShadow.slice(0, 60) }; })()`);
  const parcourir = async (nom, n) => {
    const vus = [];
    for (let i = 0; i < n; i++) { await toucher("Tab"); await sleep(120); vus.push(await focus()); }
    releve(`Tab × ${n} (${nom})`, vus.map((f) => `${f.nom}${f.anneau ? "" : " [SANS ANNEAU]"}${f.visible === false ? " [HORS ÉCRAN]" : ""}`).join(" → "));
    return vus;
  };
  await e.evaluate("document.activeElement?.blur(); true");
  await parcourir("accueil vide", 8);
  await e.evaluate(`document.querySelector(".ac-chemin input").focus(); true`);
  await e.fill(suivi);
  await toucher("Enter");
  await exiger("dossier ouvert", `document.querySelectorAll('[data-essai="classeurs"] .ec-option').length >= 3`);
  await sleep(800);
  await e.evaluate("document.activeElement?.blur(); true");
  await parcourir("accueil, dossier ouvert", 10);
  // Liste des classeurs au clavier, puis « Nouvelle revue »
  await e.evaluate(`document.querySelector('[data-essai="classeurs"]').focus(); true`);
  await toucher("ArrowDown");
  await sleep(1500);
  await capture("clavier-01-accueil-liste-focus-sombre");
  for (let i = 0; i < 25 && !(await e.evaluate(`document.activeElement?.dataset.essai === "nouvelle-revue"`)); i++) await toucher("Tab");
  await capture("clavier-02-focus-nouvelle-revue-sombre");
  await toucher("Enter");
  await exiger("montage", etape("tableau"));
  await sleep(700);
  await parcourir("montage, étape tableau", 6);
  await e.evaluate(`document.querySelector('[data-essai="tableaux-principal"]').focus(); true`);
  await toucher("ArrowDown");
  await sleep(500);
  await capture("clavier-03-montage-focus-sombre");
  await toucher("Enter", CTRL);
  await exiger("étape version", etape("version"));
  await sleep(700);
  await e.evaluate(`document.querySelector('[data-essai="classeurs-compares"]').focus(); true`);
  await toucher("ArrowDown");
  await toucher("ArrowDown");
  await sleep(1200);
  await toucher("Enter", CTRL);
  await exiger("étape colonnes", etape("colonnes"));
  await sleep(900);
  await toucher("Enter", CTRL);
  await exiger("étape pivot", etape("pivot"));
  await sleep(900);
  await toucher("Enter", CTRL);
  await exiger("revue", `document.querySelector('.rv-vue .te-l')`, 20000);
  await sleep(1200);
  releve("focus à l'arrivée sur la revue", await focus());
  const tabs = await parcourir("revue", 22);
  await capture("clavier-04-revue-focus-sombre");
  // Échap ferme la couche du dessus, focus rendu
  const couche = async (nom, ouvrir, signal) => {
    await e.evaluate("document.querySelector('.rv-vue .te-defilement').focus(); true");
    await ouvrir();
    const ouverte = !!(await e.until(`!!(${signal})`, 3000));
    await sleep(500);
    const dedans = await focus();
    await toucher("Escape");
    const fermee = !!(await e.until(`!(${signal})`, 3000));
    await sleep(300);
    releve(`couche ${nom}`, { ouverte, focusDedans: dedans.nom, anneau: dedans.anneau, fermeeParEchap: fermee, focusApres: (await focus()).nom });
  };
  await couche("palette (Ctrl+K)", () => toucher("k", CTRL), essai("palette-commandes"));
  await couche("raccourcis (?)", () => toucher("?", MAJ), essai("raccourcis"));
  await couche("aide (F1)", () => toucher("F1"), essai("panneau-aide"));
  await couche("préférences (Ctrl+,)", () => toucher(",", CTRL), essai("preferences"));
  await couche("volet (V)", () => toucher("v"), `document.querySelector('[data-essai="volet"]')?.dataset.replie === "false"`);
  await couche("mini-carte (F7)", () => toucher("F7"), essai("mini-carte"));
  await couche("menu de la cellule (Maj+F10)", () => toucher("F10", MAJ), `document.querySelector(".menu")`);
  // Barre au clavier : menu « ⋯ » ouvert par Entrée, flèches, Échap
  await e.evaluate(`${essai("menu-plus")}.focus(); true`);
  await toucher("Enter");
  await sleep(500);
  const menuOuvert = await e.evaluate(`!!document.querySelector(".menu")`);
  await toucher("ArrowDown");
  await toucher("ArrowDown");
  await sleep(200);
  await capture("clavier-05-menu-plus-clavier-sombre");
  const dansMenu = await focus();
  await toucher("Escape");
  await sleep(300);
  releve("menu « ⋯ » au clavier", { ouvert: menuOuvert, focus: dansMenu.nom, anneau: dansMenu.anneau, focusApres: (await focus()).nom });
  // Piège : Tab dans les préférences reste dans la fenêtre
  await toucher(",", CTRL);
  await sleep(700);
  const piege = [];
  for (let i = 0; i < 14; i++) { await toucher("Tab"); piege.push(await e.evaluate(`!!document.activeElement?.closest('[data-essai="preferences"]')`)); }
  releve("préférences : le focus reste dans la fenêtre au Tab", piege.every(Boolean) ? "oui" : piege.map((x) => (x ? "o" : "x")).join(""));
  await capture("clavier-06-preferences-focus-sombre");
  await toucher("Escape");
  await sleep(300);
  // Synthèse et présentation au clavier
  await e.evaluate("document.activeElement?.blur(); true");
  await toucher("k", CTRL);
  await e.send("Input.insertText", { text: "synthèse" });
  await sleep(500);
  releve("palette « synthèse »", await e.evaluate(`[...document.querySelectorAll('[data-essai="palette-commandes"] [role="option"]')].slice(0, 5).map((o) => o.innerText.replace(/\\s+/g, " ")).join(" | ")`));
  await toucher("Enter");
  await sleep(1000);
  releve("vue après la palette « synthèse »", await e.evaluate(`document.querySelector('[data-essai="page"]') ? "synthèse" : "tableau"`));
  await parcourir("synthèse", 10);
  await capture("clavier-07-synthese-focus-sombre");
  await arreter();
}

/** Délais perçus : ouverture, changement de version, tri, filtre, dépôt d'un widget, pas de présentation ; jeu d'essai puis volume. */
async function reactivite() {
  await demarrer("profil-reactivite");
  await exiger("accueil", `document.querySelector(".ac-chemin input")`);
  await e.click(`document.querySelector(".ac-chemin input")`);
  await e.fill(suivi);
  await mesurer("ouverture du dossier (3 classeurs)", () => e.click(essai("ouvrir-chemin")), `document.querySelectorAll('[data-essai="classeurs"] .ec-option').length >= 3`);
  await mesurer("lecture du classeur 10 (détail)", () => e.click(option('[data-essai="classeurs"]', NOMS["10"])), essai("nouvelle-revue"));
  await e.click(essai("nouvelle-revue"));
  await exiger("montage", etape("tableau"));
  await transition();
  await mesurer("choix de T_CAT (aperçu)", () => e.click(option('[data-essai="tableaux-principal"]', "T_CAT")), `document.querySelectorAll(".mo-apercu tbody tr").length > 5`);
  await suivant("version");
  await mesurer("choix du classeur 09 (tableau repris)", () => e.click(option('[data-essai="classeurs-compares"]', NOMS["09"])), essai("tableau-repris"));
  await suivant("colonnes");
  await suivant("pivot");
  await exiger("pivot", `document.querySelector('[data-essai="candidats-pivot"] .ec-option.choisie')`);
  await mesurer("Terminer → grille de la revue", () => e.click(essai("etape-suivante")), `document.querySelector('.rv-vue .te-l .te-c')`);
  await sleep(800);
  await ajouterAout();
  await ongletTableau("T_CAT");
  await menuVersions("Face à Septembre 2026");
  await eloigner();
  await e.evaluate("document.querySelector('.rv-vue .te-defilement').focus(); true");
  await mesurer("version comparée (Alt+←)", () => toucher("ArrowLeft", ALT), `document.querySelector('[data-essai="versions"] span')?.innerText.includes("Août")`);
  await mesurer("version comparée (Alt+→)", () => toucher("ArrowRight", ALT), `document.querySelector('[data-essai="versions"] span')?.innerText.includes("Septembre")`);
  await e.evaluate(`document.querySelector('.rv-vue [data-entete^="CAT"]').scrollIntoView({ inline: "center", block: "nearest" }); true`);
  await clicDroit(`document.querySelector('.rv-vue [data-entete^="CAT"]')`);
  await mesurer("tri décroissant sur CAT", () => e.click(parTexte(".menu-element", "Trier par ordre décroissant")), `document.querySelector('.rv-vue [data-entete^="CAT"]')?.getAttribute("aria-sort") === "descending"`);
  await amener("atl-1.1", "Statut");
  await clicDroit(cellule("atl-1.1", "Statut"));
  await mesurer("filtre sur une valeur (clic droit)", () => e.click(parTexte(".menu-element", "Filtrer sur")), `!!document.querySelector('[data-essai="lignes-reduites"]')`);
  await versVue("Synthèse", `document.querySelector('[data-essai="page"]')`);
  await e.click(essai("ajouter-widget"));
  await exiger("carte « Ajouter »", `document.querySelector('[data-essai="carte-ajout"] .sy-tuile')`);
  await sleep(400);
  const avant = await e.evaluate(`document.querySelectorAll(".sy-cadre").length`);
  await e.evaluate(`document.querySelector('.sy-carte-ajout .sy-tuile[data-sorte="barres"]').focus(); true`);
  await mesurer("pose d'un widget (Entrée sur une tuile)", () => toucher("Enter"), `document.querySelectorAll(".sy-cadre").length > ${avant}`);
  await toucher("Escape");
  await toucher("Escape");
  await versVue("Tableau", `document.querySelector('.rv-vue .te-l')`);
  await e.click(essai("presenter"));
  await exiger("présentation", essai("presentation"));
  await e.click(parTexte('[data-essai="ouverture-presentation"] [role="radio"]', "Tous"));
  await e.evaluate(`document.activeElement?.blur(); document.querySelector('[data-essai="presentation"]').focus(); true`);
  await mesurer("présentation : premier pas", () => toucher("ArrowRight"), `document.querySelector('[data-essai="presentation"]')?.dataset.rang === "1"`);
  await mesurer("présentation : pas suivant", () => toucher("ArrowRight"), `document.querySelector('[data-essai="presentation"]')?.dataset.rang === "2"`);
  await toucher("Escape");
  await arreter();

  // Volume : Volume B face à Volume A
  await demarrer("profil-reactivite2");
  await ouvrirDossier(volume, 2);
  await mesurer("volume : lecture de Volume B (détail)", () => e.click(option('[data-essai="classeurs"]', "Volume B.xlsx")), essai("nouvelle-revue"), 60000);
  await e.click(essai("nouvelle-revue"));
  await exiger("montage", etape("tableau"));
  await transition();
  await mesurer("volume : choix de T_Volume (aperçu)", () => e.click(option('[data-essai="tableaux-principal"]', "T_Volume")), `document.querySelectorAll(".mo-apercu tbody tr").length > 5`, 60000);
  await suivant("version");
  await mesurer("volume : lecture de Volume A (tableau repris)", () => e.click(option('[data-essai="classeurs-compares"]', "Volume A.xlsx")), essai("tableau-repris"), 60000);
  await mesurer("volume : Suivant → colonnes", () => e.click(essai("etape-suivante")), etape("colonnes"), 60000);
  await transition();
  await mesurer("volume : Suivant → pivot (candidats calculés)", () => e.click(essai("etape-suivante")), `document.querySelector('[data-essai="candidats-pivot"] .ec-option.choisie')`, 60000);
  await transition();
  await mesurer("volume : Terminer → grille", () => e.click(essai("etape-suivante")), `document.querySelector('.rv-vue .te-l .te-c')`, 60000);
  await sleep(1500);
  await eloigner();
  await capture("reactivite-01-volume-sombre");
  const entete = await e.evaluate(`document.querySelectorAll('.rv-vue [data-entete]')[3]?.dataset.entete ?? null`);
  if (entete) {
    await clicDroit(`document.querySelector('.rv-vue [data-entete=${texte(entete)}]')`);
    await mesurer(`volume : tri décroissant sur « ${entete} »`, () => e.click(parTexte(".menu-element", "Trier par ordre décroissant")), `document.querySelector('.rv-vue [data-entete=${texte(entete)}]')?.getAttribute("aria-sort") === "descending"`, 60000);
  }
  await mesurer("volume : ouverture du volet (liste)", () => e.click(essai("deplier-volet")), `document.querySelector('[data-essai="ecart-volet"]')`, 60000);
  await sleep(800);
  await capture("reactivite-02-volume-volet-sombre");
  await toucher("Escape");
  await versVue("Synthèse", `document.querySelector('[data-essai="page"]')`).catch((x) => releve("volume : vue Synthèse", x.message));
  await e.click(essai("compositions"));
  await sleep(500);
  await mesurer("volume : composition posée (widgets calculés)", () => e.click(`document.querySelector('[role^="menuitem"]')`), `document.querySelectorAll(".sy-cadre").length >= 3`, 60000);
  await sleep(1500);
  await capture("reactivite-03-volume-synthese-sombre");
  await arreter();
}

/** Geste donné pendant une transition : est-il perdu ? */
async function geste() {
  await demarrer("profil-geste");
  await ouvrirDossier(suivi);
  await e.click(option('[data-essai="classeurs"]', NOMS["10"]));
  await exiger("classeur 10 lu", essai("nouvelle-revue"));
  await sleep(500);
  // 1. Accueil → montage : clic sur T_CAT 120 ms après « Nouvelle revue »
  await e.click(essai("nouvelle-revue"));
  await sleep(120);
  await e.click(option('[data-essai="tableaux-principal"]', "T_CAT")).catch((x) => releve("cas 1", x.message));
  releve("clic 120 ms après « Nouvelle revue » (T_CAT)", (await e.until(`document.querySelector('[data-essai="tableaux-principal"] .ec-option.choisie')?.dataset.cle === "T_CAT"`, 2500)) ? "agit" : "perdu");
  await transition();
  await e.click(option('[data-essai="tableaux-principal"]', "T_CAT"));
  await suivant("version");
  await e.click(option('[data-essai="classeurs-compares"]', NOMS["09"]));
  await exiger("T_CAT repris", essai("tableau-repris"));
  await suivant("colonnes");
  await suivant("pivot");
  await exiger("pivot", `document.querySelector('[data-essai="candidats-pivot"] .ec-option.choisie')`);
  // 2. Montage → revue : clic sur le rail du volet 150 ms après « Terminer »
  await e.click(essai("etape-suivante"));
  await sleep(150);
  const rail = await e.until(`!!${essai("deplier-volet")}`, 1000);
  if (rail) await cliquer(essai("deplier-volet")).catch((x) => releve("cas 2, clic impossible", x.message));
  releve("clic 150 ms après « Terminer » (rail du volet)", rail ? ((await e.until(`!!document.querySelector('[data-essai="ecart-volet"]')`, 2500)) ? "agit" : "perdu") : "rail pas encore à l'écran à 150 ms");
  await sleep(800);
  await toucher("Escape");
  await sleep(500);
  await ajouterTableau("T_Risques", "TableauRisques");
  await ongletTableau("T_CAT");
  await eloigner();
  // 3. Onglet : clic sur un autre onglet puis, 100 ms après, sur une cellule
  await e.click(parTexte('[role="tab"]', "T_Risques"));
  await sleep(100);
  const p = await e.evaluate(`(() => { const c = document.querySelector('.rv-vue .te-corps .te-l:not([aria-hidden]) .te-c[data-colonne]'); if (!c) return null; const r = c.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, cle: c.dataset.cle, colonne: c.dataset.colonne }; })()`);
  if (p) { await e.mouse("mouseMoved", p.x, p.y); await e.mouse("mousePressed", p.x, p.y, { buttons: 1 }); await e.mouse("mouseReleased", p.x, p.y); }
  await sleep(900);
  releve("clic sur une cellule 100 ms après un changement d'onglet", p ? { visee: `${p.cle} · ${p.colonne}`, active: await e.evaluate("(() => { const id = document.querySelector('.rv-vue .te-defilement')?.getAttribute('aria-activedescendant'); const c = id && document.getElementById(id); return c ? c.dataset.cle + ' · ' + c.dataset.colonne : null; })()"), onglet: await e.evaluate(`document.querySelector('[role="tab"][aria-selected="true"]')?.textContent`) } : "pas de cellule");
  await ongletTableau("T_CAT");
  await eloigner();
  // 4. Tableau → Synthèse : clic sur « Ajouter » 120 ms après
  await e.click(`[...document.querySelectorAll('.rv-barre [role="radio"]')].find((x) => x.textContent.trim() === "Synthèse")`);
  await sleep(120);
  const ajouter = await e.evaluate(`!!${essai("ajouter-widget")}`);
  if (ajouter) await cliquer(essai("ajouter-widget")).catch((x) => releve("cas 4, clic impossible", x.message));
  releve("clic sur « Ajouter » 120 ms après le passage en Synthèse", ajouter ? ((await e.until(`!!document.querySelector('[data-essai="carte-ajout"]')`, 2000)) ? "agit" : "perdu") : "bouton pas encore à l'écran à 120 ms");
  await toucher("Escape");
  await sleep(500);
  // 5. Synthèse → Tableau : clic sur une cellule 120 ms après
  await e.click(`[...document.querySelectorAll('.rv-barre [role="radio"]')].find((x) => x.textContent.trim() === "Tableau")`);
  await sleep(120);
  const q = await e.evaluate(`(() => { const c = document.querySelector('.rv-vue .te-c[data-cle="atl-1"][data-colonne="Engagé"]'); if (!c) return null; const r = c.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  if (q) { await e.mouse("mouseMoved", q.x, q.y); await e.mouse("mousePressed", q.x, q.y, { buttons: 1 }); await e.mouse("mouseReleased", q.x, q.y); }
  await sleep(900);
  releve("clic sur ATL-1 · Engagé 120 ms après le retour au Tableau", q ? ((await e.evaluate(`!!${essai("mini-carte")}?.dataset.deployee`)) ? "agit (carte épinglée)" : `perdu ? carte ${await e.evaluate(`!!${essai("mini-carte")}`)}`) : "cellule pas encore à l'écran");
  await toucher("Escape");
  await eloigner();
  // 6. Retour à l'accueil : clic sur un classeur 120 ms après
  await e.click(essai("accueil"));
  await sleep(120);
  const r = await e.evaluate(`!!${option('[data-essai="classeurs"]', NOMS["09"])}`);
  if (r) await cliquer(option('[data-essai="classeurs"]', NOMS["09"])).catch((x) => releve("cas 6, clic impossible", x.message));
  releve("clic sur le classeur 09 120 ms après « Revenir à l'accueil »", r ? ((await e.until(`${option('[data-essai="classeurs"]', NOMS["09"])}?.getAttribute("aria-selected") === "true"`, 3000)) ? "agit" : "perdu") : "liste pas encore à l'écran");
  await arreter();
}

/** Vérifications ciblées des constats relevés dans les autres passes : chacun rejoué seul, mesuré et capturé de près. */
async function verifs() {
  await demarrer("profil-verifs");
  // Astuce « versions » seule restant à voir : paraît-elle, survit-elle à la fermeture de sa carte et au changement de vue ?
  await e.evaluate(`localStorage.setItem("comparateur-excel.aide.astuces", JSON.stringify("clicDroit,glisser")); true`);
  await e.goto(page);
  await revueComplete({ tableaux: false });
  await e.evaluate("document.querySelector('.rv-vue .te-defilement').focus(); true");
  await toucher("Home", CTRL);
  await toucher("F7");
  const astuce = await e.until(`${essai("astuce")}?.innerText.slice(0, 40) ?? null`, 4000);
  await toucher("Escape");
  await sleep(1200);
  const apresEchap = await e.evaluate(`(() => { const a = ${essai("astuce")}; if (!a) return "absente"; const r = a.getBoundingClientRect(); return "visible à " + Math.round(r.left) + "," + Math.round(r.top) + " (carte " + (${essai("mini-carte")} ? "ouverte" : "fermée") + ")"; })()`);
  await versVue("Synthèse", `document.querySelector('[data-essai="page"]')`);
  const apresVue = await e.evaluate(`${essai("astuce")} ? "visible sur la synthèse" : "absente"`);
  await capture("verifs-01-astuce-orpheline-sombre");
  releve("astuce « versions »", { parait: astuce, apresEchap, apresVue });
  await sleep(9000);
  releve("astuce « versions » 10 s plus tard", await e.evaluate(`${essai("astuce")} ? "encore là" : "partie"`));
  await versVue("Tableau", `document.querySelector('.rv-vue .te-l')`);
  // En-tête figé : une ligne défilée transparaît-elle sous l'en-tête ?
  await eloigner();
  for (const haut of [37, 333]) {
    await e.evaluate(`document.querySelector('.rv-vue .te-defilement').scrollTop = ${haut}; true`);
    await sleep(500);
    const r = await rect(`document.querySelector('.rv-vue .te-entetes')`);
    const { data } = await e.send("Page.captureScreenshot", { format: "png", clip: { x: 40, y: Math.max(0, r.y - 30), width: 760, height: r.h + 70, scale: 2 } });
    await writeFile(`${captures}\\verifs-02-entete-defile-${haut}.png`, Buffer.from(data, "base64"));
    releve(`en-tête figé, défilé de ${haut} px`, await e.evaluate(`(() => { const h = document.querySelector('.rv-vue .te-entetes').getBoundingClientRect(); const y = h.bottom - 2; const x = 120; const el = document.elementFromPoint(x, y); return { entete: Math.round(h.top) + "→" + Math.round(h.bottom), sousLePoint: (el?.className?.toString() ?? "").slice(0, 50), texte: (el?.textContent ?? "").slice(0, 30) }; })()`));
  }
  await e.evaluate(`document.querySelector('.rv-vue .te-defilement').scrollTop = 0; true`);
  // Volet ouvert par V puis fermé par Échap : où va le focus ?
  await e.evaluate("document.querySelector('.rv-vue .te-defilement').focus(); true");
  await toucher("v");
  await sleep(800);
  await toucher("Escape");
  await sleep(800);
  releve("focus après V puis Échap", await e.evaluate(`(() => { const a = document.activeElement; const r = a.getBoundingClientRect(); const volet = document.querySelector('[data-essai="volet"]'); return { element: (a.getAttribute("aria-label") ?? a.className ?? a.tagName).toString().slice(0, 50), rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)], dansLeVolet: !!a.closest('[data-essai="volet"]'), voletReplie: volet?.dataset.replie, visible: !!a.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) }; })()`));
  await capture("verifs-03-focus-apres-volet-sombre");
  // Préférences ouvertes sans focus : où revient le focus ? Le Tab reste-t-il dans la fenêtre ?
  await e.evaluate("document.activeElement?.blur(); true");
  await toucher(",", CTRL);
  await sleep(700);
  const tabs = [];
  for (let i = 0; i < 16; i++) { await toucher("Tab"); tabs.push(await e.evaluate(`(() => { const a = document.activeElement; return (a.closest('[data-essai="preferences"]') ? "" : "HORS:") + (a.getAttribute("aria-label") || a.textContent.trim() || a.placeholder || a.tagName).slice(0, 22); })()`)); }
  releve("préférences, Tab × 16", tabs.join(" → "));
  await toucher("Escape");
  await sleep(500);
  releve("focus après fermeture des préférences ouvertes sans focus", await e.evaluate(`(document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.tagName ?? "").toString()`));
  await capture("verifs-04-focus-apres-preferences-sombre", { x: 0, y: 0, width: 600, height: 120 });
  // Mode épuré, focus sur un bouton de la barre : Échap le quitte-t-il ?
  await toucher("e", CTRL | MAJ);
  await sleep(800);
  await e.mouse("mouseMoved", 800, 1);
  await sleep(700);
  await e.evaluate(`${essai("accueil")}.focus(); true`);
  await sleep(500);
  await toucher("Escape");
  await sleep(600);
  const epure1 = await e.evaluate(`document.querySelector(".rv").dataset.epure`);
  await toucher("Escape");
  await sleep(600);
  releve("mode épuré, focus sur « Revenir à l'accueil » : Échap", { premier: epure1 === "true" ? "reste épuré" : "quitte", second: (await e.evaluate(`document.querySelector(".rv").dataset.epure`)) === "true" ? "reste épuré" : "quitte" });
  if ((await e.evaluate(`document.querySelector(".rv").dataset.epure`)) === "true") await toucher("e", CTRL | MAJ);
  await e.mouse("mouseMoved", 720, 960);
  await sleep(500);
  // Alt+← : la version comparée change-t-elle ?
  await e.evaluate("document.querySelector('.rv-vue .te-defilement').focus(); true");
  const v0 = await e.evaluate(`document.querySelector('[data-essai="versions"]').innerText.replace(/\\s+/g, " ")`);
  await toucher("ArrowLeft", ALT);
  await sleep(900);
  const v1 = await e.evaluate(`document.querySelector('[data-essai="versions"]').innerText.replace(/\\s+/g, " ")`);
  releve("Alt+← depuis le tableau", `${v0} → ${v1}`);
  await toucher("ArrowRight", ALT);
  await sleep(700);
  // Clair : la vue fidèle change-t-elle quelque chose ?
  await e.evaluate(`document.documentElement.dataset.habillage = "clair"`);
  await sleep(500);
  const fond = () => e.evaluate(`getComputedStyle(document.querySelector('.rv-vue .te-c[data-cle="atl-1"][data-colonne="Code WBS"]')).backgroundColor + " / " + getComputedStyle(document.querySelector('.rv-vue .te-c[data-cle="atl-1.2.1"][data-colonne="CAT"]')).backgroundColor`);
  const sansFidele = await fond();
  await e.click(essai("outil-affichage"));
  await exiger("carte « Affichage »", essai("carte-affichage"));
  await cliquer(parTexte('[data-essai="carte-affichage"] .bascule-texte', "Vue fidèle"));
  await sleep(500);
  await toucher("Escape");
  await sleep(400);
  releve("clair : fonds de ATL-1 · Code WBS et ATL-1.2.1 · CAT, sans puis avec vue fidèle", `${sansFidele} → ${await fond()}`);
  await e.click(essai("outil-affichage"));
  await exiger("carte « Affichage »", essai("carte-affichage"));
  await cliquer(parTexte('[data-essai="carte-affichage"] .bascule-texte', "Vue fidèle"));
  await toucher("Escape");
  await e.evaluate(`document.documentElement.dataset.habillage = "sombre"`);
  await sleep(400);
  // Préférence « Repères d'Excel dans la grille » : la grille la suit-elle ?
  await toucher(",", CTRL);
  await sleep(700);
  await cliquer(parTexte('[data-essai="preferences"] .bascule-texte, [data-essai="preferences"] label', "Repères d'Excel"));
  await sleep(400);
  await toucher("Escape");
  await sleep(700);
  releve("préférence « Repères d'Excel » activée dans la fenêtre des préférences", await e.evaluate(`({ lettres: [...document.querySelectorAll('.rv-vue .te-lettre')].filter((x) => x.textContent.trim()).length, cle: localStorage.getItem("comparateur-excel.grille.reperes") })`));
  await capture("verifs-05-reperes-preference-sombre");
  // Indicateur de la synthèse : la valeur comparée est-elle coupée ?
  await versVue("Synthèse", `document.querySelector('[data-essai="page"]')`);
  await e.click(essai("compositions"));
  await sleep(500);
  await e.click(`document.querySelector('[role^="menuitem"]')`);
  await sleep(2200);
  await e.mouse("mouseMoved", 720, 22);
  releve("indicateur : textes coupés", await e.evaluate(`[...document.querySelectorAll('.sy-cadre *')].filter((x) => x.children.length === 0 && x.scrollWidth > x.clientWidth + 1 && /ellipsis/.test(getComputedStyle(x).textOverflow)).map((x) => x.textContent.trim().slice(0, 50) + " (" + x.clientWidth + "/" + x.scrollWidth + " px)").slice(0, 6).join(" | ") || "aucun"`));
  const ind = await rect(`[...document.querySelectorAll('.sy-cadre')].find((c) => c.dataset.sorte === "indicateur")`);
  if (ind) { const { data } = await e.send("Page.captureScreenshot", { format: "png", clip: { x: ind.x - 4, y: ind.y - 4, width: ind.l + 8, height: ind.h + 8, scale: 2 } }); await writeFile(`${captures}\\verifs-06-indicateur.png`, Buffer.from(data, "base64")); }
  await versVue("Tableau", `document.querySelector('.rv-vue .te-l')`);
  // Dépli d'un écart du volet ancré : la liste se recompose-t-elle sans chevauchement ?
  await ouvrirVolet();
  await e.click(essai("ancrer-volet"));
  await sleep(700);
  await film.filmer("verifs-07-depli-volet-ancre", () => e.click(`[...document.querySelectorAll('[data-essai="ecart-volet"]')].at(-2).querySelector(".vl-tete")`), { instants: [80, 160, 300], duree: 1200, zone: { x: 0, y: 40, l: 380, h: 900 }, colonnes: 5 });
  await e.click(essai("ancrer-volet"));
  await toucher("Escape");
  await toucher("Escape");
  await arreter();
}

/** Fin du parcours : commentaire et réussite, annotations, export, enregistrement par le classeur complété, réouverture, version suivante. */
async function suite() {
  await demarrer("profil-suite");
  await ouvrirDossier(suivi);
  await monter(NOMS["10"], "T_CAT", NOMS["09"]);
  releve("titre de la fenêtre, revue neuve", await e.evaluate("document.title"));
  // Commentaire dans la mini-carte : coche, repère, jauge
  await amener("atl-3.1.1", "CAT");
  await cliquer(cellule("atl-3.1.1", "CAT"));
  await e.until(`!!${essai("mini-carte")}?.dataset.deployee`, 2000);
  await sleep(500);
  await cliquer(`${essai("mini-carte")}.querySelector('textarea')`);
  await e.send("Input.insertText", { text: "Avenant n°2 : réservoir de 50 m³ ajouté, validé en comité" });
  const zone = await rect(essai("mini-carte"));
  await film.filmer("suite-01-commentaire-enregistre", () => toucher("Enter", CTRL), { instants: [60, 160, 320], duree: 1100, zone: { x: Math.max(0, zone.x - 20), y: Math.max(0, zone.y - 20), l: Math.min(700, 1600 - Math.max(0, zone.x - 20)), h: Math.min(zone.h + 60, 1000 - Math.max(0, zone.y - 20)) } });
  await toucher("Escape");
  await eloigner();
  releve("après le commentaire", { jauge: await e.evaluate(`${essai("jauge-revue")}.innerText`), titre: await e.evaluate("document.title"), repere: await e.evaluate(`!!${cellule("atl-3.1.1", "CAT")}?.querySelector('.gr-bulle')`) });
  await capture("suite-02-cellule-commentee-sombre", { x: 600, y: 380, width: 700, height: 300 });
  // Annotations : rectangle tracé sur le tableau, zone de texte
  await e.click(essai("outil-annoter"));
  await exiger("carte « Annoter »", essai("carte-annoter"));
  await cliquer(`document.querySelector('[data-essai="carte-annoter"] [data-outil="rectangle"]')`);
  await sleep(300);
  const a = await point(cellule("atl-2.1", "Engagé")), b = await point(cellule("atl-2.2", "CAT"));
  await e.mouse("mouseMoved", a.x - 30, a.y - 8);
  await e.mouse("mousePressed", a.x - 30, a.y - 8, { buttons: 1 });
  for (let i = 1; i <= 10; i++) { await e.mouse("mouseMoved", a.x - 30 + (b.x + 30 - a.x + 30) * (i / 10), a.y - 8 + (b.y + 8 - a.y + 8) * (i / 10), { buttons: 1 }); await sleep(16); }
  await e.mouse("mouseReleased", b.x + 30, b.y + 8);
  await sleep(800);
  await capture("suite-03-annotation-rectangle-sombre");
  await toucher("Escape");
  await eloigner();
  await capture("suite-04-annotation-repos-sombre");
  // Enregistrement : replis, classeur complété téléchargé, replacé ; réouverture
  await toucher("s", CTRL);
  await exiger("replis proposés", essai("replis"));
  await e.click(essai("telecharger-classeur"));
  let recu = null;
  for (let i = 0; i < 150 && !recu; i++) { recu = (await readdir(telechargements)).find((n) => n === NOMS["10"]) ?? null; await sleep(150); }
  if (!recu) throw new Error("classeur complété non téléchargé");
  await sleep(500);
  await capture("suite-05-apres-telechargement-sombre");
  releve("messages après le téléchargement", await e.evaluate(`[...document.querySelectorAll(".message")].map((m) => m.innerText.replace(/\\s+/g, " ")).join(" | ")`));
  releve("bouton Enregistrer après le téléchargement", await e.evaluate(`${essai("etat-enregistrement")}.dataset.etat + " · " + ${essai("etat-enregistrement")}.innerText`));
  await copyFile(`${telechargements}\\${NOMS["10"]}`, `${suivi}\\${NOMS["10"]}`);
  await utimes(`${suivi}\\${NOMS["10"]}`, new Date(DATES["10"]), new Date(DATES["10"]));
  // Version suivante : un classeur de novembre (copie du 10 d'origine) reprend la revue d'octobre
  const novembre = "Suivi coûts projet ATLAS - 2026-11.xlsx";
  await copyFile(`${projet}\\essais\\jeu-essai\\${NOMS["10"]}`, `${suivi}\\${novembre}`);
  await utimes(`${suivi}\\${novembre}`, new Date("2026-12-04T17:30:00"), new Date("2026-12-04T17:30:00"));
  await e.click(essai("accueil"));
  await exiger("accueil", `document.querySelectorAll('[data-essai="classeurs"] .ec-option').length >= 3`);
  await transition();
  await e.click(`document.querySelector('button[aria-label="Actualiser la liste"]')`);
  await exiger("novembre listé", option('[data-essai="classeurs"]', novembre));
  await e.click(option('[data-essai="classeurs"]', novembre));
  await exiger("novembre lu", essai("reprendre-revue"));
  await sleep(500);
  await e.click(essai("reprendre-revue"));
  await exiger("revues du dossier proposées", option('[data-essai="reprise"]', NOMS["10"]));
  await sleep(700);
  await capture("suite-06-reprise-sombre");
  await e.click(parTexte('[data-essai="reprise"] button', "Reprendre cette revue"));
  await exiger("montage de la version suivante", etape("tableau"));
  await sleep(900);
  await capture("suite-07-montage-suivante-sombre");
  await suivant("version");
  await sleep(600);
  await capture("suite-08-montage-suivante-version-sombre");
  await suivant("colonnes");
  await suivant("pivot");
  await e.click(essai("etape-suivante"));
  await exiger("revue suivante", `document.querySelector('.rv-vue .te-l')`, 20000);
  await sleep(1200);
  await eloigner();
  await capture("suite-09-revue-suivante-sombre");
  await e.click(essai("versions"));
  await sleep(600);
  await capture("suite-10-revue-suivante-versions-sombre");
  await toucher("Escape");
  await amener("atl-3.1.1", "CAT");
  await cliquer(cellule("atl-3.1.1", "CAT"));
  await sleep(1200);
  await capture("suite-11-revue-suivante-carte-sombre");
  releve("carte de ATL-3.1.1 · CAT dans la revue suivante", await e.evaluate(`${essai("mini-carte")}?.innerText.replace(/\\s+/g, " ").slice(0, 400) ?? "pas de carte"`));
  await toucher("Escape");
  await arreter();
}

/** Contraste des textes de l'interface (hors cellules venues d'Excel) : rapport WCAG de chaque texte visible face à son fond composé ; rend ceux sous le seuil AA. */
const contrastes = () => e.evaluate(`(() => { const rgba = (s) => { const m = s.match(/[\\d.]+/g)?.map(Number) ?? [0, 0, 0, 0]; return { r: m[0], g: m[1], b: m[2], a: m.length > 3 ? m[3] : 1 }; }; const sur = (h, b) => ({ r: h.r * h.a + b.r * (1 - h.a), g: h.g * h.a + b.g * (1 - h.a), b: h.b * h.a + b.b * (1 - h.a), a: 1 }); const fondDe = (el) => { const pile = []; for (let x = el; x; x = x.parentElement) pile.push(rgba(getComputedStyle(x).backgroundColor)); let f = rgba(getComputedStyle(document.body).backgroundColor); if (f.a < 1) f = { r: 255, g: 255, b: 255, a: 1 }; for (const c of pile.reverse()) if (c.a > 0) f = sur(c, f); return f; }; const lum = (c) => { const v = [c.r, c.g, c.b].map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; }; const faibles = []; for (const el of document.querySelectorAll("body *")) { if (el.closest(".te-c, .te-corps, svg, [aria-hidden='true'], .lecteur") || ![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue; const r = el.getBoundingClientRect(), s = getComputedStyle(el); if (!r.width || r.bottom < 0 || r.top > innerHeight || s.visibility === "hidden" || Number(s.opacity) === 0 || el.closest('[disabled], [aria-disabled="true"]')) continue; const c = rgba(s.color), f = fondDe(el), t = sur(c, f), l1 = lum(t), l2 = lum(f), rapport = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); const grand = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.66 && Number(s.fontWeight) >= 700); if (rapport < (grand ? 3 : 4.5)) faibles.push(Math.round(rapport * 10) / 10 + " « " + el.textContent.trim().slice(0, 28) + " » " + Math.round(parseFloat(s.fontSize)) + " px"); } return [...new Set(faibles)].slice(0, 14); })()`);

/** Seconde série de vérifications : focus des filtres rapides du rail, contrastes AA par écran et par habillage. */
async function verifs2() {
  await demarrer("profil-verifs2");
  await ouvrirDossier(suivi);
  await e.click(option('[data-essai="classeurs"]', NOMS["10"]));
  await exiger("classeur lu", essai("nouvelle-revue"));
  const deuxHabillages = async (nom) => {
    for (const h of ["sombre", "clair"]) {
      await e.evaluate(`document.documentElement.dataset.habillage = "${h}"`);
      await sleep(500);
      const f = await contrastes();
      releve(`contraste sous AA, ${nom}, ${h}`, f.length ? f.join(" ; ") : "aucun");
    }
    await e.evaluate(`document.documentElement.dataset.habillage = "sombre"`);
    await sleep(300);
  };
  await deuxHabillages("accueil");
  await monter(NOMS["10"], "T_CAT", NOMS["09"]);
  await eloigner();
  await deuxHabillages("revue au repos");
  // Filtres rapides du rail atteints au clavier : visibles ?
  await e.evaluate(`${essai("deplier-volet")}.focus(); true`);
  await toucher("Tab");
  await sleep(400);
  releve("Tab après « Ouvrir le volet »", await e.evaluate(`(() => { const a = document.activeElement; const s = getComputedStyle(a.closest(".vl-rapides") ?? a); return { element: a.getAttribute("aria-label") ?? a.textContent.trim(), opacite: s.opacity, visible: a.checkVisibility({ opacityProperty: true }) }; })()`));
  await capture("verifs2-01-rail-focus-clavier-sombre", { x: 0, y: 40, width: 400, height: 260 });
  await e.click(essai("deplier-volet"));
  await sleep(900);
  await deuxHabillages("volet ouvert");
  await toucher("Escape");
  await eloigner();
  await survoler("atl-3.1.1", "CAT");
  await cliquer(cellule("atl-3.1.1", "CAT"));
  await sleep(1000);
  await deuxHabillages("mini-carte épinglée");
  await toucher("Escape");
  await eloigner();
  await versVue("Synthèse", `document.querySelector('[data-essai="page"]')`);
  await e.click(essai("compositions"));
  await sleep(500);
  await e.click(`document.querySelector('[role^="menuitem"]')`);
  await sleep(2200);
  await e.mouse("mouseMoved", 720, 22);
  await deuxHabillages("synthèse composée");
  await arreter();
}

/** Transitions d'étape et de vue filmées de près : état du milieu agrandi (double exposition, écran vide). */
async function verifs3() {
  await demarrer("profil-verifs3");
  await ouvrirDossier(suivi);
  await e.click(option('[data-essai="classeurs"]', NOMS["10"]));
  await exiger("classeur lu", essai("nouvelle-revue"));
  await e.click(essai("nouvelle-revue"));
  await exiger("montage", etape("tableau"));
  await transition();
  await e.click(option('[data-essai="tableaux-principal"]', "T_CAT"));
  await sleep(800);
  await film.filmer("verifs3-01-etape-milieu", () => e.click(essai("etape-suivante")), { instants: [50, 100, 150], duree: 700, zone: { x: 80, y: 130, l: 1100, h: 420 }, colonnes: 2 });
  await e.click(option('[data-essai="classeurs-compares"]', NOMS["09"]));
  await exiger("T_CAT repris", essai("tableau-repris"));
  await suivant("colonnes");
  await choisirDansListe(`document.querySelector('[data-essai="correspondance"] [data-colonne="Pilote du lot"] .liste-declencheur')`, "Responsable");
  await suivant("pivot");
  await e.click(essai("etape-suivante"));
  await exiger("revue", `document.querySelector('.rv-vue .te-l')`, 30000);
  await sleep(900);
  await eloigner();
  await film.filmer("verifs3-02-vers-synthese-milieu", () => e.click(`[...document.querySelectorAll('.rv-barre [role="radio"]')].find((x) => x.textContent.trim() === "Synthèse")`), { instants: [70, 120, 170], duree: 700, colonnes: 2 });
  await arreter();
}

/* ───────── Lancement ───────── */

const PASSES = { premier, repos, demande, etats: etatsPasse, tailles, mouvement, clavier, reactivite, geste, verifs, suite, verifs2, verifs3 };
const voulues = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(PASSES);
await mkdir(captures, { recursive: true });
await mkdir(telechargements, { recursive: true });
// Jeu d'essai copié dans l'atelier : suivi (08, 09, 10), volume, dossier des états (10, 09, jumeau, classeur illisible), « Exemple » voisin de la page.
for (const d of [suivi, volume, etats, `${atelier}\\dist\\Exemple`]) { await rm(d, { recursive: true, force: true }); await mkdir(d, { recursive: true }); }
for (const [mois, nom] of Object.entries(NOMS)) {
  for (const d of [suivi, `${atelier}\\dist\\Exemple`]) { await copyFile(`${projet}\\essais\\jeu-essai\\${nom}`, `${d}\\${nom}`); await utimes(`${d}\\${nom}`, new Date(DATES[mois]), new Date(DATES[mois])); }
}
for (const nom of ["Volume A.xlsx", "Volume B.xlsx"]) await copyFile(`${projet}\\essais\\jeu-essai\\Volume\\${nom}`, `${volume}\\${nom}`);
for (const mois of ["09", "10"]) { await copyFile(`${projet}\\essais\\jeu-essai\\${NOMS[mois]}`, `${etats}\\${NOMS[mois]}`); await utimes(`${etats}\\${NOMS[mois]}`, new Date(DATES[mois]), new Date(DATES[mois])); }
await copyFile(`${projet}\\essais\\jeu-essai\\${NOMS["10"]}`, `${etats}\\${JUMEAU}`);
await utimes(`${etats}\\${JUMEAU}`, new Date("2026-08-01T12:00:00"), new Date("2026-08-01T12:00:00"));
await writeFile(`${etats}\\${ILLISIBLE}`, Buffer.from("Ce fichier n'est pas un classeur : contenu d'essai pour l'état « classeur illisible ».", "utf8"));
for (const nom of voulues) {
  passe = nom;
  for (const f of await readdir(telechargements)) await rm(`${telechargements}\\${f}`, { force: true });
  const debut = Date.now();
  try {
    await PASSES[nom]();
  } catch (erreur) {
    releve("PASSE INTERROMPUE", erreur.message);
    try { await capture(`${nom}-interrompue`); } catch (x) { releve("capture de l'arrêt impossible", x.message); }
    try { await arreter(); } catch (x) { releve("Edge déjà arrêté", x.message); }
  }
  releve("durée de la passe", `${Math.round((Date.now() - debut) / 1000)} s`);
  await writeFile(`${captures}\\releves-${nom}.txt`, releves.filter((r) => r.startsWith(`[${nom}]`)).join("\n"), "utf8");
  await writeFile(`${captures}\\textes-${nom}.json`, JSON.stringify(Object.fromEntries(Object.entries(textes).filter(([k]) => k.startsWith(nom === "etats" ? "etats" : nom === "mouvement" ? "mvt" : nom))), null, 1), "utf8");
}
