import { execFileSync } from "node:child_process";
import { copyFile, mkdir, readdir, readFile, rm, utimes, writeFile } from "node:fs/promises";
import { deflateSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import { launch, sleep } from "./cdp.mjs";

const projet = fileURLToPath(new URL("..", import.meta.url)).replace(/\\$/, "");
const atelier = `${process.env.LOCALAPPDATA}\\Temp\\cmpxl-l9b`;
const page = `file:///${`${atelier}\\dist\\index.html`.replace(/\\/g, "/").replace(/ /g, "%20")}`;
const dossier = `${atelier}\\essai\\Suivi ATLAS`;
const captures = `${atelier}\\captures`;
const telechargements = `${atelier}\\telechargements`;
const PORT = 9350;
const NOMS = { "08": "Suivi coûts projet ATLAS - 2026-08.xlsx", "09": "Suivi coûts projet ATLAS - 2026-09.xlsx", "10": "Suivi coûts projet ATLAS - 2026-10.xlsx" };
const DATES = { "08": "2026-09-04T17:30:00", "09": "2026-10-05T17:30:00", "10": "2026-11-04T17:30:00" };
const attendu = JSON.parse(await readFile(`${projet}\\essais\\jeu-essai\\attendu.json`, "utf8"));
const CODES = { Enter: [13, "Enter", "\r"], Tab: [9, "Tab"], Escape: [27, "Escape"], Delete: [46, "Delete"], ArrowDown: [40, "ArrowDown"], ArrowUp: [38, "ArrowUp"], ArrowLeft: [37, "ArrowLeft"], ArrowRight: [39, "ArrowRight"], z: [90, "KeyZ"], y: [89, "KeyY"], s: [83, "KeyS"], d: [68, "KeyD"], c: [67, "KeyC"], v: [86, "KeyV"], a: [65, "KeyA"] };
const CTRL = 2, MAJ = 8;
const constats = [];

/** PNG de `largeur` × `hauteur` : dégradé simple, ou bruit (incompressible) pour éprouver le refus. */
function png(largeur, hauteur, bruit) {
  const crc = (octets) => { let c = ~0; for (const o of octets) { c ^= o; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xEDB88320 & -(c & 1)); } return ~c >>> 0; };
  const bloc = (type, donnees) => { const t = Buffer.from(type); const l = Buffer.alloc(4); l.writeUInt32BE(donnees.length); const c = Buffer.alloc(4); c.writeUInt32BE(crc(Buffer.concat([t, donnees]))); return Buffer.concat([l, t, donnees, c]); };
  const brut = Buffer.alloc((largeur * 3 + 1) * hauteur);
  for (let y = 0; y < hauteur; y++) for (let x = 0; x < largeur; x++) {
    const i = y * (largeur * 3 + 1) + 1 + x * 3;
    if (bruit) { brut[i] = Math.random() * 256; brut[i + 1] = Math.random() * 256; brut[i + 2] = Math.random() * 256; } else { brut[i] = 75 + (x * 120) / largeur; brut[i + 1] = 40 + (y * 150) / hauteur; brut[i + 2] = 130; }
  }
  const tete = Buffer.alloc(13); tete.writeUInt32BE(largeur, 0); tete.writeUInt32BE(hauteur, 4); tete[8] = 8; tete[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), bloc("IHDR", tete), bloc("IDAT", deflateSync(brut)), bloc("IEND", Buffer.alloc(0))]);
}

// Jeu d'essai copié deux fois : dossier saisi par son chemin, et « Exemple » voisin de la page (sondé par l'accueil).
await rm(`${atelier}\\essai`, { recursive: true, force: true });
for (const cible of [dossier, `${atelier}\\dist\\Exemple`]) {
  await mkdir(cible, { recursive: true });
  for (const [mois, nom] of Object.entries(NOMS)) {
    await copyFile(`${projet}\\essais\\jeu-essai\\${nom}`, `${cible}\\${nom}`);
    await utimes(`${cible}\\${nom}`, new Date(DATES[mois]), new Date(DATES[mois]));
  }
}
for (const d of [captures, telechargements, `${atelier}\\profil`]) await rm(d, { recursive: true, force: true });
await mkdir(captures, { recursive: true });
await mkdir(telechargements, { recursive: true });
await writeFile(`${atelier}\\essai\\Logo ATLAS.png`, png(640, 360, false));
await writeFile(`${atelier}\\essai\\Photo lourde.png`, png(2000, 1400, true));

const e = await launch({ port: PORT, profile: `${atelier}\\profil`, width: 1600, height: 1000, args: ["--allow-file-access-from-files"] });
const { send, evaluate, until, mouse, click, center, screenshot } = e;

const constater = (libelle, vrai, detail = "") => {
  constats.push(`${vrai ? "OK  " : "ÉCHEC"} ${libelle}${detail !== "" ? ` : ${detail}` : ""}`);
  console.log(constats.at(-1));
};
const capture = (nom) => screenshot(`${captures}\\${nom}.png`);
const exiger = async (libelle, expression, delai = 8000) => {
  const valeur = await until(expression, delai);
  if (!valeur) {
    await capture(`echec-${constats.length}`);
    constater(libelle, false, `jamais vrai : ${expression}`);
    throw new Error(`Arrêt : ${libelle}`);
  }
  return valeur;
};
const deux = async (nom) => {
  await sleep(800);
  await capture(`sombre-${nom}`);
  await evaluate(`document.documentElement.dataset.habillage = "clair"`);
  await sleep(500);
  await capture(`clair-${nom}`);
  await evaluate(`document.documentElement.dataset.habillage = "sombre"`);
  await sleep(200);
};
const essai = (nom) => `document.querySelector('[data-essai="${nom}"]')`;
const texte = (s) => JSON.stringify(s);
const option = (conteneur, cle) => `[...document.querySelectorAll('${conteneur} .ec-option')].find((o) => o.dataset.cle === ${texte(cle)})`;
const parTexte = (selecteur, contenu) => `[...document.querySelectorAll('${selecteur}')].find((x) => x.textContent.includes(${texte(contenu)}))`;
const toucher = async (nom, modifiers = 0) => {
  const [code, codeNom, caractere] = CODES[nom];
  const avecTexte = caractere && !(modifiers & CTRL);
  await send("Input.dispatchKeyEvent", { type: avecTexte ? "keyDown" : "rawKeyDown", key: nom, code: codeNom, windowsVirtualKeyCode: code, modifiers, ...(avecTexte ? { text: caractere } : {}) });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: nom, code: codeNom, windowsVirtualKeyCode: code, modifiers });
};
const transition = () => sleep(450);
const cliquer = async (cible, effet, libelle) => {
  for (let i = 0; i < 4; i++) {
    await click(cible);
    if (await until(effet, 2500)) return;
  }
  await exiger(libelle, effet, 100);
};
const suivant = async (id) => { await click(essai("etape-suivante")); await exiger(`étape « ${id} » affichée`, `!!${essai(`etape-${id}`)}`); await transition(); };
const choisirDansListe = async (declencheur, libelle) => {
  await click(declencheur);
  await exiger(`liste ouverte pour « ${libelle} »`, `!!(${parTexte(".liste-options .option", libelle)})`);
  await click(`[...document.querySelectorAll(".liste-options .option")].find((x) => x.textContent.trim() === ${texte(libelle)}) ?? ${parTexte(".liste-options .option", libelle)}`);
  await until(`!document.querySelector(".liste-options")`, 2000);
};

/* ───────── Outils du canevas ───────── */

/** Rectangles des widgets (data-rect : x, y, largeur, hauteur en px de la page), dans l'ordre d'empilement. */
const rects = () => evaluate(`[...document.querySelectorAll(".sy-cadre")].map((c) => { const [x, y, l, h] = c.dataset.rect.split(",").map(Number); return { id: c.dataset.widget, sorte: c.dataset.sorte, x, y, l, h, choisi: c.dataset.selectionne === "true" }; })`);
const rectDe = async (id) => (await rects()).find((r) => r.id === id);
/** Point de l'écran d'un point de la page (px de la page). */
const ecran = async (x, y) => evaluate(`(() => { const r = document.querySelector('[data-essai="page"]').getBoundingClientRect(), z = r.width / 1280; return { x: r.left + ${x} * z, y: r.top + ${y} * z, z }; })()`);
/** Glisser de vrais événements de souris, en `pas` étapes ; `pendant(i)` est appelé à chaque étape. */
const glisser = async (de, a, { pas = 14, modifiers = 0, pendant = null, lent = 16 } = {}) => {
  await mouse("mouseMoved", de.x, de.y);
  await mouse("mousePressed", de.x, de.y, { buttons: 1, modifiers });
  for (let i = 1; i <= pas; i++) {
    const t = i / pas;
    await mouse("mouseMoved", de.x + (a.x - de.x) * t, de.y + (a.y - de.y) * t, { buttons: 1, modifiers });
    await sleep(lent);
    if (pendant) await pendant(i);
  }
  await mouse("mouseReleased", a.x, a.y, { modifiers });
};
/** Ouvre la carte « Ajouter » (barre de la revue) et attend que sa naissance soit finie. */
const ouvrirAjout = async () => {
  if (!(await evaluate(`!!document.querySelector('[data-essai="carte-ajout"]')`))) await click(`document.querySelector('[data-essai="ajouter-widget"]')`);
  await exiger("carte « Ajouter » ouverte", `!!document.querySelector('[data-essai="carte-ajout"] .sy-tuile')`);
  await sleep(400);
};
/** Pose un widget depuis la carte « Ajouter » : glisse sa tuile jusqu'au point (px de la page) où viendra son coin haut gauche ; rend le nouveau widget. */
const poser = async (sorte, x, y, pendant = null) => {
  const avant = (await rects()).map((r) => r.id);
  await ouvrirAjout();
  const tuile = await center(`document.querySelector('.sy-carte-ajout .sy-tuile[data-sorte="${sorte}"]')`);
  const prise = await evaluate(`(() => { const t = document.querySelector('.sy-carte-ajout .sy-tuile[data-sorte="${sorte}"]').getBoundingClientRect(); return { fx: (${tuile.x} - t.left) / t.width, fy: (${tuile.y} - t.top) / t.height }; })()`);
  const tailles = { indicateur: [256, 160], barres: [480, 296], pont: [520, 296], tendance: [416, 256], principaux: [416, 312], jauge: [272, 224], tableau: [560, 296], texte: [416, 56], forme: [192, 120], image: [320, 200] };
  const [l, h] = tailles[sorte];
  const cible = await ecran(x + l * prise.fx, y + h * prise.fy);
  await glisser(tuile, cible, { pas: 18, pendant });
  await exiger(`widget ${sorte} posé`, `document.querySelectorAll(".sy-cadre").length === ${avant.length + 1}`);
  return (await rects()).find((r) => !avant.includes(r.id));
};
/** Champ du panneau de réglages, par son libellé. */
const champ = (libelle) => `[...document.querySelectorAll('.sy-reglages-widget .champ, .sy-reglages-widget .sy-choix')].find((c) => c.querySelector('.champ-libelle')?.textContent === ${texte(libelle)})`;
const valeurDe = (libelle) => evaluate(`(() => { const c = ${champ(libelle)}; return c?.querySelector(".liste-valeur")?.textContent ?? c?.querySelector("input")?.value ?? ""; })()`);
const regler = async (libelle, valeur) => {
  for (let essai = 0; essai < 3 && (await valeurDe(libelle)) !== valeur; essai++) await reglerUneFois(libelle, valeur);
  await exiger(`« ${libelle} » vaut « ${valeur} »`, `(() => { const c = ${champ(libelle)}; return (c?.querySelector(".liste-valeur")?.textContent ?? c?.querySelector("input")?.value) === ${texte(valeur)}; })()`, 1000);
};
const reglerUneFois = async (libelle, valeur) => {
  const ouverte = `!!(${parTexte(".liste-options .option", valeur)})`;
  for (let i = 0; i < 3 && !(await evaluate(ouverte)); i++) {
    await click(`(${champ(libelle)}).querySelector('.liste-chevron, .liste-declencheur')`);
    await until(ouverte, 1500);
  }
  await exiger(`liste « ${libelle} » ouverte`, ouverte, 500);
  await click(`[...document.querySelectorAll(".liste-options .option")].find((x) => x.textContent.trim() === ${texte(valeur)}) ?? ${parTexte(".liste-options .option", valeur)}`);
  await until(`!document.querySelector(".liste-options")`, 2000);
};
/** Point de l'écran où le widget est visible et saisissable (ni couvert par un voisin, ni sur un bouton du widget). */
const pointLibre = (id) => evaluate(`(() => { const c = document.querySelector('.sy-cadre[data-widget="${id}"]').getBoundingClientRect(); for (let fy = 0.03; fy < 1; fy += 0.07) for (let fx = 0.03; fx < 1; fx += 0.07) { const x = c.left + c.width * fx, y = c.top + c.height * fy, e = document.elementFromPoint(x, y); if (e?.closest(".sy-cadre")?.dataset.widget === "${id}" && !e.closest(".sy-sans-glisse, .sy-poignee, [class*='react-resizable']")) return { x, y }; } const e = document.elementFromPoint(c.left + c.width / 2, c.top + c.height / 2); return { raison: (e?.getAttribute("class") ?? e?.tagName) + " dans " + (e?.closest("[class]")?.parentElement?.getAttribute("class") ?? "") + " ; rect " + JSON.stringify(c) }; })()`);
const choisirWidget = async (id) => {
  // La carte de réglages d'un autre widget peut couvrir celui-ci : Échap la referme d'abord.
  if (await evaluate(`!!document.querySelector('[data-essai="carte-reglages"]')`)) {
    await toucher("Escape");
    await exiger("carte de réglages refermée", `!document.querySelector('[data-essai="carte-reglages"]')`, 3000);
    await sleep(200);
  }
  const p = await pointLibre(id);
  if (p.raison) throw new Error(`widget ${id} entièrement couvert : ${p.raison}`);
  await mouse("mouseMoved", p.x, p.y);
  await mouse("mousePressed", p.x, p.y, { buttons: 1 });
  await mouse("mouseReleased", p.x, p.y);
  await exiger("widget sélectionné", `document.querySelector('.sy-cadre[data-widget="${id}"]')?.dataset.selectionne === "true"`);
};
/** Sélectionne le widget et ouvre sa carte de réglages par Entrée. */
const ouvrirReglages = async (id) => {
  await choisirWidget(id);
  await toucher("Enter");
  await exiger("carte de réglages du widget ouverte", `!!document.querySelector('[data-essai="carte-reglages"] [data-essai="reglages-widget"][data-widget="${id}"]')`);
  await sleep(350);
};
/** Trois captures pendant un geste : début, milieu, fin (900 ms), comptées depuis le relâchement. */
const troisApres = async (nom, geste, milieu = 140) => {
  await geste();
  const t0 = Date.now(), temps = [];
  for (const [suffixe, attente] of [["1-debut", 0], ["2-milieu", milieu], ["3-fin", 900]]) {
    await sleep(Math.max(0, attente - (Date.now() - t0)));
    temps.push(Date.now() - t0);
    const { data } = await send("Page.captureScreenshot", { format: "png", optimizeForSpeed: true });
    await writeFile(`${captures}\\${nom}-${suffixe}.png`, Buffer.from(data, "base64"));
  }
  console.log(`     ${nom} : captures à ${temps.join(", ")} ms du relâchement`);
};

/** Bascule la revue sur la vue Synthèse ; le clic est rejoué s'il tombe pendant une transition. */
const versSynthese = async () => {
  for (let i = 0; i < 4; i++) {
    await click(`[...document.querySelectorAll('.rv-barre [role="radio"], [role="radio"]')].find((x) => x.textContent.trim() === "Synthèse")`);
    if (await until(`!!document.querySelector('[data-essai="page"]')`, 2500)) return;
  }
};
/** Gros plan d'un élément, à l'échelle 2 : pour relire un widget à l'œil. */
const gros = async (nom, cible) => {
  const r = await evaluate(`(() => { const b = (${cible}).getBoundingClientRect(); return { x: b.left, y: b.top, width: b.width, height: b.height }; })()`);
  const { data } = await send("Page.captureScreenshot", { format: "png", clip: { ...r, scale: 2 } });
  await writeFile(`${captures}\\${nom}.png`, Buffer.from(data, "base64"));
};
const zoomSur = (nom, id) => gros(`gros-${nom}`, `document.querySelector('.sy-cadre[data-widget="${id}"]')`);

await e.goto(page);
await evaluate(`localStorage.setItem("comparateur-excel.aide.visite", "true"); localStorage.setItem("comparateur-excel.aide.astuces", JSON.stringify("clicDroit,versions,glisser"))`);
await e.goto(page);
// Seconde connexion DevTools : l'avertissement de fermeture (brouillon non enregistré) bloque la page pilotée ; il s'accepte d'ici.
const cibles = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
const veille = new WebSocket(cibles.find((c) => c.type === "page" && c.url.startsWith(page)).webSocketDebuggerUrl);
await new Promise((resolve, reject) => { veille.onopen = resolve; veille.onerror = reject; });
veille.onmessage = (message) => {
  const msg = JSON.parse(message.data);
  if (msg.method === "Page.javascriptDialogOpening" && msg.params.type === "beforeunload") veille.send(JSON.stringify({ id: 100000 + Date.now() % 1000, method: "Page.handleJavaScriptDialog", params: { accept: true } }));
};
veille.send(JSON.stringify({ id: 1, method: "Page.enable" }));
/** Recharge la page ; l'avertissement de fermeture est accepté par la seconde connexion. */
const recharger = async () => {
  void send("Page.reload", { ignoreCache: true });
  await sleep(2500);
};
try {
  await exiger("accueil", `!!${essai("ouverture")} && !!document.querySelector(".ac-chemin input")`);
  await click(`document.querySelector(".ac-chemin input")`);
  await e.fill(dossier);
  await click(essai("ouvrir-chemin"));
  await exiger("dossier ouvert", `document.querySelectorAll('[data-essai="classeurs"] .ec-option').length === 3`);
  await click(option('[data-essai="classeurs"]', NOMS["10"]));
  await exiger("classeur 10 lu", `!!${essai("nouvelle-revue")}`);
  await cliquer(essai("nouvelle-revue"), `!!${essai("etape-tableau")}`, "montage");
  await exiger("montage", `document.querySelectorAll('[data-essai="tableaux-principal"] .ec-option').length === 4`);
  await transition();
  await click(option('[data-essai="tableaux-principal"]', "T_CAT"));
  await suivant("version");
  await click(option('[data-essai="classeurs-compares"]', NOMS["09"]));
  await exiger("T_CAT repris dans 09", `${essai("tableau-repris")}?.textContent.includes("T_CAT")`);
  await suivant("colonnes");
  await choisirDansListe(`document.querySelector('[data-essai="correspondance"] [data-colonne="Pilote du lot"] .liste-declencheur')`, "Responsable");
  await suivant("pivot");
  await exiger("pivot Code WBS", `document.querySelector('[data-essai="candidats-pivot"] .ec-option.choisie')?.dataset.cle === "Code WBS"`);
  await click(essai("etape-suivante"));
  await exiger("revue ouverte", `!!document.querySelector(".rv-barre")`);
  await transition();
  await cliquer(`document.querySelector('button[aria-label="Ajouter un tableau"]')`, `!!${essai("etape-tableau")}`, "montage d'un tableau");
  await transition();
  await click(option('[data-essai="tableaux-principal"]', "T_Risques"));
  await suivant("version");
  await click(option('[data-essai="tableaux-compares"]', "TableauRisques"));
  await suivant("colonnes");
  await suivant("pivot");
  await exiger("pivot ID risque", `document.querySelector('[data-essai="candidats-pivot"] .ec-option.choisie')?.dataset.cle === "ID risque"`);
  await click(essai("etape-suivante"));
  await exiger("onglet T_Risques", `${parTexte('[role="tab"]', "T_Risques")}?.getAttribute("aria-selected") === "true"`);
  await transition();
  // Barre allégée : l'ajout d'une version est dans le menu du sélecteur de versions.
  await click(essai("versions"));
  await exiger("menu des versions", `!!${parTexte(".menu .menu-element", "Ajouter une version comparée")}`);
  await cliquer(parTexte(".menu .menu-element", "Ajouter une version comparée"), `!!${essai("etape-version")}`, "montage d'une version");
  await transition();
  await click(option('[data-essai="classeurs-compares"]', NOMS["08"]));
  await exiger("tableaux de 08 lus", `!!${essai("tableau-repris")} || !!${essai("tableaux-compares")}`);
  await click(parTexte('[role="radio"]', "T_Risques · Août 2026"));
  await exiger("T_Risques en 08", `!!${essai("tableaux-compares")}`);
  await click(option('[data-essai="tableaux-compares"]', "TableauRisques"));
  await suivant("colonnes");
  await choisirDansListe(`document.querySelector('[data-essai="correspondance"] [data-colonne="Pilote du lot"] .liste-declencheur')`, "Responsable");
  await click(essai("etape-suivante"));
  await exiger("version 08 ajoutée", `${essai("versions")}?.dataset.versions.includes("Août 2026")`);
  await transition();
  await click(parTexte('[role="tab"]', "T_CAT"));
  await click(essai("versions"));
  await exiger("menu des versions", `!!${parTexte(".menu .menu-element", "Face à Septembre 2026")}`);
  await click(parTexte(".menu .menu-element", "Face à Septembre 2026"));
  constater("revue montée : 10 contre 09 et 08, T_CAT et T_Risques", (await evaluate(`document.querySelectorAll('[role="tab"]').length`)) >= 2);

  /* ───────── Page vide ───────── */
  await versSynthese();
  await exiger("synthèse affichée", `!!${essai("synthese")} && !!${essai("page")}`);
  await exiger("page vide : état vide et trois compositions", `!!${essai("page-vide")} && document.querySelectorAll(".sy-composition").length === 3`);
  constater("page vide : invitation à glisser et trois compositions prêtes", true, await evaluate(`[...document.querySelectorAll(".sy-composition strong")].map((s) => s.textContent).join(", ")`));
  await deux("page-vide");

  /* ───────── Glisser-déposer : un widget de chaque sorte, posé depuis la palette ───────── */
  const zoom = (await ecran(0, 0)).z;
  const indicateur = await (async () => {
    let w = null;
    await ouvrirAjout();
    await deux("carte-ajout");
    let effacee = "";
    await troisApres("depot", async () => { w = await poser("indicateur", 40, 40, async (i) => { if (i === 6) effacee = await evaluate(`(() => { const c = document.querySelector('[data-essai="carte-ajout"]'); return c ? getComputedStyle(c).opacity + " / " + getComputedStyle(c.parentElement).pointerEvents : "absente"; })()`); if (i === 17) await capture("depot-0-survol"); }); }, 120);
    constater("carte « Ajouter » : elle s'efface dès que le glisser commence, puis se ferme", (effacee === "absente" || Number(effacee.split(" / ")[0]) < 1) && !(await evaluate(`!!document.querySelector('[data-essai="carte-ajout"]')`)), effacee);
    return w;
  })();
  constater("dépôt : l'indicateur naît à l'endroit lâché, aimanté à la grille", indicateur.x === 40 && indicateur.y === 40, JSON.stringify(indicateur));
  const focusDepot = await until(`document.activeElement?.closest(".sy-cadre")?.dataset.widget === "${indicateur.id}" ? "oui" : ""`, 2000);
  await toucher("Enter");
  const reglagesDepot = await until(`!!document.querySelector('[data-essai="carte-reglages"] [data-essai="reglages-widget"][data-widget="${indicateur.id}"]')`, 2000);
  constater("après un dépôt : le focus est sur le widget posé, Entrée ouvre ses réglages (pas la carte « Ajouter »)", !!focusDepot && !!reglagesDepot && !(await evaluate(`!!document.querySelector('[data-essai="carte-ajout"]')`)));
  await toucher("Escape");
  await exiger("réglages refermés", `!document.querySelector('[data-essai="carte-reglages"]')`, 3000);
  const places = { barres: [320, 40], pont: [40, 232], tendance: [832, 40], principaux: [832, 328], jauge: [592, 360], tableau: [40, 560], texte: [320, 640], forme: [592, 600], image: [960, 480] };
  const poses = { indicateur };
  for (const [sorte, [x, y]] of Object.entries(places)) poses[sorte] = await poser(sorte, x + 3, y - 2);
  const sortes = (await rects()).map((r) => r.sorte).sort().join(",");
  constater("une sorte de chaque widget posée depuis la palette (10)", sortes === "barres,forme,image,indicateur,jauge,pont,principaux,tableau,tendance,texte", sortes);
  // Un dépôt tombe sur la grille, ou sur un repère (bord, centre) d'un voisin.
  const tous = await rects();
  const reperesDe = (q, axe) => (axe === "x" ? [q.x, q.x + q.l / 2, q.x + q.l] : [q.y, q.y + q.h / 2, q.y + q.h]);
  const surRepere = (r, axe) => reperesDe(r, axe)[0] % 8 === 0 || tous.some((q) => q.id !== r.id && reperesDe(q, axe).some((p) => reperesDe(r, axe).includes(p)));
  const aimantes = Object.values(poses).every((r) => surRepere(r, "x") && surRepere(r, "y"));
  constater("dépôts lâchés à 3 px de la grille : posés sur la grille de 8 px ou sur le repère d'un voisin", aimantes, Object.entries(poses).map(([s, r]) => `${s} ${r.x},${r.y}`).join(" ; "));
  console.log("     zoom de la page : " + zoom.toFixed(3));
  await capture("sombre-page-dix-widgets");

  /* ───────── Déplacement aimanté : barres amenées à 3 px de repères voisins ───────── */
  const barres = poses.barres;
  let pendantGlisse = { guides: 0, souleve: false };
  // Lâché à 3 px d'écran des repères voisins (le seuil d'aimantation est de 6 px d'écran, quel que soit le zoom).
  const zd = (await ecran(0, 0)).z, ecartX = poses.tendance.x - (barres.x + barres.l) - 3 / zd, ecartY = poses.indicateur.y - barres.y + 3 / zd;
  const depart = await ecran(barres.x + 8, barres.y + 8), arrivee = await ecran(barres.x + 8 + ecartX, barres.y + 8 + ecartY);
  await glisser(depart, arrivee, { pas: 16, lent: 24, pendant: async (i) => {
    if (i === 10) {
      pendantGlisse = await evaluate(`({ guides: document.querySelectorAll(".sy-guide").length, souleve: !!document.querySelector(".sy-cadre.souleve"), transformation: getComputedStyle(document.querySelector(".sy-cadre.souleve .sy-carte") ?? document.body).transform })`);
      await capture("glisser-milieu");
    }
  } });
  await sleep(200);
  const deplacee = await rectDe(barres.id), tendance = poses.tendance;
  constater("déplacement : l'objet se soulève et des guides paraissent pendant le geste", pendantGlisse.guides > 0 && pendantGlisse.souleve, JSON.stringify(pendantGlisse));
  constater("déplacement aimanté : haut sur celui de l'indicateur, bord droit sur le bord gauche de la tendance", deplacee.y === poses.indicateur.y && deplacee.x + deplacee.l === tendance.x, `lâché vers ${(barres.x + ecartX).toFixed(1)},${(barres.y + ecartY).toFixed(1)} ; posé à ${deplacee.x},${deplacee.y}`);
  constater("guides retirés après le dépôt", (await evaluate(`document.querySelectorAll(".sy-guide").length`)) === 0);
  await evaluate("document.activeElement.blur()");
  await toucher("z", CTRL);
  await sleep(300);
  const annulee = await rectDe(barres.id);
  constater("un glisser = une seule entrée d'annulation : Ctrl+Z remet le widget à sa place de départ", annulee.x === barres.x && annulee.y === barres.y, `${annulee.x},${annulee.y}`);
  await toucher("y", CTRL);
  await sleep(300);
  constater("Ctrl+Y refait le déplacement", (await rectDe(barres.id)).x === deplacee.x);
  await toucher("z", CTRL);
  await sleep(300);

  /* ───────── Redimensionnement aimanté ───────── */
  await choisirWidget(poses.indicateur.id);
  const poignee = await center(`document.querySelector('.sy-cadre[data-widget="${poses.indicateur.id}"] .sy-poignee.bottomRight')`);
  const z = (await ecran(0, 0)).z;
  await glisser(poignee, { x: poignee.x + 21 * z, y: poignee.y + 37 * z }, { pas: 12, pendant: async (i) => { if (i === 8) await capture("etirer-milieu"); } });
  await sleep(250);
  const etire = await rectDe(poses.indicateur.id);
  const autres = (await rects()).filter((r) => r.id !== etire.id);
  const voisinsX = autres.flatMap((r) => [r.x, r.x + r.l / 2, r.x + r.l]), voisinsY = autres.flatMap((r) => [r.y, r.y + r.h / 2, r.y + r.h]);
  const bordD = etire.x + etire.l, bordB = etire.y + etire.h;
  constater("redimensionnement aimanté : bords droit et bas sur la grille ou sur un repère voisin", etire.l !== poses.indicateur.l && (bordD % 8 === 0 || voisinsX.includes(bordD)) && (bordB % 8 === 0 || voisinsY.includes(bordB)), `256 × 160 étiré de 21 × 37 : ${etire.l} × ${etire.h}`);

  /* ───────── Données : indicateur et pont du CAT, face à septembre ───────── */
  await ouvrirReglages(poses.indicateur.id);
  await regler("Version comparée", "Septembre 2026");
  await regler("Colonne", "CAT");
  await exiger("indicateur réglé sur le CAT", `document.querySelector('.sy-cadre[data-widget="${poses.indicateur.id}"] h3')?.textContent === "Total CAT"`);
  await sleep(900);
  const lus = await evaluate(`(() => { const d = document.querySelector('.sy-cadre[data-widget="${poses.indicateur.id}"] .sy-ind').dataset; return { principale: Number(d.principale), comparee: Number(d.comparee), delta: Number(d.delta) }; })()`);
  const lots = attendu.comparaisons[0].tableaux[0].cellules.filter((c) => c.colonne === "CAT" && /^ATL-\d+$/.test(c.cle[0]));
  const somme = (cote) => lots.reduce((s, c) => s + c[cote].v, 0);
  const voulu = { principale: somme("apres"), comparee: somme("avant") };
  const proche = (a, b) => Math.abs(a - b) < 1e-6;
  constater("indicateur du CAT : total et écart égaux aux sommes des six lots tirées d'attendu.json", lots.length === 6 && proche(lus.principale, voulu.principale) && proche(lus.comparee, voulu.comparee) && proche(lus.delta, voulu.principale - voulu.comparee), `lu ${lus.principale} / ${lus.comparee} / ${lus.delta} ; attendu ${voulu.principale} / ${voulu.comparee} / ${voulu.principale - voulu.comparee}`);
  await zoomSur("indicateur", poses.indicateur.id);
  await ouvrirReglages(poses.pont.id);
  await regler("Version comparée", "Septembre 2026");
  await regler("Colonne", "CAT");
  await sleep(1600);
  const pontLu = await evaluate(`(() => { const d = document.querySelector('.sy-cadre[data-widget="${poses.pont.id}"] .sy-graphique').dataset; return { depart: Number(d.depart), arrivee: Number(d.arrivee), pas: JSON.parse(d.pas) }; })()`);
  const sommePas = pontLu.pas.reduce((s, x) => s + x, 0);
  constater("pont : somme des pas = écart des totaux, totaux égaux à ceux de l'indicateur", proche(sommePas, pontLu.arrivee - pontLu.depart) && proche(pontLu.arrivee, voulu.principale) && proche(pontLu.depart, voulu.comparee), `${pontLu.pas.length} pas, somme ${sommePas.toFixed(3)} ; écart ${(pontLu.arrivee - pontLu.depart).toFixed(3)} ; ${pontLu.depart} → ${pontLu.arrivee} ; ${await evaluate(`document.querySelector('.sy-cadre[data-widget="${poses.pont.id}"] .sy-w-tete').textContent`)}`);
  constater("pont : échelle resserrée d'office, les pas sont petits devant les totaux", await evaluate(`document.querySelector('.sy-cadre[data-widget="${poses.pont.id}"] .sy-w-tete p').textContent.includes("resserrée")`));
  await zoomSur("pont", poses.pont.id);

  /* ───────── Jauge du widget = jauge du volet (même tableau, même version) ───────── */
  // Le volet n'est plus monté en vue Synthèse : la jauge de la barre (même règle `avancement`, tableau et version affichés) fait référence.
  const versionVolet = await evaluate(`document.querySelector('[data-essai="versions"] span')?.textContent ?? ""`);
  await ouvrirReglages(poses.jauge.id);
  await regler("Tableau", "T_CAT");
  await regler("Version comparée", versionVolet);
  await sleep(900);
  const jaugeWidget = await evaluate(`(() => { const d = document.querySelector('.sy-cadre[data-widget="${poses.jauge.id}"] .sy-jauge-corps').dataset; return [Number(d.justifies), Number(d.significatifs)]; })()`);
  const jaugeVolet = await evaluate(`(() => { const d = document.querySelector('[data-essai="jauge-revue"]').dataset; return [Number(d.justifies), Number(d.significatifs)]; })()`);
  constater("jauge du widget = jauge de la revue (barre ; même règle que le volet) : T_CAT face à la version affichée", jaugeWidget.join() === jaugeVolet.join() && jaugeVolet[1] > 0, `widget ${jaugeWidget.join(" / ")} ; barre ${jaugeVolet.join(" / ")} ; ${versionVolet}`);

  /* ───────── Source absente : colonne sans pendant dans la version ───────── */
  await ouvrirReglages(poses.indicateur.id);
  await regler("Colonne", "Marge");
  await exiger("source absente dite dans le widget, avec « Reconfigurer »", `!!document.querySelector('.sy-cadre[data-widget="${poses.indicateur.id}"] [data-essai="source-absente"] button')`);
  constater("source absente : le widget le dit et propose de le reconfigurer, la page reste entière", (await evaluate(`document.querySelectorAll(".sy-cadre").length`)) === 10, await evaluate(`document.querySelector('[data-essai="source-absente"] p').textContent`));
  await zoomSur("source-absente", poses.indicateur.id);
  await evaluate("document.activeElement.blur()");
  await toucher("z", CTRL);
  await exiger("Ctrl+Z rend le CAT à l'indicateur", `!document.querySelector('[data-essai="source-absente"]')`);

  /* ───────── Texte modifié sur place ───────── */
  const t = await rectDe(poses.texte.id), pt = await ecran(t.x + 20, t.y + 20);
  await mouse("mouseMoved", pt.x, pt.y);
  await mouse("mousePressed", pt.x, pt.y, { buttons: 1, clickCount: 1 });
  await mouse("mouseReleased", pt.x, pt.y, { clickCount: 1 });
  await mouse("mousePressed", pt.x, pt.y, { buttons: 1, clickCount: 2 });
  await mouse("mouseReleased", pt.x, pt.y, { clickCount: 2 });
  await exiger("zone de saisie du texte ouverte", `document.activeElement?.classList.contains("sy-texte-saisie")`);
  await send("Input.insertText", { text: "Synthèse d'octobre" });
  await toucher("Enter", CTRL);
  await exiger("texte modifié sur place", `document.querySelector('.sy-cadre[data-widget="${poses.texte.id}"] .sy-texte')?.textContent === "Synthèse d'octobre"`);
  constater("texte : double-clic, saisie, Ctrl+Entrée : modifié sur place", true);

  /* ───────── Image choisie, puis image trop lourde refusée avec le motif ───────── */
  await choisirWidget(poses.image.id);
  await e.files(`.sy-cadre[data-widget="${poses.image.id}"] [data-essai="choisir-image"]`, [`${atelier}\\essai\\Logo ATLAS.png`]);
  await exiger("image posée dans le widget", `!!document.querySelector('.sy-cadre[data-widget="${poses.image.id}"] img.sy-image')?.src.startsWith("data:image/webp")`, 10000);
  constater("image : réduite, réencodée et gardée dans la revue (adresse data:)", true, `${await evaluate(`Math.round(document.querySelector('.sy-cadre[data-widget="${poses.image.id}"] img').src.length * 3 / 4 / 1024)`)} Ko`);
  await evaluate("document.activeElement.blur()");
  await toucher("Escape");
  const lourde = await poser("image", 600, 24);
  await e.files(`.sy-cadre[data-widget="${lourde.id}"] [data-essai="choisir-image"]`, [`${atelier}\\essai\\Photo lourde.png`]);
  const refus = await exiger("image trop lourde refusée", `document.querySelector('.sy-cadre[data-widget="${lourde.id}"] .sy-image-erreur')?.textContent`, 15000);
  constater("image trop lourde : refus expliqué dans le widget", refus.includes("trop lourde") && refus.includes("400 Ko"), refus);
  await zoomSur("image-refusee", lourde.id);

  /* ───────── Sélection au rectangle, déplacement groupé, alignement par le menu ───────── */
  await evaluate(`document.querySelector('[data-essai="scene"]').focus()`);
  await toucher("Escape");
  const tous2 = await rects();
  const de = await ecran(1276, 716), a = await ecran(560, 560);
  await glisser(de, a, { pas: 10, pendant: async (i) => { if (i === 6) await capture("lasso-milieu"); } });
  await sleep(200);
  const zone = { x: 560, y: 560, l: 716, h: 156 };
  const touche = (r) => r.x < zone.x + zone.l && zone.x < r.x + r.l && r.y < zone.y + zone.h && zone.y < r.y + r.h;
  const attendus = tous2.filter(touche).map((r) => r.id).sort();
  const choisis = (await rects()).filter((r) => r.choisi).map((r) => r.id).sort();
  constater("rectangle de sélection : les widgets qu'il touche sont sélectionnés", choisis.length >= 2 && choisis.join() === attendus.join(), `${choisis.length} widgets`);
  const avantGroupe = await rects();
  await toucher("ArrowLeft", MAJ);
  await sleep(250);
  const apresGroupe = await rects();
  constater("Maj+← : la sélection entière se déplace de 8 px", choisis.every((id) => { const b = avantGroupe.find((r) => r.id === id), c = apresGroupe.find((r) => r.id === id); return c.x === Math.max(0, b.x - 8) && c.y === b.y; }));
  await toucher("ArrowUp");
  await sleep(250);
  const apresFleche = await rects();
  constater("↑ : la sélection monte de 1 px", choisis.every((id) => apresFleche.find((r) => r.id === id).y === Math.max(0, apresGroupe.find((r) => r.id === id).y - 1)));
  const cible = await rectDe(choisis[0]), pc = await ecran(cible.x + 6, cible.y + 6);
  await mouse("mouseMoved", pc.x, pc.y);
  await mouse("mousePressed", pc.x, pc.y, { button: "right", buttons: 2 });
  await mouse("mouseReleased", pc.x, pc.y, { button: "right" });
  await exiger("menu du clic droit", `!!${parTexte(".menu .menu-element", "Aligner et répartir")}`);
  await capture("sombre-menu-widget");
  const sous = await center(parTexte(".menu .menu-element", "Aligner et répartir"));
  await mouse("mouseMoved", sous.x, sous.y);
  await exiger("sous-menu d'alignement", `!!${parTexte(".menu .menu-element", "En haut")}`);
  await click(parTexte(".menu .menu-element", "En haut"));
  await sleep(300);
  const alignes = (await rects()).filter((r) => choisis.includes(r.id));
  constater("menu du clic droit : « En haut » aligne la sélection", new Set(alignes.map((r) => r.y)).size === 1, alignes.map((r) => r.y).join(", "));

  /* ───────── Suppression, « Annuler » et Ctrl+Z ───────── */
  const nombre = (await rects()).length;
  await evaluate(`document.querySelector('[data-essai="scene"]').focus()`);
  await toucher("Delete");
  await exiger("sélection supprimée", `document.querySelectorAll(".sy-cadre").length === ${nombre - choisis.length}`);
  constater("suppression sans confirmation, message avec « Annuler »", !!(await until(`${parTexte(".message", "supprimés")}?.querySelector(".message-action")?.textContent === "Annuler"`, 2000)));
  await toucher("z", CTRL);
  await exiger("Ctrl+Z rend les widgets supprimés", `document.querySelectorAll(".sy-cadre").length === ${nombre}`);
  constater("suppression puis Ctrl+Z : widgets rendus à leur place", (await rects()).filter((r) => choisis.includes(r.id)).every((r) => alignes.find((q) => q.id === r.id).y === r.y));

  /* ───────── Clavier seul : palette, Entrée, flèches, Ctrl+D, Suppr, Tab, Entrée ───────── */
  await toucher("Escape");
  await ouvrirAjout();
  await evaluate(`document.querySelector('.sy-carte-ajout .sy-tuile[data-sorte="forme"]').focus()`);
  const avantClavier = (await rects()).length;
  // Durée de pose : de la touche à la première image où le widget est dans la page (mesurée dans la page).
  await evaluate(`(() => { window.__pose = null; addEventListener("keydown", () => { const t0 = performance.now(); const boucle = () => { if (document.querySelectorAll(".sy-cadre").length > ${avantClavier}) window.__pose = performance.now() - t0; else requestAnimationFrame(boucle); }; requestAnimationFrame(boucle); }, { capture: true, once: true }); })()`);
  await toucher("Enter");
  await exiger("Entrée sur une tuile : widget ajouté au centre", `document.querySelectorAll(".sy-cadre").length === ${avantClavier + 1}`);
  const duree = await until(`window.__pose`, 3000);
  const ajoute = (await rects()).find((r) => r.choisi);
  const focusPose = await until(`document.activeElement?.closest(".sy-cadre")?.dataset.widget === "${ajoute.id}" ? "oui" : ""`, 2000);
  constater("pose d'un widget au clavier : il paraît en moins de 100 ms (données calculées ensuite) et prend le focus", duree !== null && duree < 100 && !!focusPose, `${Math.round(duree)} ms`);
  await evaluate(`document.querySelector('[data-essai="scene"]').focus()`);
  await toucher("ArrowRight", MAJ);
  await toucher("ArrowDown");
  await sleep(250);
  const bouge = await rectDe(ajoute.id);
  await toucher("d", CTRL);
  await exiger("Ctrl+D duplique", `document.querySelectorAll(".sy-cadre").length === ${avantClavier + 2}`);
  await toucher("Delete");
  await exiger("Suppr retire la copie", `document.querySelectorAll(".sy-cadre").length === ${avantClavier + 1}`);
  await toucher("Tab");
  const focus = await evaluate(`document.activeElement?.closest(".sy-cadre")?.dataset.widget ?? ""`);
  await toucher("Enter");
  const panneau = await until(`document.activeElement?.closest('[data-essai="reglages-widget"]') ? "oui" : ""`, 2000);
  constater("parcours au clavier : Entrée sur une tuile, Maj+→ et ↓, Ctrl+D, Suppr, Tab vers un widget, Entrée ouvre ses réglages", bouge.x === ajoute.x + 8 && bouge.y === ajoute.y + 1 && !!focus && panneau === "oui", `posé ${ajoute.x},${ajoute.y} → ${bouge.x},${bouge.y} ; focus ${focus}`);
  await evaluate("document.activeElement.blur()");

  /* ───────── Premier plan, puis principaux écarts : un clic vise la cellule dans le tableau ───────── */
  await evaluate(`document.querySelector('[data-essai="scene"]').focus()`);
  await toucher("Escape");
  await sleep(700);
  await choisirWidget(poses.principaux.id);
  await evaluate(`document.querySelector('[data-essai="scene"]').focus()`);
  await toucher("ArrowUp", CTRL | MAJ);
  await sleep(300);
  constater("Ctrl+Maj+↑ : premier plan", (await rects()).at(-1).id === poses.principaux.id);
  await click(`document.querySelector('.sy-cadre[data-widget="${poses.principaux.id}"] .sy-principal')`);
  await exiger("clic sur un principal écart : retour au tableau, cellule visée", `!${essai("synthese")} && !!${essai("grille")}`);
  constater("principaux écarts : un clic mène à la cellule dans le tableau", true);
  await transition();
  await versSynthese();
  await exiger("retour à la synthèse", `!!${essai("page")}`);
  await sleep(500);

  /* ───────── Pages : ajouter, composer, renommer, dupliquer, supprimer (Annuler), réordonner ───────── */
  await click(essai("ajouter-page"));
  await exiger("page 2 ajoutée, vide", `document.querySelectorAll(".sy-page-onglet").length === 2 && !!${essai("page-vide")}`);
  await troisApres("composition", () => click(`document.querySelector('.sy-composition[data-composition="ecarts"]')`), 120);
  await exiger("composition « Synthèse des écarts » posée", `document.querySelectorAll(".sy-cadre").length === 7`);
  constater("composition posée sans sélection, page au repos (ni cadres choisis, ni boutons d'alignement)", (await evaluate(`document.querySelectorAll('.sy-cadre[data-selectionne="true"]').length === 0 && !document.querySelector('[data-essai="outils-synthese"] .sy-outils-groupe')`)));
  await sleep(1200);
  await evaluate(`document.querySelector('[data-essai="scene"]').focus()`);
  await toucher("Escape");
  const repos = await evaluate(`(() => { const s = document.querySelector('[data-essai="scene"]').getBoundingClientRect(); return { x: s.right - 6, y: s.top + 6 }; })()`);
  await mouse("mouseMoved", repos.x, repos.y);
  const echelle = await evaluate(`document.querySelector('[data-essai="zoom"]')?.textContent ?? ""`);
  const pageEcran = await evaluate(`(() => { const r = document.querySelector('[data-essai="page"]').getBoundingClientRect(); return Math.round(r.width) + " × " + Math.round(r.height); })()`);
  constater("allègement : canevas plein écran, ni palette ni panneau de réglages permanents", !(await evaluate(`!!document.querySelector(".sy .tiroir, .sy-palette, [data-essai='carte-reglages']")`)), `page à ${echelle} (${pageEcran} px) à 1600 × 1000`);
  await deux("page-composee");
  await gros("page-composee-detail", `document.querySelector('[data-essai="page"]')`);
  // Valeur de référence de l'indicateur entière : le nombre tient dans la carte, sans points de suspension.
  const lisible = (id) => evaluate(`(() => { const w = document.querySelector('.sy-cadre[data-widget="${id}"] .sy-w').getBoundingClientRect(), n = document.querySelector('.sy-cadre[data-widget="${id}"] .sy-ind-face .sy-nombre'), v = document.querySelector('.sy-cadre[data-widget="${id}"] .sy-ind-valeur').getBoundingClientRect(), r = n.getBoundingClientRect(); return { texte: n.closest("p").textContent, dedans: r.left >= w.left && r.right <= w.right - 1 && r.bottom <= w.bottom - 1 && v.right <= w.right - 1, suspension: n.closest("p").textContent.includes("…") }; })()`);
  const indCompose = (await rects()).find((r) => r.sorte === "indicateur");
  const lu5 = await lisible(indCompose.id);
  constater("indicateur : valeur de référence entière (« face à … : nombre »)", lu5.dedans && !lu5.suspension && /\d/.test(lu5.texte.split(":").pop()), lu5.texte);
  // Graduations du pont dans l'unité de la colonne ; titre déduit qui dit le regroupement.
  const pontId = (await rects()).find((r) => r.sorte === "pont").id;
  const pont37 = await evaluate(`(() => { const c = document.querySelector('.sy-cadre[data-widget="${pontId}"]'); return { titre: c.querySelector("h3").textContent, axe: [...c.querySelectorAll(".g-svg > g > text, .g-svg g text")].map((t) => t.textContent).filter((t) => /^-?[\\d\\s\\u00a0,]+\\s?(k€|M€|€)$/.test(t)) }; })()`);
  constater("pont : graduations dans l'unité (k€), titre « Engagé : de Septembre à Octobre, par pilote du lot »", pont37.axe.length >= 2 && pont37.titre === "Engagé\u00a0: de Septembre à Octobre, par pilote du lot", `${pont37.titre} ; axe ${pont37.axe.join(" | ")}`);
  // Typographie : aucune espace ordinaire devant « : ; ? ! », ni dans les guillemets.
  const fautes = await evaluate(`(document.querySelector('[data-essai="synthese"]').innerText.match(/ [:;?!]|« | »/g) ?? []).length`);
  constater("typographie des textes de la synthèse : espaces insécables devant « : ; ? ! » et dans les guillemets", fautes === 0, `${fautes} fautes`);
  // Indicateur étroit (176 px) : la valeur de référence passe à la ligne, le nombre reste entier, la courbe miniature cède la place.
  await ouvrirReglages(indCompose.id);
  await click(`(${champ("Largeur")}).querySelector("input")`);
  await e.fill("176");
  await toucher("Tab");
  await toucher("Escape");
  await exiger("indicateur rétréci", `document.querySelector('.sy-cadre[data-widget="${indCompose.id}"]')?.dataset.rect.split(",")[2] === "176"`, 3000);
  await sleep(600);
  const lu5e = await lisible(indCompose.id);
  constater("indicateur étroit (176 px) lisible : valeur de référence entière, nombre jamais coupé", lu5e.dedans && !lu5e.suspension, lu5e.texte);
  await zoomSur("indicateur-etroit", indCompose.id);
  await evaluate(`document.querySelector('[data-essai="scene"]').focus()`);
  await toucher("z", CTRL);
  await exiger("largeur rendue", `document.querySelector('.sy-cadre[data-widget="${indCompose.id}"]')?.dataset.rect.split(",")[2] === "${indCompose.l}"`, 3000);
  await ouvrirReglages((await rects()).find((r) => r.sorte === "pont").id);
  const couvre = await evaluate(`(() => { const a = document.querySelector('[data-essai="carte-reglages"]').getBoundingClientRect(), b = document.querySelector('.sy-cadre.choisi').getBoundingClientRect(); return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom; })()`);
  constater("carte de réglages ouverte par Entrée, posée à côté du widget sans le couvrir", !couvre);
  await deux("reglages");
  // Pont de la composition : CAT par ligne, quatre contributions ; échelle resserrée et étiquettes relues en gros plan.
  const pontCompose = (await rects()).find((r) => r.sorte === "pont").id;
  await regler("Colonne", "CAT");
  await regler("Regroupement", "Par ligne");
  await click(`(${champ("Contributions au plus")}).querySelector("input")`);
  await e.fill("4");
  await toucher("Tab");
  await sleep(1800);
  await zoomSur("pont-compose", pontCompose);
  constater("pont réglé : quatre contributions et « Autres »", (await evaluate(`JSON.parse(document.querySelector('.sy-cadre[data-widget="${pontCompose}"] .sy-graphique').dataset.pas).length`)) === 5);

  // Échap ferme la carte, le widget reste choisi ; puis Entrée après un clic souris (sur le graphique, pas par Tab) : le focus passe dans les réglages du widget.
  await evaluate(`document.querySelector('[data-essai="carte-reglages"] input, [data-essai="carte-reglages"] button')?.blur()`);
  await toucher("Escape");
  const fermee = await until(`!document.querySelector('[data-essai="carte-reglages"]')`, 2000);
  constater("Échap ferme la carte de réglages, le widget reste sélectionné", !!fermee && (await evaluate(`document.querySelector('.sy-cadre[data-widget="${pontCompose}"]')?.dataset.selectionne === "true"`)));
  await evaluate(`document.querySelector('[data-essai="scene"]').focus()`);
  await toucher("Escape");
  await sleep(500);
  const rp = await rectDe(pontCompose), centrePont = await ecran(rp.x + rp.l / 2, rp.y + rp.h / 2);
  await mouse("mouseMoved", centrePont.x, centrePont.y);
  await mouse("mousePressed", centrePont.x, centrePont.y, { buttons: 1 });
  await mouse("mouseReleased", centrePont.x, centrePont.y);
  await sleep(400);
  const avantEntree = await evaluate(`document.activeElement?.tagName + "." + (document.activeElement?.getAttribute("class") ?? "")`);
  await toucher("Enter");
  const focusReglages = await until(`document.activeElement?.closest('[data-essai="reglages-widget"]') ? document.activeElement.className : ""`, 2000);
  constater("Entrée après un clic souris sur un widget : focus dans ses réglages", !!focusReglages, `avant Entrée : ${avantEntree} ; après : ${focusReglages || await evaluate(`document.activeElement?.tagName + "." + (document.activeElement?.getAttribute("class") ?? "")`)}`);

  // Trait plus bas que 16 px : hauteur minimale = épaisseur, au champ comme à la poignée.
  const trait = (await rects()).find((r) => r.sorte === "forme");
  const pointTrait = await ecran(trait.x + trait.l / 2, trait.y + trait.h / 2);
  await mouse("mouseMoved", pointTrait.x, pointTrait.y);
  await mouse("mousePressed", pointTrait.x, pointTrait.y, { buttons: 1 });
  await mouse("mouseReleased", pointTrait.x, pointTrait.y);
  await exiger("trait sélectionné", `document.querySelector('.sy-cadre[data-widget="${trait.id}"]')?.dataset.selectionne === "true"`);
  await toucher("Enter");
  await exiger("réglages du trait", `!!document.querySelector('[data-essai="reglages-widget"][data-widget="${trait.id}"]')`);
  await sleep(350);
  const champEnErreur = await evaluate(`!!document.querySelector('[data-essai="reglages-widget"] .champ.en-erreur')`);
  await click(`(${champ("Hauteur")}).querySelector("input")`);
  await e.fill("4");
  await toucher("Tab");
  await sleep(400);
  const traitChamp = await rectDe(trait.id);
  const pb = await center(`document.querySelector('.sy-cadre[data-widget="${trait.id}"] .sy-poignee.bottom')`);
  // Le pointeur piloté tombe sur des pixels entiers : un pixel d'écran vaut ici plus de 2 px de la page.
  await glisser({ x: Math.round(pb.x), y: Math.round(pb.y) }, { x: Math.round(pb.x), y: Math.round(pb.y) + 1 }, { pas: 2 });
  await sleep(400);
  const traitPoignee = await rectDe(trait.id);
  constater("trait : hauteur 8 px sans erreur, 4 px au champ, étiré au pixel près à la poignée sous 8 px", !champEnErreur && traitChamp.h === 4 && traitPoignee.h > 4 && traitPoignee.h < 8, `champ en erreur : ${champEnErreur} ; ${trait.h} → ${traitChamp.h} (champ) → ${traitPoignee.h} (poignée)`);
  const onglet = await center(`document.querySelectorAll(".sy-page-onglet button")[1]`);
  await mouse("mouseMoved", onglet.x, onglet.y);
  await mouse("mousePressed", onglet.x, onglet.y, { buttons: 1, clickCount: 1 });
  await mouse("mouseReleased", onglet.x, onglet.y, { clickCount: 1 });
  await mouse("mousePressed", onglet.x, onglet.y, { buttons: 1, clickCount: 2 });
  await mouse("mouseReleased", onglet.x, onglet.y, { clickCount: 2 });
  await exiger("renommage sur place", `document.activeElement?.classList.contains("sy-page-nom")`);
  await e.fill("Écarts d'octobre");
  await toucher("Enter");
  await exiger("page renommée", `!!${parTexte(".sy-page-onglet button", "Écarts d'octobre")}`);
  const ouvrirMenuOnglet = async (libelle) => {
    await until(`!document.querySelector(".menu")`, 2000);
    const p = await center(parTexte(".sy-page-onglet button", libelle));
    await mouse("mouseMoved", p.x, p.y);
    await mouse("mousePressed", p.x, p.y, { button: "right", buttons: 2 });
    await mouse("mouseReleased", p.x, p.y, { button: "right" });
    await exiger("menu de l'onglet", `!!${parTexte(".menu .menu-element", "Dupliquer")}`);
  };
  await ouvrirMenuOnglet("Écarts d'octobre");
  await click(parTexte(".menu .menu-element", "Dupliquer"));
  await exiger("page dupliquée", `document.querySelectorAll(".sy-page-onglet").length === 3 && !!${parTexte(".sy-page-onglet button", "(copie)")}`);
  constater("page renommée sur place, puis dupliquée avec ses widgets", !!(await until(`document.querySelectorAll(".sy-cadre").length === 7`, 3000)));
  await ouvrirMenuOnglet("(copie)");
  await click(parTexte(".menu .menu-element", "Supprimer"));
  await exiger("page supprimée", `document.querySelectorAll(".sy-page-onglet").length === 2`);
  await click(`${parTexte(".message", "supprimée")}.querySelector(".message-action")`);
  await exiger("« Annuler » rend la page", `document.querySelectorAll(".sy-page-onglet").length === 3`);
  constater("page supprimée sans confirmation, rendue par « Annuler »", true);
  await sleep(700);
  const ordre = () => evaluate(`[...document.querySelectorAll(".sy-page-onglet button")].map((b) => b.textContent).join(" | ")`);
  const ordreAvant = await ordre();
  const o1 = await center(`[...document.querySelectorAll(".sy-page-onglet button")].find((b) => b.textContent === "Écarts d'octobre7")`), o0 = await center(`document.querySelectorAll(".sy-page-onglet button")[0]`);
  const suivi = [];
  await glisser(o1, { x: o0.x - 30, y: o0.y }, { pas: 14, lent: 30, pendant: async () => { suivi.push(await ordre() + " [" + (await evaluate(`[...document.querySelectorAll(".sy-page-onglet")].map((o) => (o.classList.contains("souleve") ? "^" : "") + o.querySelector("button")?.dataset.page).join(",")`)) + "]"); } });
  console.log("     ordre pendant le glisser : " + [...new Set(suivi)].join(" ⟶ "));
  await sleep(600);
  const ordreApres = await ordre();
  constater("pages réordonnées à la souris", ordreApres.startsWith("Écarts d'octobre7"), `${ordreAvant} → ${ordreApres}`);
  await evaluate("document.activeElement.blur()");
  await toucher("z", CTRL);
  await sleep(500);
  constater("réordonner = une entrée d'annulation : Ctrl+Z rend l'ordre", (await ordre()) === ordreAvant);
  await ouvrirMenuOnglet("(copie)");
  await click(parTexte(".menu .menu-element", "Supprimer"));
  await exiger("copie retirée", `document.querySelectorAll(".sy-page-onglet").length === 2`);

  // Retour d'un passage par la vue Tableau : la page de synthèse affichée est celle qu'on avait quittée.
  await click(`document.querySelectorAll(".sy-page-onglet button")[1]`);
  const seconde = await evaluate(`document.querySelectorAll(".sy-page-onglet button")[1].dataset.page`);
  await exiger("seconde page affichée", `document.querySelector('.sy-page-onglet button[aria-selected="true"]')?.dataset.page === "${seconde}"`, 3000);
  await click(`[...document.querySelectorAll('[role="radio"]')].find((x) => x.textContent.trim() === "Tableau")`);
  await exiger("vue Tableau affichée", `!document.querySelector('[data-essai="synthese"]')`, 5000);
  await sleep(600);
  await versSynthese();
  const retour = await until(`document.querySelector('.sy-page-onglet button[aria-selected="true"]')?.dataset.page`, 3000);
  constater("retour de la vue Tableau : la synthèse rouvre la page quittée (la seconde)", retour === seconde, `${retour} ; attendue ${seconde}`);

  /* ───────── Persistance : enregistrement (repli téléchargement), réouverture ───────── */
  await click(`document.querySelectorAll(".sy-page-onglet button")[0]`);
  await sleep(500);
  const pagesAvant = await ordre();
  const rectsAvant = JSON.stringify((await rects()).map(({ id, x, y, l, h }) => ({ id, x, y, l, h })));
  await evaluate("document.activeElement.blur()");
  await toucher("s", CTRL);
  await exiger("replis proposés sans droit d'écriture", `!!${essai("replis")}`);
  await e.downloads(telechargements);
  await click(essai("telecharger-classeur"));
  let recu = null;
  for (let i = 0; i < 100 && !recu; i++) { recu = (await readdir(telechargements)).find((n) => n === NOMS["10"]) ?? null; await sleep(100); }
  constater("classeur complété téléchargé", !!recu, recu ?? "absent");
  await sleep(500);
  await copyFile(`${telechargements}\\${NOMS["10"]}`, `${dossier}\\${NOMS["10"]}`);
  await utimes(`${dossier}\\${NOMS["10"]}`, new Date(DATES["10"]), new Date(DATES["10"]));
  await recharger();
  await exiger("page rechargée : dossier retenu rouvert", `document.querySelectorAll('[data-essai="classeurs"] .ec-option').length === 3`, 10000);
  await click(option('[data-essai="classeurs"]', NOMS["10"]));
  await exiger("revue proposée à l'ouverture", `!!${essai("ouvrir-revue")}`);
  await click(essai("ouvrir-revue"));
  await exiger("revue rouverte depuis le classeur", `!!document.querySelector(".rv-barre") && !${essai("chargement")}`, 15000);
  await transition();
  await versSynthese();
  await exiger("synthèse de la revue rouverte", `!!${essai("page")} && document.querySelectorAll(".sy-cadre").length > 0`);
  await sleep(800);
  const pagesApres = await ordre();
  const rectsApres = JSON.stringify((await rects()).map(({ id, x, y, l, h }) => ({ id, x, y, l, h })));
  constater("persistance : revue enregistrée puis rouverte, pages et widgets à leur place", pagesApres === pagesAvant && rectsApres === rectsAvant, `${pagesApres} ; ${(await rects()).length} widgets${rectsApres === rectsAvant ? "" : ` ; avant ${rectsAvant} ; après ${rectsApres}`}`);
  constater("persistance : l'image et le texte reviennent", await evaluate(`!!document.querySelector("img.sy-image")?.src.startsWith("data:image/webp") && [...document.querySelectorAll(".sy-texte")].some((t) => t.textContent === "Synthèse d'octobre")`));
  await deux("page-rouverte");

  /* ───────── Zoom ───────── */
  const zoomAvant = await evaluate(`${essai("zoom")}.textContent`);
  await click(`document.querySelector('button[aria-label="Zoom avant (touche +)"]')`);
  await sleep(400);
  const zoomPlus = await evaluate(`${essai("zoom")}.textContent`);
  await click(`document.querySelector('button[aria-label="Ajuster la page à la fenêtre"]')`);
  await sleep(400);
  const zoomFin = await evaluate(`${essai("zoom")}.textContent`);
  constater("zoom avant, puis « Ajuster » à la fenêtre", zoomPlus !== zoomAvant && zoomFin === zoomAvant, `${zoomAvant} → ${zoomPlus} → ${zoomFin}`);

  /* ───────── Mouvement réduit ───────── */
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await click(essai("ajouter-page"));
  await exiger("page vide", `!!${essai("page-vide")}`);
  await troisApres("reduit-depot", async () => { await poser("barres", 400, 200); }, 80);
  const reduite = await evaluate(`getComputedStyle(document.querySelector(".sy-cadre .sy-naissance")).transform`);
  constater("mouvement réduit : le widget se pose sans glissement ni échelle", reduite === "none" || reduite === "matrix(1, 0, 0, 1, 0, 0)", reduite);
  await send("Emulation.setEmulatedMedia", { features: [] });
} catch (erreur) {
  constater("scénario interrompu", false, erreur.message);
}

const erreurs = e.errors;
constater("aucune erreur dans la page", erreurs.length === 0, erreurs.join(" | "));
veille.close();
await e.close();
const echecs = constats.filter((c) => c.startsWith("ÉCHEC")).length;
console.log(`${constats.length - echecs} constats OK sur ${constats.length} ; captures : ${captures}`);
process.exitCode = echecs ? 1 : 0;
