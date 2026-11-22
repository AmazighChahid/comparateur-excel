import { execFileSync, spawn } from "node:child_process";
import { copyFile, mkdir, readdir, readFile, rm, stat, utimes, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { launch, sleep } from "./cdp.mjs";

const PORT = 9353;
const projet = fileURLToPath(new URL("..", import.meta.url)).replace(/\\$/, "");
const atelier = `${process.env.LOCALAPPDATA}\\Temp\\cmpxl-l11`;
const url = (chemin) => `file:///${chemin.replace(/\\/g, "/").replace(/ /g, "%20")}`;
const page = url(`${atelier}\\dist\\index.html`);
const dossier = `${atelier}\\essai\\Suivi ATLAS`;
const captures = `${atelier}\\captures`;
const telechargements = `${atelier}\\telechargements`;
const NOMS = { "08": "Suivi coûts projet ATLAS - 2026-08.xlsx", "09": "Suivi coûts projet ATLAS - 2026-09.xlsx", "10": "Suivi coûts projet ATLAS - 2026-10.xlsx" };
// OneDrive réécrit les classeurs et change leur date : les copies prennent les dates du jeu d'essai, dans l'ordre des mois.
const DATES = { "08": "2026-09-04T17:30:00", "09": "2026-10-05T17:30:00", "10": "2026-11-04T17:30:00" };
const attendu = JSON.parse(await readFile(`${projet}\\essais\\jeu-essai\\attendu.json`, "utf8"));
const CODES = { Enter: [13, "Enter", "\r"], Escape: [27, "Escape"], Tab: [9, "Tab"], Delete: [46, "Delete"], ArrowDown: [40, "ArrowDown"], ArrowUp: [38, "ArrowUp"], ArrowLeft: [37, "ArrowLeft"], ArrowRight: [39, "ArrowRight"], Home: [36, "Home"], F7: [118, "F7"], "?": [188, "Comma", "?"], " ": [32, "Space", " "], c: [67, "KeyC", "c"], d: [68, "KeyD", "d"], e: [69, "KeyE", "e"], f: [70, "KeyF", "f"], g: [71, "KeyG", "g"], k: [75, "KeyK", "k"], r: [82, "KeyR", "r"], s: [83, "KeyS", "s"], t: [84, "KeyT", "t"], y: [89, "KeyY", "y"], z: [90, "KeyZ", "z"] };
const CTRL = 2, MAJ = 8;
const VUES = `localStorage.setItem("comparateur-excel.aide.visite", "true"); localStorage.setItem("comparateur-excel.aide.astuces", JSON.stringify("clicDroit,versions,glisser")); true`;
const constats = [];

await rm(`${atelier}\\essai`, { recursive: true, force: true });
for (const cible of [dossier, `${atelier}\\dist\\Exemple`]) {
  await mkdir(cible, { recursive: true });
  for (const [mois, nom] of Object.entries(NOMS)) {
    await copyFile(`${projet}\\essais\\jeu-essai\\${nom}`, `${cible}\\${nom}`);
    await utimes(`${cible}\\${nom}`, new Date(DATES[mois]), new Date(DATES[mois]));
  }
}
for (const d of [captures, telechargements, `${atelier}\\profil`, `${atelier}\\profil-figee`]) await rm(d, { recursive: true, force: true });
await mkdir(captures, { recursive: true });
await mkdir(telechargements, { recursive: true });

let e = await launch({ port: PORT, profile: `${atelier}\\profil`, width: 1600, height: 1000, args: ["--allow-file-access-from-files"] });

const F = (n, libelle, vrai, detail = "") => {
  constats.push(`${vrai ? "OK  " : "ÉCHEC"} ${typeof n === "number" ? `F${String(n).padStart(2, "0")}` : n} ${libelle}${detail !== "" ? ` : ${detail}` : ""}`);
  console.log(constats.at(-1));
};
const exiger = async (libelle, expression, delai = 10000) => {
  const v = await e.until(`(() => { try { return ${expression}; } catch { return false; } })()`, delai);
  if (!v) {
    await capture(`echec-${constats.length}`);
    throw new Error(`${libelle} (jamais vrai : ${expression})`);
  }
  return v;
};
const capture = (nom) => e.screenshot(`${captures}\\${nom}.png`);
const deux = async (nom) => {
  await sleep(500);
  await capture(`sombre-${nom}`);
  await e.evaluate(`document.documentElement.dataset.habillage = "clair"`);
  await sleep(450);
  await capture(`clair-${nom}`);
  await e.evaluate(`document.documentElement.dataset.habillage = "sombre"`);
  await sleep(200);
};
const texte = (s) => JSON.stringify(s);
const essai = (nom) => `document.querySelector('[data-essai="${nom}"]')`;
const option = (conteneur, cle) => `[...document.querySelectorAll('${conteneur} .ec-option')].find((o) => o.dataset.cle === ${texte(cle)})`;
const parTexte = (selecteur, contenu) => `[...document.querySelectorAll('${selecteur}')].find((x) => x.textContent.includes(${texte(contenu)}))`;
const cellule = (cle, colonne) => `document.querySelector('.rv-vue .te-c[data-cle=${texte(cle)}][data-colonne=${texte(colonne)}]')`;
const annotation = (id) => `document.querySelector('[data-annotation=${texte(id)}]')`;
const toucher = async (nom, modifiers = 0) => {
  const [code, codeNom, car] = CODES[nom];
  const avecTexte = car && !(modifiers & CTRL);
  await e.send("Input.dispatchKeyEvent", { type: avecTexte ? "keyDown" : "rawKeyDown", key: nom, code: codeNom, windowsVirtualKeyCode: code, modifiers, ...(avecTexte ? { text: car } : {}) });
  await e.send("Input.dispatchKeyEvent", { type: "keyUp", key: nom, code: codeNom, windowsVirtualKeyCode: code, modifiers });
  await sleep(90);
};
const rect = (cible) => e.evaluate(`(() => { const x = ${cible}; if (!x) return null; const r = x.getBoundingClientRect(); return { x: r.left, y: r.top, l: r.width, h: r.height, cx: r.left + r.width / 2, cy: r.top + r.height / 2 }; })()`);
/** Clic au centre de l'élément, d'abord amené à l'écran s'il n'y est pas. */
const cliquer = async (cible, modifiers = 0) => {
  const r = await e.evaluate(`(() => { const x = ${cible}; if (!x) return null; let r = x.getBoundingClientRect(); if (r.bottom > innerHeight || r.top < 0 || r.right > innerWidth || r.left < 0) { x.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" }); r = x.getBoundingClientRect(); } return { cx: r.left + r.width / 2, cy: r.top + r.height / 2 }; })()`);
  if (!r) throw new Error("élément introuvable : " + cible);
  await e.mouse("mouseMoved", r.cx, r.cy, { modifiers });
  await e.mouse("mousePressed", r.cx, r.cy, { buttons: 1, modifiers });
  await e.mouse("mouseReleased", r.cx, r.cy, { modifiers });
  await sleep(150);
};
const clicDroit = async (x, y) => {
  await e.mouse("mouseMoved", x, y);
  await e.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "right", buttons: 2, clickCount: 1 });
  await e.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "right", buttons: 0, clickCount: 1 });
  await sleep(450);
};
/** Glisser de vrais événements de souris, en `pas` étapes. */
const glisser = async (de, a, pas = 12) => {
  await e.mouse("mouseMoved", de.x, de.y);
  await e.mouse("mousePressed", de.x, de.y, { buttons: 1 });
  for (let i = 1; i <= pas; i++) { await e.mouse("mouseMoved", de.x + ((a.x - de.x) * i) / pas, de.y + ((a.y - de.y) * i) / pas, { buttons: 1 }); await sleep(16); }
  await e.mouse("mouseReleased", a.x, a.y);
  await sleep(200);
};
const saisirChamp = async (selecteur, valeur) => { await e.click(`document.querySelector(${texte(selecteur)})`); await e.fill(valeur); };
const choisirDansListe = async (declencheur, libelle) => {
  await e.click(declencheur);
  await exiger(`liste ouverte pour « ${libelle} »`, `!!${parTexte(".liste-options .option", libelle)}`);
  await e.click(parTexte(".liste-options .option", libelle));
  await e.until(`!document.querySelector(".liste-options")`, 2000);
};
const transition = () => sleep(450);
const suivant = async (id) => {
  for (let k = 0; k < 3 && !(await e.evaluate(`!!${essai(`etape-${id}`)}`)); k++) { await e.click(essai("etape-suivante")); await e.until(`!!${essai(`etape-${id}`)}`, 5000); }
  await exiger(`étape « ${id} »`, `!!${essai(`etape-${id}`)}`);
  await transition();
};
/** Fait défiler la grille jusqu'à ce que la cellule soit rendue, puis la centre. */
const amener = async (cle, colonne) => {
  const trouvee = await e.evaluate(`(async () => { const d = document.querySelector('.rv-vue .te-defilement'); for (let h = 0; h <= d.scrollHeight; h += 240) { const c = ${cellule(cle, colonne)}; if (c) { c.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" }); return true; } d.scrollTop = h; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); } return false; })()`);
  if (!trouvee) throw new Error(`cellule ${cle} · ${colonne} introuvable dans la grille`);
  await sleep(450);
};
// Onglets des tableaux dans le pied ; un voile qui se retire (palette, feuille des raccourcis) peut prendre le clic : il se redonne.
const ongletTableau = async (nom) => { for (let k = 0; k < 3 && (await e.evaluate(`${parTexte('[role="tab"]', nom)}?.getAttribute("aria-selected")`)) !== "true"; k++) { await e.click(parTexte('[role="tab"]', nom)); await sleep(500); } await exiger(`grille de ${nom}`, `${parTexte('[role="tab"]', nom)}?.getAttribute("aria-selected") === "true" && !!document.querySelector('.rv-vue .te-l')`); await sleep(900); };
const vue = async (libelle) => { await cliquer(parTexte('.rv-barre [role="radio"]', libelle)); await sleep(700); };
const eloigner = async () => { await e.mouse("mouseMoved", 800, 995); await sleep(300); };
const flou = () => e.evaluate("document.activeElement?.blur()");
const message = (contenu, delai = 8000) => e.until(`${parTexte(".message", contenu)}?.textContent`, delai);
const fichierRecu = async (filtre, delai = 20000) => {
  const fin = Date.now() + delai;
  while (Date.now() < fin) {
    const nom = (await readdir(telechargements)).find((n) => filtre(n) && !n.endsWith(".crdownload"));
    if (nom) { await sleep(400); return nom; }
    await sleep(150);
  }
  return null;
};
const verifierExcel = (chemin) => {
  try {
    return JSON.parse(execFileSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", `${projet}\\essais\\verifier-excel.ps1`, "-Classeur", chemin], { encoding: "utf8" }));
  } catch (erreur) {
    return { erreur: `${erreur.status} ${erreur.stdout ?? ""} ${erreur.stderr ?? ""}` };
  }
};
/** Commande de la palette (Ctrl+K) : saisie, puis Entrée quand la commande voulue est en tête. */
const palette = async (saisie, id) => {
  await flou();
  await toucher("k", CTRL);
  await exiger("palette ouverte", `document.activeElement?.getAttribute("role") === "combobox"`, 3000);
  await e.send("Input.insertText", { text: saisie });
  await sleep(400);
  // La commande voulue est atteinte au clavier (↓) si elle n'est pas en tête.
  const choisie = () => e.evaluate(`document.querySelector('[data-essai="palette-commandes"] [role="option"][aria-selected="true"]')?.dataset.id ?? ""`);
  for (let k = 0; k < 12 && (await choisie()) !== id; k++) await toucher("ArrowDown");
  await exiger(`palette : « ${id} » choisie`, `document.querySelector('[data-essai="palette-commandes"] [role="option"][aria-selected="true"]')?.dataset.id === ${texte(id)}`, 2000);
  await toucher("Enter");
  await e.until(`!${essai("palette-commandes")}`, 3000);
  await sleep(400);
};
/** Entrée du menu « ⋯ » de la barre. */
const menuPlus = async (libelle) => {
  await cliquer(essai("menu-plus"));
  await exiger(`menu « ⋯ » : ${libelle}`, `!!${parTexte(".menu-element", libelle)}`, 3000);
  await cliquer(parTexte(".menu-element", libelle));
  await e.until(`!document.querySelector(".menu")`, 2000);
};
/** Version comparée affichée, choisie dans le menu du sélecteur des versions de la barre. */
const afficherVersion = async (libelle) => {
  await cliquer(essai("versions"));
  await exiger(`menu des versions (${libelle})`, `!!${parTexte(".menu-element", `Face à ${libelle}`)}`, 3000);
  await cliquer(parTexte(".menu-element", `Face à ${libelle}`));
  await e.until(`!document.querySelector(".menu")`, 2000);
  await sleep(900);
};
// Outils de la grille dans la barre (allègement) : carte « Affichage » ouverte au besoin, bascule cliquée, carte refermée par Échap.
const carteAffichage = async () => {
  if (await e.evaluate(`!!${essai("carte-affichage")}`)) return;
  await cliquer(essai("outil-affichage"));
  await exiger("carte « Affichage »", `!!${essai("carte-affichage")}`, 3000);
  await sleep(250);
};
const fermerCartes = async () => {
  await toucher("Escape");
  await e.until(`!${essai("carte-affichage")} && !${essai("carte-annoter")}`, 2000);
};
const basculer = async (libelle) => {
  await carteAffichage();
  await cliquer(`${parTexte('[data-essai="carte-affichage"] .bascule', libelle)}.querySelector('[role="switch"]')`);
  await sleep(400);
  await fermerCartes();
};
const niveauPlan = async (n) => {
  await carteAffichage();
  await cliquer(`[...document.querySelectorAll('[data-essai="carte-affichage"] .gr-niveau')].find((b) => b.innerText === "${n}")`);
  await sleep(300);
  await fermerCartes();
  await sleep(700);
};
/** Volet ancré : un écart trouvé par la recherche du volet (groupe déplié s'il le faut) ; rend l'élément de la liste. */
const ecartDuVolet = async (recherche, cle, colonne) => {
  if (!(await e.evaluate(`!!document.querySelector('.vl-recherche input')`))) await cliquer(essai("ouvrir-recherche"));
  await exiger("recherche du volet", `!!document.querySelector('.vl-recherche input')`, 3000);
  await cliquer(`document.querySelector('.vl-recherche input')`);
  await e.fill(recherche);
  await sleep(700);
  const tete = `[...document.querySelectorAll('[data-essai="tete-groupe"]')].find((x) => x.textContent.trim().startsWith(${texte(colonne)}) && x.querySelector('[aria-expanded="false"]'))`;
  if (await e.evaluate(`!!${tete}`)) await cliquer(`${tete}.querySelector('[aria-expanded="false"]')`);
  await sleep(400);
  return `[...document.querySelectorAll('[data-essai="ecart-volet"]')].find((x) => x.dataset.cle === ${texte(cle)} && x.dataset.colonne === ${texte(colonne)})`;
};
const viderRechercheVolet = async () => {
  if (!(await e.evaluate(`!!document.querySelector('.vl-recherche input')`))) return;
  await cliquer(`document.querySelector('.vl-recherche input')`);
  await e.fill("");
  await cliquer(essai("ouvrir-recherche"));
  await flou();
};
/** Trois captures d'une animation (début, milieu, fin), prises au plus vite après le geste. */
const trois = async (nom, geste, milieu = 140) => {
  const t0 = Date.now();
  await geste();
  const temps = [];
  for (const [suffixe, attente] of [["1-debut", 0], ["2-milieu", milieu], ["3-fin", 900]]) {
    await sleep(Math.max(0, attente - (Date.now() - t0)));
    temps.push(Date.now() - t0);
    const { data } = await e.send("Page.captureScreenshot", { format: "png", optimizeForSpeed: true });
    await writeFile(`${captures}\\${nom}-${suffixe}.png`, Buffer.from(data, "base64"));
  }
  console.log(`     ${nom} : captures à ${temps.join(", ")} ms du geste`);
};
/** Seconde connexion DevTools : l'avertissement de fermeture (brouillon non enregistré) s'accepte d'ici. */
let veille = null, avertissements = 0;
const brancherVeille = async () => {
  const cibles = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
  veille = new WebSocket(cibles.find((c) => c.type === "page" && c.url.startsWith("file:")).webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { veille.onopen = resolve; veille.onerror = reject; });
  veille.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.method === "Page.javascriptDialogOpening") { avertissements++; veille.send(JSON.stringify({ id: 100000 + avertissements, method: "Page.handleJavaScriptDialog", params: { accept: true } })); }
  };
  veille.send(JSON.stringify({ id: 1, method: "Page.enable" }));
};
const recharger = async () => { void e.send("Page.reload", { ignoreCache: true }); await sleep(2500); };
/** Bilan et jauge de la comparaison affichée, lus sur la jauge de la barre. */
const bilan = () => e.evaluate(`(() => { const b = ${essai("jauge-revue")}; return b ? { ajoutees: Number(b.dataset.ajoutees), supprimees: Number(b.dataset.supprimees), cellules: Number(b.dataset.cellules), justifies: Number(b.dataset.justifies), significatifs: Number(b.dataset.significatifs) } : null; })()`);
/** Hauteur du haut de la zone du tableau, sa part de la largeur, barre, pied, rangées de la barre. */
const mesurer = () => e.evaluate(`(() => { const v = document.querySelector(".rv-vue").getBoundingClientRect(), t = document.querySelector('.rv-vue .te-defilement')?.getBoundingClientRect(); return { haut: Math.round(v.top), largeur: Math.round((v.width / innerWidth) * 1000) / 10, tableau: t ? Math.round((t.width / innerWidth) * 1000) / 10 : null, barre: Math.round(document.querySelector(".rv-haut")?.getBoundingClientRect().height ?? -1), pied: Math.round(document.querySelector(".rv-bas")?.getBoundingClientRect().height ?? -1), rangees: document.querySelectorAll(".rv-haut-barre .rv-barre").length }; })()`);

/** Monte une comparaison dans l'assistant ouvert : tableau principal, classeur comparé, tableau comparé (repris ou choisi). */
const monter = async (tableau, compare, tableauCompare = null) => {
  await exiger("étape du tableau", `!!${essai("etape-tableau")}`);
  await transition();
  await e.click(option('[data-essai="tableaux-principal"]', tableau));
  await suivant("version");
  if (compare) await e.click(option('[data-essai="classeurs-compares"]', compare));
  if (tableauCompare) { await exiger("liste des tableaux comparés", `!!${essai("tableaux-compares")}`); await e.click(option('[data-essai="tableaux-compares"]', tableauCompare)); }
  await suivant("colonnes");
};

/* ─────────── Annotations (fonction 23) ─────────── */
/** Ids des annotations dans l'ordre du DOM (ordre d'empilement). */
const annotations = () => e.evaluate(`[...document.querySelectorAll('.rv-vue [data-annotation]')].map((a) => a.dataset.annotation)`);
/** Décalage d'une annotation par rapport à sa cellule d'ancrage, à l'écran. */
const decalage = (id) => e.evaluate(`(() => { const a = ${annotation(id)}; if (!a) return null; const [cle, colonne] = a.dataset.ancre.split("|"); const c = document.querySelector('.rv-vue .te-c[data-cle="' + CSS.escape(cle) + '"][data-colonne="' + CSS.escape(colonne) + '"]'); if (!c) return { cellule: false }; const ra = a.getBoundingClientRect(), rc = c.getBoundingClientRect(); return { cellule: true, dx: Math.round(ra.left - rc.left), dy: Math.round(ra.top - rc.top), l: Math.round(ra.width), h: Math.round(ra.height) }; })()`);
/** Outil choisi dans la carte « Annoter » de la barre ; l'outil choisi ferme la carte. */
const outil = async (sorte) => {
  await cliquer(essai("outil-annoter"));
  await exiger("carte « Annoter »", `!!document.querySelector('[data-essai="carte-annoter"] [data-outil="${sorte}"]')`, 3000);
  await cliquer(`document.querySelector('[data-essai="carte-annoter"] [data-outil="${sorte}"]')`);
  await exiger(`outil ${sorte} actif`, `!!document.querySelector(".an-capture.outil-${sorte}") && !${essai("carte-annoter")}`, 3000);
};
const tracerEntre = async (de, a) => {
  const avant = await annotations();
  await glisser(de, a);
  await exiger("annotation posée", `document.querySelectorAll('.rv-vue [data-annotation]').length === ${avant.length + 1}`, 3000);
  return (await annotations()).find((id) => !avant.includes(id));
};

async function annoter() {
  await ongletTableau("T_CAT");
  await eloigner();
  await amener("atl-2.1", "Engagé");
  const c1 = await rect(cellule("atl-2.1", "Engagé")), c2 = await rect(cellule("atl-2.1.2", "CAT"));
  // Rectangle tracé à la souris, de l'intérieur d'une cellule à une autre : il naît du tracé et s'ancre à la cellule de son coin haut gauche.
  await outil("rectangle");
  const depart = { x: c1.x + 6, y: c1.y + 4 }, arrivee = { x: c2.x + c2.l - 6, y: c2.y + c2.h - 4 };
  await e.mouse("mouseMoved", depart.x, depart.y);
  await e.mouse("mousePressed", depart.x, depart.y, { buttons: 1 });
  for (let i = 1; i <= 10; i++) { await e.mouse("mouseMoved", depart.x + ((arrivee.x - depart.x) * i) / 10, depart.y + ((arrivee.y - depart.y) * i) / 10, { buttons: 1 }); await sleep(16); }
  await capture("annotation-trace-en-cours");
  const apercu = await e.evaluate(`!!document.querySelector(".an-apercu")`);
  const avant = await annotations();
  await trois("mouvement-annotation-naissance", () => e.mouse("mouseReleased", arrivee.x, arrivee.y), 90);
  const rectangle = (await annotations()).find((id) => !avant.includes(id));
  const ancre = await e.evaluate(`${annotation(rectangle)}?.dataset.ancre`);
  const d0 = await decalage(rectangle);
  F(23, "rectangle tracé à la souris (outil de la carte « Annoter ») : aperçu pendant le tracé, ancré à la cellule sous son coin haut gauche", apercu && ancre === "atl-2.1|Engagé" && d0?.cellule && Math.abs(d0.dx - 6) <= 2 && Math.abs(d0.dy - 4) <= 2, `${ancre} ; décalage ${d0?.dx},${d0?.dy} ; taille ${d0?.l} × ${d0?.h}`);

  // Zone de texte : touche T, clic, saisie sur place.
  await toucher("t");
  await exiger("outil texte par la touche T", `!!document.querySelector(".an-capture.outil-texte")`, 2000);
  await amener("atl-2.1.1", "Date de fin prévue");
  const c3 = await rect(cellule("atl-2.1.1", "Date de fin prévue"));
  const zone = await tracerEntre({ x: c3.x + 8, y: c3.y + 6 }, { x: c3.x + 8, y: c3.y + 6 });
  await exiger("saisie sur place", `document.activeElement?.dataset.essai === "saisie-annotation"`, 3000);
  await e.send("Input.insertText", { text: "À confirmer en comité" });
  await toucher("Enter", CTRL);
  await exiger("texte posé", `${annotation(zone)}?.textContent.includes("À confirmer en comité")`, 3000);
  F(23, "zone de texte : touche T, clic sur la cellule, texte saisi sur place (Ctrl+Entrée)", true, await e.evaluate(`${annotation(zone)}.dataset.ancre`));

  // Ellipse (touche E) et flèche (touche F) tracée de droite à gauche : la pointe est au point d'arrivée.
  await amener("atl-2.2", "Avancement physique");
  await toucher("e");
  const c4 = await rect(cellule("atl-2.2", "Avancement physique"));
  const ellipse = await tracerEntre({ x: c4.x + 2, y: c4.y - 6 }, { x: c4.x + c4.l - 2, y: c4.y + c4.h + 6 });
  await toucher("f");
  const c5 = await rect(cellule("atl-2.2", "CAT"));
  const fleche = await tracerEntre({ x: c4.x - 10, y: c4.y + c4.h / 2 + 40 }, { x: c5.x + c5.l / 2, y: c5.y + c5.h / 2 });
  const pointe = await e.evaluate(`(() => { const p = ${annotation(fleche)}.querySelector(".an-pointe").getAttribute("points").split(" ")[0].split(",").map(Number); const r = ${annotation(fleche)}.getBoundingClientRect(); return { x: Math.round(r.left + p[0]), y: Math.round(r.top + p[1]) }; })()`);
  F(23, "ellipse (E) et flèche (F) : la flèche tracée de droite à gauche a sa pointe au point d'arrivée", (await e.evaluate(`${annotation(ellipse)}?.dataset.sorte`)) === "ellipse" && Math.abs(pointe.x - (c5.x + c5.l / 2)) <= 3 && Math.abs(pointe.y - (c5.y + c5.h / 2)) <= 3, `pointe ${pointe.x},${pointe.y} ; visée ${Math.round(c5.x + c5.l / 2)},${Math.round(c5.y + c5.h / 2)}`);
  await deux("annotations-posees");

  // Sélection (clic sur le trait), barre flottante, couleur.
  const r1 = await rect(annotation(rectangle));
  await trois("mouvement-annotation-selection", async () => { await e.mouse("mouseMoved", r1.x + 1, r1.cy); await e.mouse("mousePressed", r1.x + 1, r1.cy, { buttons: 1 }); await e.mouse("mouseReleased", r1.x + 1, r1.cy); }, 80);
  await exiger("barre flottante de l'annotation", `!!${essai("outils-annotation")} && ${annotation(rectangle)}.dataset.choisie === "true"`, 3000);
  await deux("annotation-choisie");
  await cliquer(`document.querySelector('[data-essai="outils-annotation"] [data-couleur="info"]')`);
  F(23, "sélection par un clic sur le trait, barre flottante, couleur parmi les tons du thème", (await e.evaluate(`${annotation(rectangle)}.getAttribute("style")`)).includes("var(--info)"), await e.evaluate(`${annotation(rectangle)}.getAttribute("style")`));

  // Déplacement à la souris, prise à l'intérieur (choisie, l'annotation entière se prend ; ses bords sont aux poignées) : elle se soulève, se pose et s'ancre à la nouvelle cellule. Le premier pas du glisser peut servir de départ à react-draggable : un pas (11 px) de tolérance.
  const r2 = await rect(annotation(rectangle));
  await glisser({ x: r2.cx, y: r2.cy }, { x: r2.cx + 150, y: r2.cy + 60 }, 14);
  await sleep(500);
  const r3 = await rect(annotation(rectangle));
  F(23, "déplacé à la souris, réancré à la cellule sous son nouveau coin", Math.abs(r3.x - r2.x - 150) <= 12 && Math.abs(r3.y - r2.y - 60) <= 6 && (await e.evaluate(`${annotation(rectangle)}.dataset.ancre`)) !== ancre, `${Math.round(r3.x - r2.x)},${Math.round(r3.y - r2.y)} ; ancre ${await e.evaluate(`${annotation(rectangle)}.dataset.ancre`)}`);
  // Redimensionnement par la poignée du coin bas droit.
  const poignee = await rect(`${annotation(rectangle)}.closest(".an-rnd").querySelector(".an-poignee.bottomRight")`);
  await glisser({ x: poignee.cx, y: poignee.cy }, { x: poignee.cx + 60, y: poignee.cy + 30 }, 10);
  await sleep(400);
  const r4 = await rect(annotation(rectangle));
  F(23, "redimensionné par sa poignée (react-rnd)", Math.abs(r4.l - r3.l - 60) <= 3 && Math.abs(r4.h - r3.h - 30) <= 3, `${Math.round(r3.l)} × ${Math.round(r3.h)} → ${Math.round(r4.l)} × ${Math.round(r4.h)}`);
  // Ctrl+Z défait le redimensionnement, Ctrl+Y le refait.
  await flou();
  await toucher("z", CTRL);
  await sleep(500);
  const r5 = await rect(annotation(rectangle));
  await toucher("y", CTRL);
  await sleep(500);
  const r6 = await rect(annotation(rectangle));
  F(31, "annotation : Ctrl+Z défait le redimensionnement, Ctrl+Y le refait", Math.abs(r5.l - r3.l) <= 2 && Math.abs(r6.l - r4.l) <= 2, `${Math.round(r3.l)} → ${Math.round(r4.l)} → Ctrl+Z ${Math.round(r5.l)} → Ctrl+Y ${Math.round(r6.l)}`);

  // Texte modifié au double-clic, dupliquer (Ctrl+D), arrière-plan par le clic droit, suppression avec « Annuler ».
  const rz = await rect(annotation(zone));
  await e.mouse("mouseMoved", rz.cx, rz.cy);
  await e.send("Input.dispatchMouseEvent", { type: "mousePressed", x: rz.cx, y: rz.cy, button: "left", buttons: 1, clickCount: 1 });
  await e.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: rz.cx, y: rz.cy, button: "left", buttons: 0, clickCount: 1 });
  await e.send("Input.dispatchMouseEvent", { type: "mousePressed", x: rz.cx, y: rz.cy, button: "left", buttons: 1, clickCount: 2 });
  await e.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: rz.cx, y: rz.cy, button: "left", buttons: 0, clickCount: 2 });
  await exiger("double-clic : saisie", `document.activeElement?.dataset.essai === "saisie-annotation"`, 3000);
  await e.fill("Avenant n°2 à confirmer");
  await toucher("Enter", CTRL);
  await exiger("texte modifié", `${annotation(zone)}?.textContent.includes("Avenant n°2")`, 3000);
  F(23, "texte modifié sur place au double-clic", true);
  await cliquer(annotation(zone));
  const avantCopie = await annotations();
  await toucher("d", CTRL);
  const copies = await e.until(`document.querySelectorAll('.rv-vue [data-annotation]').length === ${avantCopie.length + 1}`, 2000);
  const pr = await rect(annotation(rectangle));
  await clicDroit(pr.x + 1, pr.cy);
  const entrees = await e.evaluate(`[...document.querySelectorAll('.menu .menu-libelle')].map((x) => x.innerText)`);
  await cliquer(parTexte(".menu-element", "Arrière-plan"));
  await sleep(300);
  const ordre = await annotations();
  F(23, "dupliquer (Ctrl+D) ; clic droit : menu de l'annotation, arrière-plan", !!copies && ordre[0] === rectangle && ["Modifier le texte", "Couleur", "Premier plan", "Arrière-plan", "Dupliquer", "Supprimer"].every((x) => entrees.includes(x)), `${entrees.join(" | ")} ; ordre ${ordre.indexOf(rectangle)}`);
  const copie = (await annotations()).find((id) => !avantCopie.includes(id));
  await cliquer(annotation(copie));
  await trois("mouvement-annotation-suppression", () => toucher("Delete"), 70);
  const offre = await message("Annotation supprimée");
  const sans = await annotations();
  await cliquer(`${parTexte(".message", "Annotation supprimée")}.querySelector("button")`);
  await sleep(500);
  F(31, "suppression sans confirmation, « Annuler » dans le message rend l'annotation", !!offre && !sans.includes(copie) && (await annotations()).includes(copie), offre ?? "");
  await cliquer(annotation(copie));
  await toucher("Delete");
  await eloigner();

  // Tenue : défilement, zoom (pied), tri, repli d'un groupe (carte « Affichage ») ; bascule d'affichage.
  const tenue = [];
  const base = await decalage(rectangle);
  await e.evaluate(`document.querySelector('.rv-vue .te-defilement').scrollBy(0, 120)`);
  await sleep(300);
  const defile = await decalage(rectangle);
  tenue.push(`défilement ${defile.dx - base.dx},${defile.dy - base.dy}`);
  await cliquer(`document.querySelector('[data-essai="pied-grille"] [aria-label="Agrandir le zoom"]')`);
  await sleep(900);
  const zoome = await decalage(rectangle);
  tenue.push(`zoom ${zoome.dx},${zoome.dy} pour ${Math.round(base.dx * 1.1)},${Math.round(base.dy * 1.1)}`);
  await cliquer(essai("zoom"));
  await sleep(900);
  await amener(...(await e.evaluate(`${annotation(rectangle)}.dataset.ancre.split("|")`)));
  const enTete = await rect(`document.querySelector('.rv-vue [data-entete="CAT"]')`);
  await clicDroit(enTete.cx, enTete.cy);
  await cliquer(parTexte(".menu-element", "Trier par ordre croissant"));
  await sleep(1400);
  await amener(...(await e.evaluate(`${annotation(rectangle)}.dataset.ancre.split("|")`)));
  const trie = await decalage(rectangle);
  tenue.push(`tri ${trie?.dx},${trie?.dy}`);
  const enTete2 = await rect(`document.querySelector('.rv-vue [data-entete="CAT"]')`);
  await clicDroit(enTete2.cx, enTete2.cy);
  const retirerTri = await e.evaluate(`!!${parTexte(".menu-element", "Retirer le tri")}`);
  if (retirerTri) await cliquer(parTexte(".menu-element", "Retirer le tri")); else await toucher("Escape");
  await sleep(1200);
  F(23, "l'annotation suit sa cellule au défilement, au zoom et au tri", Math.abs(defile.dx - base.dx) <= 1 && Math.abs(defile.dy - base.dy) <= 1 && Math.abs(zoome.dx - base.dx * 1.1) <= 2 && Math.abs(zoome.dy - base.dy * 1.1) <= 2 && trie?.cellule && Math.abs(trie.dx - base.dx) <= 2 && Math.abs(trie.dy - base.dy) <= 2, tenue.join(" ; "));
  // Repli au niveau 1 : la zone de texte, ancrée à une ligne de détail, disparaît avec elle et revient avec elle.
  await niveauPlan(1);
  const replie = await e.evaluate(`!${annotation(zone)}`);
  await niveauPlan(3);
  F(23, "groupe replié (niveaux du plan, carte « Affichage ») : l'annotation disparaît avec sa cellule et revient avec elle", replie && (await e.evaluate(`!!${annotation(zone)}`)));
  await basculer("Annotations");
  const masquees = await e.evaluate(`document.querySelectorAll('.rv-vue [data-annotation]').length`);
  await basculer("Annotations");
  F(23, "bascule « Annotations » de la carte « Affichage »", masquees === 0 && (await annotations()).length === 4, `${masquees} puis ${(await annotations()).length}`);
  return { rectangle, zone, ellipse, fleche, nombre: (await annotations()).length };
}

try {
  /* ─────────── Premier lancement, ouverture du dossier ─────────── */
  await e.goto(page);
  await e.evaluate(VUES);
  await brancherVeille();
  await exiger("accueil : premier lancement", `!!${essai("ouverture")} && !!document.querySelector(".ac-chemin input")`);
  F(33, "premier lancement : état vide qui dit quoi faire, « Essayer avec l'exemple » proposé", !!(await e.until(`!!${essai("essayer-exemple")}`, 4000)), await e.evaluate(`${essai("ouverture")}.innerText.split("\\n").slice(0, 3).join(" / ")`));
  await deux("accueil-vide");
  await saisirChamp(".ac-chemin input", dossier);
  await e.click(essai("ouvrir-chemin"));
  await exiger("dossier ouvert", `document.querySelectorAll('[data-essai="classeurs"] .ec-option').length === 3`);
  const liste = await e.evaluate(`[...document.querySelectorAll('[data-essai="classeurs"] .ec-option')].map((o) => o.textContent)`);
  F(1, "dossier lu par son chemin : classeurs avec nom, date et taille", liste.length === 3 && liste.every((l) => /\d{4}.*\d{2}:\d{2}.*Ko/.test(l)), liste.join(" | "));
  F(14, "jeu d'essai : trois suivis de coût fictifs (août, septembre, octobre), attendu.json et volume", liste.some((l) => l.includes("2026-08")) && liste.some((l) => l.includes("2026-10")) && attendu.comparaisons.length === 2 && (await readdir(`${projet}\\essais\\jeu-essai\\Volume`)).length >= 1);

  /* ─────────── Revue de septembre contre août ─────────── */
  await e.click(option('[data-essai="classeurs"]', NOMS["09"]));
  await exiger("classeur 09 lu", `!!${essai("nouvelle-revue")}`);
  await e.click(essai("nouvelle-revue"));
  await exiger("navigateur de tableaux", `document.querySelectorAll('[data-essai="tableaux-principal"] .ec-option').length === 4`);
  await transition();
  await e.click(option('[data-essai="tableaux-principal"]', "T_CAT"));
  await exiger("aperçu de T_CAT", `document.querySelectorAll(".mo-apercu tbody tr").length > 0`);
  F(2, "navigateur de tableaux : quatre tableaux avec feuille et dimensions, aperçu", true, await e.evaluate(`[...document.querySelectorAll('[data-essai="tableaux-principal"] .ec-option')].map((o) => o.textContent).join(" | ")`));
  await suivant("version");
  await e.click(option('[data-essai="classeurs-compares"]', NOMS["08"]));
  await exiger("T_CAT repris", `${essai("tableau-repris")}?.textContent.includes("T_CAT")`);
  F(3, "table comparée : le tableau du même nom est repris", true, await e.evaluate(`${essai("tableau-repris")}.innerText.split("\\n")[0]`));
  await cliquer(`[...document.querySelectorAll('[role="switch"]')].find((s) => s.parentElement?.textContent.includes("Retrouver le classeur") || s.closest("label")?.textContent.includes("Retrouver le classeur"))`);
  const regle = await exiger("règle de sélection", `document.querySelector(".mo-regle-resultat:not(.vide)")?.textContent`, 3000);
  F(20, "sélection façon Power Query : « le plus récent dont le nom contient … », classeur retenu affiché", regle.includes("2026-08"), regle);
  await suivant("colonnes");
  const exactes = await e.evaluate(`[...document.querySelectorAll('[data-essai="correspondance"] [data-colonne]')].every((l) => l.dataset.confiance === "exacte")`);
  // La dernière ligne passe sous le pied du montage : la bascule se prend au clavier (focus, Espace).
  await e.evaluate(`document.querySelector('[data-essai="correspondance"] [data-colonne="Observations"] [role="switch"]').focus()`);
  await toucher(" ");
  await sleep(300);
  F(4, "correspondance par en-tête (09 et 08 ont les mêmes colonnes), « Observations » ignorée", exactes && (await e.evaluate(`document.querySelector('[data-essai="correspondance"] [data-colonne="Observations"]').classList.contains("ignoree")`)));
  await suivant("pivot");
  const pivot = await exiger("pivot proposé", `document.querySelector('[data-essai="candidats-pivot"] .ec-option.choisie')?.dataset.cle`);
  F(5, "pivot proposé parmi les trois premières colonnes, aux valeurs uniques", pivot === "Code WBS", pivot);
  await e.click(essai("etape-suivante"));
  await exiger("écran de revue", `!!document.querySelector(".rv-barre") && !!${essai("grille")} && !!${essai("jauge-revue")}`, 15000);
  await sleep(800);
  const b = await bilan();
  F(6, "comparaison 09 / 08 : lignes rapprochées par le pivot, cellules modifiées comptées (jauge de la barre)", b && b.cellules > 0, JSON.stringify(b));
  const affichage = await e.evaluate(`({ bandeau: /ATLAS|Suivi/i.test(document.querySelector('.rv-vue .te-haut').innerText), mfc: !!document.querySelector('.rv-vue .te-icone-mfc, .rv-vue .te-barre'), plan: document.querySelectorAll('.rv-vue .te-plan-bouton, .rv-vue .te-plan-trait').length, figees: document.querySelectorAll('.rv-vue .te-figee').length > 0, haut: getComputedStyle(document.querySelector('.rv-vue .te-haut')).position })`);
  F(7, "affichage : bandeau de titres au-dessus du tableau, MFC, marge du plan des groupes, colonnes figées, en-tête collant", affichage.bandeau && affichage.mfc && affichage.plan > 0 && affichage.figees && affichage.haut === "sticky", JSON.stringify(affichage));

  /* ─────────── Les données d'abord (fonction 37) ─────────── */
  await flou();
  await e.mouse("mouseMoved", 3, 600);
  await sleep(800);
  const repos = await mesurer();
  const outilsBarre = await e.evaluate(`["loupe", "outil-affichage", "outil-annoter"].filter((n) => document.querySelector('.rv-barre [data-essai="' + n + '"]')).join(",")`);
  const railRepos = await e.evaluate(`(() => { const v = ${essai("volet")}; return v ? { replie: v.dataset.replie, largeur: Math.round(v.getBoundingClientRect().width) } : null; })()`);
  F(37, "au repos : une barre de 44 px, le tableau à 44 px du haut ou moins et sur plus de 95 % de la largeur, pied de 30 px, volet fermé en rail", repos.haut <= 44 && repos.largeur > 95 && repos.barre === 44 && repos.pied === 30 && repos.rangees === 1 && railRepos?.replie === "true" && railRepos.largeur === 40, `${JSON.stringify(repos)} ; volet ${JSON.stringify(railRepos)}`);
  F(37, "outils de la grille dans la barre : loupe, « Affichage », « Annoter » ; plus de barre de grille", outilsBarre === "loupe,outil-affichage,outil-annoter" && !(await e.evaluate(`!!document.querySelector('.gr-barre')`)), outilsBarre);
  await deux("repos");
  const grilleRepos = await e.evaluate(`Math.round(${essai("grille")}.getBoundingClientRect().left)`);
  await trois("mouvement-volet-par-dessus", () => cliquer(essai("deplier-volet")), 140);
  await exiger("volet ouvert", `${essai("volet")}?.dataset.replie === "false"`, 3000);
  await sleep(500);
  const grilleDessus = await e.evaluate(`Math.round(${essai("grille")}.getBoundingClientRect().left)`);
  const flottant = await e.evaluate(`!!document.querySelector(".vl-panneau.flottant") && getComputedStyle(document.querySelector(".vl-panneau")).boxShadow !== "none"`);
  F(37, "volet ouvert par-dessus le tableau : la grille ne bouge pas, le volet porte une ombre", flottant && grilleDessus === grilleRepos, `grille ${grilleRepos} → ${grilleDessus} px`);
  await deux("volet-par-dessus");
  await trois("mouvement-volet-ancrage", () => cliquer(essai("ancrer-volet")), 140);
  await exiger("volet ancré", `${essai("volet")}?.dataset.ancre === "true"`, 3000);
  await sleep(600);
  const grilleAncre = await e.evaluate(`Math.round(${essai("grille")}.getBoundingClientRect().left)`);
  F(37, "punaise : le volet s'ancre à côté du tableau, qui lui fait la place ; ancrage retenu", grilleAncre >= grilleRepos + 300 && (await e.evaluate(`localStorage.getItem("comparateur-excel.volet.ancre")`)) === "true", `grille ${grilleRepos} → ${grilleAncre} px`);
  await deux("volet-ancre");
  await toucher("e", CTRL | MAJ);
  await exiger("mode épuré", `document.querySelector(".rv")?.dataset.epure === "true"`, 3000);
  await sleep(800);
  const epure = await mesurer();
  await deux("epure");
  await e.mouse("mouseMoved", 800, 1);
  const revele = await e.until(`getComputedStyle(document.querySelector(".rv-haut-barre")).opacity === "1"`, 2000);
  // Souris rendue au bord gauche, hors des cellules : une mini-carte de survol prendrait l'Échap.
  await e.mouse("mouseMoved", 3, 600);
  await sleep(500);
  await toucher("Escape");
  const sorti = await e.until(`document.querySelector(".rv")?.dataset.epure === "false"`, 2000);
  F(37, "mode épuré (Ctrl+Maj+E) : il ne reste que le tableau ; la barre revient au haut de l'écran ; Échap le quitte", epure.haut <= 2 && epure.pied === 0 && !!revele && !!sorti, `${JSON.stringify(epure)} ; barre revenue ${!!revele} ; sorti ${!!sorti}`);
  await sleep(700);
  await palette("ellipse", "action:annotation-ellipse");
  const parPalette = await e.until(`!!document.querySelector(".an-capture.outil-ellipse")`, 2000);
  await toucher("Escape");
  F(37, "palette pour ce qui n'est pas à l'écran : « Poser une ellipse » choisit l'outil, Échap le relâche", !!parPalette && !!(await e.until(`!document.querySelector(".an-capture")`, 2000)));

  // Deuxième tableau : TableauRisques (septembre et août portent le même nom), « + » des onglets du pied.
  await cliquer(`document.querySelector('button[aria-label="Ajouter un tableau"]')`);
  await monter("TableauRisques", null);
  await suivant("pivot");
  await e.click(essai("etape-suivante"));
  await exiger("onglet TableauRisques", `${parTexte('[role="tab"]', "TableauRisques")}?.getAttribute("aria-selected") === "true"`, 15000);
  F(25, "plusieurs tableaux : deux comparaisons en onglets du pied", (await e.evaluate(`document.querySelectorAll('[data-essai="pied-revue"] [role="tab"]').length`)) === 2);

  /* ─────────── Lecture, justification ─────────── */
  await ongletTableau("T_CAT");
  await amener("atl-3.1.1", "CAT");
  const pc = await rect(cellule("atl-3.1.1", "CAT"));
  await e.mouse("mouseMoved", pc.cx - 30, pc.cy);
  await e.mouse("mouseMoved", pc.cx, pc.cy);
  await sleep(250);
  const reticule = await e.evaluate(`[...document.querySelectorAll('.rv-vue .te > style')].map((s) => s.textContent).join("").length > 0`);
  await exiger("mini-carte au survol", `!!${essai("mini-carte")}`, 3000);
  const compacte = await e.evaluate(`(() => { const c = ${essai("mini-carte")}; const t = (n) => c.querySelector('[data-essai="' + n + '"]')?.innerText.replace(/\\s+/g, " ").trim() ?? ""; return { avant: t("carte-avant"), apres: t("carte-apres"), ecart: t("carte-ecart"), deployee: !!c.dataset.deployee, saisie: !!c.querySelector("textarea") }; })()`);
  F(10, "mini-carte compacte au survol : valeur comparée → valeur principale, écart et lecture", !!compacte.avant && !!compacte.apres && /k€/.test(compacte.ecart) && !compacte.deployee && !compacte.saisie, JSON.stringify(compacte));
  F(8, "ligne et colonne survolées (réticule)", reticule);
  await cliquer(cellule("atl-3.1.1", "CAT"));
  await exiger("carte déployée au clic", `!!${essai("mini-carte")}?.dataset.deployee && !!${essai("mini-carte")}.querySelector("textarea")`, 3000);
  await sleep(400);
  await cliquer(`${essai("mini-carte")}.querySelector('textarea')`);
  await e.send("Input.insertText", { text: "Avenant n°2 : réservoir ajouté" });
  await toucher("Enter", CTRL);
  await sleep(900);
  F(10, "carte déployée au clic : commentaire saisi (Ctrl+Entrée), repère sur la cellule", await e.evaluate(`!!${cellule("atl-3.1.1", "CAT")}?.querySelector('.gr-bulle')`));
  await toucher("Escape");
  await amener("atl-1", "Lot");
  const pl = await rect(cellule("atl-1", "Lot"));
  await clicDroit(pl.cx, pl.cy);
  await cliquer(parTexte(".menu-element", "Ajouter un commentaire"));
  await exiger("saisie depuis le clic droit", `document.activeElement?.tagName === "TEXTAREA"`, 3000);
  await e.send("Input.insertText", { text: "Libellé conforme au marché" });
  await toucher("Enter", CTRL);
  await sleep(900);
  F(11, "clic droit sur une cellule sans écart : commentaire posé", await e.evaluate(`!!${cellule("atl-1", "Lot")}?.querySelector('.gr-bulle')`));
  await toucher("Escape");
  await eloigner();

  // Confort de lecture : zoom (pied), recherche (loupe de la barre), écarts seulement (carte « Affichage »).
  await cliquer(`document.querySelector('[data-essai="pied-grille"] [aria-label="Agrandir le zoom"]')`);
  const zoom = await e.evaluate(`${essai("zoom")}.textContent`);
  await cliquer(essai("zoom"));
  await cliquer(essai("loupe"));
  await exiger("loupe déployée", `!!document.querySelector('[data-essai="recherche-grille"] input')`, 3000);
  await cliquer(`document.querySelector('[data-essai="recherche-grille"] input')`);
  await e.send("Input.insertText", { text: "ATL-3.1" });
  const compteur = await exiger("compteur de recherche", `/\\d+ sur \\d+/.test(document.querySelector(".gr-compte")?.textContent ?? "") && document.querySelector(".gr-compte").textContent`, 3000);
  await toucher("Escape");
  await flou();
  // Toutes les lignes de T_CAT ont un écart face à août : la vue « écarts seulement » s'éprouve sur TableauRisques.
  await ongletTableau("TableauRisques");
  const hauteur = () => e.evaluate(`parseFloat(document.querySelector('.rv-vue .te-contenu').style.height)`);
  const lignesAvant = await hauteur();
  await basculer("Écarts seulement");
  await sleep(600);
  const lignesApres = await hauteur();
  await basculer("Écarts seulement");
  await sleep(500);
  await ongletTableau("T_CAT");
  F(8, "zoom du pied, recherche de la loupe avec compteur, « écarts seulement » de la carte « Affichage »", zoom.includes("110") && lignesApres < lignesAvant, `${zoom} ; ${compteur} ; hauteur du tableau ${lignesAvant} → ${lignesApres} px`);

  // Volet ancré : un clic amène à la cellule ; statut et cause ; jauge ; repli en rail ; seuil de matérialité.
  const jauge0 = (await bilan()).justifies;
  const engage = await ecartDuVolet("ATL-1", "atl-1", "Engagé");
  await cliquer(`${engage}.querySelector(".vl-tete")`);
  await exiger("détail de l'écart", `!!${essai("detail-ecart")}`, 3000);
  await sleep(700);
  const visee = await e.evaluate(`(() => { const id = document.querySelector('.rv-vue .te-defilement').getAttribute('aria-activedescendant'); const c = id && document.getElementById(id); return c ? c.dataset.cle + " · " + c.dataset.colonne : null; })()`);
  F(12, "volet des écarts (ancré) : un clic sur l'écart amène à la cellule et le déplie", visee === "atl-1 · Engagé", visee);
  await choisirDansListe(`document.getElementById([...document.querySelectorAll('[data-essai="detail-ecart"] label')].find((x) => x.textContent.trim().startsWith("Cause")).htmlFor)`, "Prix");
  await cliquer(parTexte(`[data-essai="detail-ecart"] [role="radio"]`, "Justifié"));
  await sleep(700);
  const jauge1 = (await bilan()).justifies;
  const statut = await e.evaluate(`${engage}?.dataset.statut`);
  F(18, "cause « Prix » et statut « Justifié » posés sur l'écart", statut === "justifie", statut);
  F(19, "jauge des écarts justifiés (barre) : elle avance", jauge1 === jauge0 + 1, `${jauge0} → ${jauge1} sur ${(await bilan()).significatifs}`);
  await toucher("Escape");
  await viderRechercheVolet();
  await cliquer(essai("replier-volet"));
  const replie = await e.until(`${essai("volet")}?.dataset.replie === "true"`, 2000);
  await cliquer(essai("deplier-volet"));
  await e.until(`${essai("volet")}?.dataset.replie === "false"`, 2000);
  F(12, "volet refermé en rail, puis rouvert", !!replie);
  // L'en-tête de CAT amené à l'écran : un clic droit hors de la vue tomberait sur une autre colonne.
  await amener("atl-1", "CAT");
  const enTete = await rect(`document.querySelector('.rv-vue [data-entete="CAT"]')`);
  await clicDroit(enTete.cx, enTete.cy);
  await cliquer(parTexte(".menu-element", "Réglages de la colonne"));
  await exiger("réglages de CAT", `!!${essai("reglages-colonne")}`, 3000);
  await sleep(400);
  await cliquer(`[...${essai("reglages-colonne")}.querySelectorAll('.champ')].find((c) => c.innerText.includes("Seuil en valeur")).querySelector("input")`);
  await e.send("Input.insertText", { text: "5" });
  await toucher("Tab");
  await sleep(800);
  const seuilSaisi = await e.evaluate(`[...${essai("reglages-colonne")}.querySelectorAll('.champ')].find((c) => c.innerText.includes("Seuil en valeur")).querySelector("input").value`);
  await capture("reglages-seuil");
  await toucher("Escape");
  // Un écart de CAT sous 5 k€ et un au-dessus, lus dans le volet : le premier est atténué, le second garde sa marque.
  await ecartDuVolet("CAT", "", "CAT");
  const ecartsCat = await e.evaluate(`[...document.querySelectorAll('[data-essai="ecart-volet"][data-colonne="CAT"]')].map((x) => ({ cle: x.dataset.cle, delta: Math.abs(Number(x.dataset.delta)) }))`);
  await viderRechercheVolet();
  const petit = ecartsCat.find((x) => x.delta > 0 && x.delta < 5), grand = ecartsCat.find((x) => x.delta >= 5);
  await amener(petit.cle, "CAT");
  const faible = await e.until(`!!${cellule(petit.cle, "CAT")}?.classList.contains("faible")`, 3000);
  await amener(grand.cle, "CAT");
  const fort = await e.evaluate(`!${cellule(grand.cle, "CAT")}?.classList.contains("faible")`);
  F(17, "seuil de matérialité de 5 k€ sur CAT : écart sous le seuil atténué, écart au-dessus gardé", !!faible && fort, `seuil saisi « ${seuilSaisi} » ; ${petit.cle} (${petit.delta.toFixed(1)}) ; ${grand.cle} (${grand.delta.toFixed(1)})`);
  await sleep(300);

  // Fonctions de tableur : sélection de cellules, copie, barre d'état du pied, filtre.
  await amener("atl-1", "Budget initial");
  await e.send("Browser.grantPermissions", { permissions: ["clipboardReadWrite", "clipboardSanitizedWrite"] });
  await cliquer(cellule("atl-1", "Budget initial"));
  await toucher("Escape");
  await cliquer(cellule("atl-1.2", "Coût validé"), MAJ);
  await toucher("Escape");
  const barreEtat = await e.until(`document.querySelector('[data-essai="stats-selection"]')?.innerText ?? ""`, 3000) ?? "";
  await e.evaluate(`document.querySelector('.rv-vue .te-defilement').focus()`);
  await toucher("c", CTRL);
  await sleep(400);
  const copie = await e.evaluate(`navigator.clipboard.readText()`);
  F(35, "sélection d'une plage (Maj+clic), barre d'état du pied (somme, moyenne, nombre), copie Ctrl+C", /Somme/.test(barreEtat) && copie.includes("\t"), `${barreEtat.replace(/\s+/g, " ").slice(0, 90)} ; ${JSON.stringify(copie.slice(0, 40))}`);
  const responsable = await rect(`document.querySelector('.rv-vue [data-entete="Responsable"]')`);
  await clicDroit(responsable.cx, responsable.cy);
  const filtrer = await e.evaluate(`!!${parTexte(".menu-element", "Trier et filtrer")}`);
  await cliquer(parTexte(".menu-element", "Trier et filtrer"));
  await exiger("fenêtre de filtre", `!!document.querySelector('.te-filtre, [class*="filtre"] input[type="checkbox"], [role="dialog"] [role="checkbox"]')`, 3000);
  await toucher("Escape");
  F(35, "tri et filtre par colonne (menu de l'en-tête)", filtrer);

  /* ─────────── Annotations ─────────── */
  const notes = await annoter();

  /* ─────────── Palette, raccourcis, préférences ─────────── */
  await flou();
  await toucher("k", CTRL);
  await exiger("palette ouverte", `document.activeElement?.getAttribute("role") === "combobox"`, 3000);
  await e.send("Input.insertText", { text: "risq" });
  await sleep(500);
  await capture("palette");
  const enTetePalette = await e.evaluate(`document.querySelector('[data-essai="palette-commandes"] [role="option"][aria-selected="true"]')?.innerText.replace(/\\s+/g, " ") ?? ""`);
  await toucher("Enter");
  await e.until(`!${essai("palette-commandes")}`, 3000);
  F(30, "palette de commandes (Ctrl+K) : « risq » puis Entrée amène au tableau des risques", !!(await e.until(`${parTexte('[data-essai="pied-revue"] [role="tab"]', "Risques")}?.getAttribute("aria-selected") === "true"`, 3000)), enTetePalette);
  await flou();
  await toucher("?");
  const feuille = await e.until(`!!${essai("raccourcis")}`, 3000);
  const lignesFeuille = await e.evaluate(`${essai("raccourcis")}?.innerText ?? ""`);
  await capture("raccourcis");
  await toucher("Escape");
  await ongletTableau("T_CAT");
  await e.evaluate(`document.querySelector('.rv-vue .te-defilement').focus()`);
  await toucher("Home", CTRL);
  await toucher("F7");
  const f7 = await e.until(`!!${essai("mini-carte")}`, 3000);
  await toucher("Escape");
  F(32, "clavier : feuille des raccourcis (?) avec les touches des annotations et du mode épuré, F7 atteint l'écart suivant et ouvre sa carte", !!feuille && !!f7 && /mode épuré/i.test(lignesFeuille) && /zone de texte, rectangle, ellipse, flèche/i.test(lignesFeuille), `feuille ${!!feuille} ; F7 ${!!f7}`);
  await menuPlus("Habillage");
  await e.until(`document.documentElement.dataset.habillage === "clair"`, 3000);
  await sleep(600);
  F(34, "habillage (menu « ⋯ ») retenu dans les préférences", (await e.evaluate(`localStorage.getItem("comparateur-excel.habillage")`)) === "clair");
  await menuPlus("Habillage");
  await e.until(`document.documentElement.dataset.habillage === "sombre"`, 3000);
  await sleep(600);
  F(34, "repères d'Excel masqués par défaut (préférence grille.reperes), rendus par la carte « Affichage »", (await e.evaluate(`!document.querySelector('.rv-vue .te-lettre')`)) && (await (async () => { await basculer("Repères d'Excel"); const vus = await e.evaluate(`!!document.querySelector('.rv-vue .te-lettre')`); await basculer("Repères d'Excel"); return vus; })()));

  /* ─────────── Synthèse ─────────── */
  await vue("Synthèse");
  await exiger("synthèse", `!!${essai("synthese")}`, 5000);
  await sleep(700);
  const poser = async (sorte, x, y) => {
    if (!(await e.evaluate(`!!document.querySelector('[data-essai="carte-ajout"]')`))) await cliquer(essai("ajouter-widget"));
    await exiger("carte « Ajouter »", `!!document.querySelector('[data-essai="carte-ajout"] .sy-tuile[data-sorte="${sorte}"]')`, 3000);
    await sleep(300);
    const t = await rect(`document.querySelector('[data-essai="carte-ajout"] .sy-tuile[data-sorte="${sorte}"]')`);
    const p = await rect(essai("page"));
    await glisser({ x: t.cx, y: t.cy }, { x: p.x + x, y: p.y + y }, 18);
    await sleep(900);
  };
  await poser("indicateur", 150, 120);
  await poser("pont", 640, 220);
  const widgets = await e.evaluate(`[...document.querySelectorAll(".sy-cadre")].map((c) => c.dataset.sorte)`);
  F(21, "canevas de widgets : deux widgets glissés depuis la carte « Ajouter » de la barre", widgets.length === 2, widgets.join(", "));
  F(22, "widgets de contenu : indicateur et pont rendus avec des valeurs", (await e.evaluate(`[...document.querySelectorAll(".sy-cadre")].every((c) => /\\d/.test(c.innerText))`)), (await e.evaluate(`document.querySelector(".sy-cadre").innerText.replace(/\\s+/g, " ").slice(0, 80)`)));
  await eloigner();
  await deux("synthese");
  await vue("Tableau");
  await exiger("retour au tableau", `!!${essai("grille")}`, 5000);
  await sleep(600);

  /* ─────────── Mouvement ─────────── */
  await trois("mouvement-volet-fermeture", () => cliquer(essai("replier-volet")), 140);
  await cliquer(essai("deplier-volet"));
  await sleep(700);
  await e.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await outil("ellipse");
  await amener("atl-1", "Budget initial");
  const c9 = await rect(cellule("atl-1", "Budget initial"));
  const reduite = await tracerEntre({ x: c9.x + 4, y: c9.y + 2 }, { x: c9.x + 90, y: c9.y + 30 });
  const transformation = await e.evaluate(`getComputedStyle(${annotation(reduite)}).transform`);
  await capture("reduit-annotation");
  await cliquer(annotation(reduite));
  await toucher("Delete");
  await e.send("Emulation.setEmulatedMedia", { features: [] });
  F(36, "mouvement réduit : l'annotation est posée sans échelle animée", transformation === "none" || transformation === "matrix(1, 0, 0, 1, 0, 0)", transformation);
  F(36, "transitions captées pendant l'animation (naissance, sélection, suppression d'une annotation, volet par-dessus, ancrage, fermeture)", (await readdir(captures)).filter((n) => n.startsWith("mouvement-")).length >= 18);

  /* ─────────── Enregistrement, réouverture ─────────── */
  await flou();
  await toucher("s", CTRL);
  await exiger("replis sans droit d'écriture", `!!${essai("replis")}`, 6000);
  await e.downloads(telechargements);
  await e.click(essai("telecharger-classeur"));
  const recu = await fichierRecu((n) => n === NOMS["09"]);
  const verification = recu ? verifierExcel(`${telechargements}\\${recu}`) : { erreur: "classeur non téléchargé" };
  F(13, "classeur 09 complété : sain dans Excel (verifier-excel.ps1), onglets Revue et Revue_Param", verification.repare === false && !verification.erreur && verification.onglets?.some((o) => o.nom === "Revue") && verification.onglets?.some((o) => o.nom === "Revue_Param"), JSON.stringify({ repare: verification.repare, erreur: verification.erreur, onglets: verification.onglets?.map((o) => `${o.nom}:${o.visibilite}`) }));
  await copyFile(`${telechargements}\\${NOMS["09"]}`, `${dossier}\\${NOMS["09"]}`);
  await utimes(`${dossier}\\${NOMS["09"]}`, new Date(DATES["09"]), new Date(DATES["09"]));
  await recharger();
  await exiger("page rechargée", `document.querySelectorAll('[data-essai="classeurs"] .ec-option').length === 3`, 15000);
  await e.click(option('[data-essai="classeurs"]', NOMS["09"]));
  await exiger("revue proposée", `!!${essai("ouvrir-revue")}`, 8000);
  await e.click(essai("ouvrir-revue"));
  await exiger("revue rouverte", `!!${essai("grille")} && !${essai("chargement")}`, 20000);
  await ongletTableau("T_CAT");
  await amener("atl-2.1", "Engagé");
  const rouverte = { onglets: await e.evaluate(`document.querySelectorAll('[data-essai="pied-revue"] [role="tab"]').length`), annotations: (await annotations()).length, texte: await e.evaluate(`!!${parTexte(".rv-vue [data-annotation]", "Avenant n°2")}`), etat: await e.evaluate(`${essai("etat-enregistrement")}.dataset.etat`) };
  await amener("atl-3.1.1", "CAT");
  rouverte.commentaire = await e.evaluate(`!!${cellule("atl-3.1.1", "CAT")}?.querySelector('.gr-bulle')`);
  await amener(petit.cle, "CAT");
  rouverte.seuil = !!(await e.until(`!!${cellule(petit.cle, "CAT")}?.classList.contains("faible")`, 3000));
  await vue("Synthèse");
  await exiger("synthèse rouverte", `!!${essai("synthese")}`, 5000);
  rouverte.widgets = await e.until(`document.querySelectorAll(".sy-cadre").length`, 3000);
  await vue("Tableau");
  await exiger("retour au tableau", `!!${essai("grille")}`, 5000);
  F(13, "revue rouverte depuis le classeur : deux tableaux, commentaires, seuil, widgets, annotations, état « enregistrée »", rouverte.onglets === 2 && rouverte.annotations === notes.nombre && rouverte.texte && rouverte.commentaire && rouverte.seuil && rouverte.widgets === 2 && rouverte.etat === "propre", JSON.stringify(rouverte));
  F(23, "annotations gardées dans la revue et rendues à la réouverture", rouverte.annotations === notes.nombre && rouverte.texte);

  /* ─────────── Présentation ─────────── */
  await sleep(500);
  await eloigner();
  await cliquer(essai("presenter"));
  await exiger("présentation", `!!${essai("ouverture-presentation")}`, 5000);
  await e.click(parTexte('[data-essai="ouverture-presentation"] [role="radio"]', "Tous"));
  await e.evaluate(`document.activeElement.blur(); document.querySelector('[data-essai="presentation"]').focus()`);
  await toucher("ArrowRight");
  if (await e.until(`!!${essai("pas-synthese")}`, 1200)) await toucher("ArrowRight");
  await exiger("premier écart présenté", `!!${essai("halo")} && !!${essai("carte")}`, 5000);
  await sleep(900);
  await toucher("ArrowRight");
  await sleep(900);
  const pas = await e.evaluate(`${essai("rang")}?.textContent ?? ""`);
  const enPresentation = await e.evaluate(`({ formes: document.querySelectorAll('.rv-vue [data-annotation]').length, editables: document.querySelectorAll('.rv-vue [data-annotation][tabindex="0"]').length, capture: !!document.querySelector(".an-capture") })`);
  await capture("presentation-pas");
  F(24, "mode présentation : écart par écart au clavier, cellule mise en lumière, carte", /2/.test(pas), pas);
  F(23, "annotations visibles en présentation, sans édition", enPresentation.formes === notes.nombre && enPresentation.editables === 0 && !enPresentation.capture, JSON.stringify(enPresentation));
  // Un pas voisin des annotations (G, recherche, Entrée) : elles se voient sous le voile, la cellule dans le halo.
  await toucher("g");
  await exiger("liste des pas", `!!${essai("liste-pas")}`, 3000);
  await e.send("Input.insertText", { text: "ATL-2.1.1" });
  await sleep(400);
  await toucher("Enter");
  await e.until(`!${essai("liste-pas")}`, 3000);
  await sleep(1200);
  await deux("presentation-annotations");
  await toucher("Escape");
  await toucher("Escape");
  await e.until(`!${essai("presentation")}`, 3000);
  await sleep(500);

  await e.send("Browser.grantPermissions", { permissions: ["clipboardReadWrite", "clipboardSanitizedWrite"] });
  await palette("classeur des écarts", "export:classeur");
  const ecarts = await fichierRecu((n) => n.includes("écarts") && n.endsWith(".xlsx"));
  const verifEcarts = ecarts ? verifierExcel(`${telechargements}\\${ecarts}`) : { erreur: "absent" };
  F(27, "export Excel des écarts et commentaires : classeur à part, sain dans Excel", verifEcarts.repare === false && !verifEcarts.erreur, `${ecarts} ; ${JSON.stringify(verifEcarts.tableaux ?? verifEcarts.erreur)}`);
  await palette("compte rendu", "export:compte-rendu");
  const md = await fichierRecu((n) => n.endsWith(".md"));
  const contenu = md ? await readFile(`${telechargements}\\${md}`, "utf8") : "";
  F(28, "compte rendu Markdown : écarts justifiés et commentaires", contenu.includes("Avenant n°2") && contenu.includes("#"), `${md}, ${contenu.length} caractères`);
  await palette("image de la vue", "export:image");
  const png = await fichierRecu((n) => n.endsWith(".png"));
  F(29, "image de la vue (PNG) pour une diapositive", !!png && (await stat(`${telechargements}\\${png}`)).size > 10000, png ?? "absente");
  await palette("page figée", "export:page-figee");
  const figee = await fichierRecu((n) => n.endsWith(".html"), 60000);
  F(26, "page figée : un fichier HTML autonome téléchargé", !!figee, figee ?? "absente");

  /* ─────────── Version suivante sur le classeur 10 ─────────── */
  await cliquer(essai("accueil"));
  await exiger("accueil", `document.querySelectorAll('[data-essai="classeurs"] .ec-option').length >= 3`, 8000);
  await transition();
  await e.click(option('[data-essai="classeurs"]', NOMS["10"]));
  await exiger("classeur 10 lu", `!!${essai("reprendre-revue")}`, 8000);
  await e.click(essai("reprendre-revue"));
  await exiger("revue de septembre proposée", `!!(${option('[data-essai="reprise"]', NOMS["09"])})`, 8000);
  await e.click(parTexte('[data-essai="reprise"] button', "Reprendre cette revue"));
  await exiger("montage de la version suivante", `!!${essai("etape-tableau")}`, 8000);
  await transition();
  await suivant("version");
  await suivant("colonnes");
  // Octobre n'a plus les colonnes de septembre : « Pilote du lot » sans pendant, avertie, associée à la main face à chaque version.
  const ligne = (colonne) => `document.querySelector('[data-essai="correspondance"] [data-colonne="${colonne}"]')`;
  const alertes = [];
  for (const paire of ["T_CAT · Septembre 2026", "T_CAT · Août 2026"]) {
    await cliquer(parTexte('[role="radio"]', paire));
    await sleep(400);
    alertes.push(await e.evaluate(`${ligne("Pilote du lot")}.classList.contains("alerte") && ${ligne("Marge")}.classList.contains("alerte")`));
    await choisirDansListe(`${ligne("Pilote du lot")}.querySelector('.liste-declencheur')`, "Responsable");
    alertes.push((await e.evaluate(`${ligne("Pilote du lot")}.dataset.confiance`)) === "manuelle");
  }
  F(4, "colonne sans pendant avertie (Pilote du lot, Marge), association manuelle face à septembre et à août", alertes.every(Boolean), alertes.join(", "));
  await suivant("pivot");
  await e.click(essai("etape-suivante"));
  await exiger("revue d'octobre ouverte", `!!${essai("grille")} && !${essai("chargement")}`, 20000);
  const versions = await e.evaluate(`${essai("versions")}?.dataset.versions ?? ""`);
  F(15, "plusieurs versions : octobre principal, septembre et août comparées", versions.includes("Septembre 2026") && versions.includes("Août 2026"), versions);
  await ongletTableau("T_CAT");
  const marques = await e.evaluate(`({ ecarts: document.querySelectorAll('.rv-vue .gr-ecart').length, ajoutee: !!document.querySelector('.rv-vue .te-l[data-ton="ajoutee"]'), supprimee: !!document.querySelector('.rv-vue .te-l[data-ton="supprimee"]'), coins: document.querySelectorAll('.rv-vue .gr-coin').length })`);
  F(9, "marqueurs (octobre face à septembre) : cellules modifiées (coin), lignes ajoutées et supprimées à leur place", marques.ecarts > 0 && marques.coins > 0 && marques.ajoutee && marques.supprimee, JSON.stringify(marques));
  const b109 = await bilan();
  const t = (i) => attendu.comparaisons[i].tableaux[0];
  await afficherVersion("Août 2026");
  const b108 = await bilan();
  F(14, "bilans de T_CAT conformes à attendu.json : 10 / 09 et 10 / 08", b109?.cellules === t(0).nombreCellules && b108?.cellules === t(1).nombreCellules && b109.ajoutees === t(0).lignes.ajoutees.length && b108.supprimees === t(1).lignes.supprimees.length, `${JSON.stringify(b109)} ; ${JSON.stringify(b108)}`);
  await afficherVersion("Septembre 2026");
  await amener("atl-3.1.1", "CAT");
  const pf = await rect(cellule("atl-3.1.1", "CAT"));
  await e.mouse("mouseMoved", pf.cx - 20, pf.cy);
  await e.mouse("mouseMoved", pf.cx, pf.cy);
  await exiger("carte de survol", `!!${essai("mini-carte")}`, 3000);
  await sleep(300);
  await cliquer(cellule("atl-3.1.1", "CAT"));
  await exiger("carte épinglée et déployée", `!!${essai("mini-carte")}?.dataset.deployee`, 3000);
  await sleep(400);
  const avantFleche = await e.evaluate(`${essai("mini-carte")}.querySelector('[data-essai="carte-version"]')?.innerText ?? ""`);
  await cliquer(`${essai("mini-carte")}.querySelector('[aria-label="Version précédente"]')`);
  await sleep(500);
  const apresFleche = await e.evaluate(`${essai("mini-carte")}.querySelector('[data-essai="carte-version"]')?.innerText ?? ""`);
  F(15, "flèches de la mini-carte : de septembre à août", avantFleche.includes("Septembre") && apresFleche.includes("Août"), `${avantFleche} → ${apresFleche}`);
  await toucher("Escape");
  await eloigner();
  const cuves = await ecartDuVolet("ATL-3.1.1", "atl-3.1.1", "CAT");
  await cliquer(`${cuves}.querySelector(".vl-tete")`);
  await exiger("détail de l'écart", `!!${essai("detail-ecart")}`, 3000);
  await sleep(600);
  const historique = await e.evaluate(`${essai("detail-ecart")}.innerText.replace(/\\s+/g, " ")`);
  F(16, "historique de la cellule : valeurs des trois versions et commentaire de la revue de septembre", historique.includes("Avenant n°2") && historique.includes("Août 2026"), historique.slice(0, 160));
  F(12, "processus, version suivante : commentaires de la revue précédente retrouvés dans l'historique des cellules", historique.includes("Avenant n°2"));
  await toucher("Escape");
  await viderRechercheVolet();

  // T_Risques d'octobre : TableauRisques en septembre et en août, choisi dans la liste pour chaque version.
  await cliquer(`document.querySelector('button[aria-label="Ajouter un tableau"]')`);
  await exiger("étape du tableau", `!!${essai("etape-tableau")}`);
  await transition();
  await e.click(option('[data-essai="tableaux-principal"]', "T_Risques"));
  await suivant("version");
  for (const paire of ["T_Risques · Septembre 2026", "T_Risques · Août 2026"]) {
    if (await e.evaluate(`!!${parTexte('[role="radio"]', paire)}`)) await cliquer(parTexte('[role="radio"]', paire));
    await exiger(`liste des tableaux comparés (${paire})`, `!!${essai("tableaux-compares")}`, 4000);
    await e.click(option('[data-essai="tableaux-compares"]', "TableauRisques"));
    await sleep(300);
  }
  await suivant("colonnes");
  await suivant("pivot");
  await e.click(essai("etape-suivante"));
  await exiger("onglet T_Risques", `${parTexte('[role="tab"]', "T_Risques")}?.getAttribute("aria-selected") === "true"`, 15000);
  F(3, "le nom diffère (T_Risques, TableauRisques) : la liste des tableaux est proposée, le tableau choisi", true);
  await sleep(600);
  const brisques = await bilan();
  F(14, "bilan de T_Risques 10 / 09 conforme à attendu.json", brisques?.cellules === attendu.comparaisons[0].tableaux[1].nombreCellules && brisques.ajoutees === 4, JSON.stringify(brisques));

  // Annotation sur une ligne supprimée face à septembre (R-017, 2e occurrence) : face à août, la ligne n'existe pas, l'annotation est listée sans ancre dans la carte « Annoter ».
  await ongletTableau("T_Risques");
  await amener("r-017#2", "Statut");
  await outil("rectangle");
  const cr = await rect(cellule("r-017#2", "Statut"));
  const orpheline = await tracerEntre({ x: cr.x + 3, y: cr.y + 3 }, { x: cr.x + cr.l - 3, y: cr.y + cr.h - 3 });
  await eloigner();
  await afficherVersion("Août 2026");
  await cliquer(essai("outil-annoter"));
  const listee = await e.until(`${essai("carte-annoter")}?.querySelector('[data-essai="liste-sans-ancre"]')?.innerText ?? ""`, 3000);
  await deux("sans-ancre");
  await cliquer(`${essai("liste-sans-ancre")}.querySelector('button[aria-label^="Supprimer"]')`);
  await sleep(600);
  const resteListee = await e.evaluate(`!!${essai("liste-sans-ancre")}`);
  await fermerCartes();
  F(23, "ligne absente de la version affichée : annotation listée « sans ancre » dans la carte « Annoter », supprimable", !!listee && !resteListee && !(await e.evaluate(`!!${annotation(orpheline)}`)), (listee || "").replace(/\s+/g, " ").slice(0, 120));
  await eloigner();
} catch (erreur) {
  F("---", "scénario interrompu", false, erreur.message);
}

/* ─────────── Page figée dans un Edge neuf, sans option d'accès aux fichiers ─────────── */
const erreursApplication = e.errors.filter((m) => !m.includes("/dist/Exemple/"));
veille?.close();
await e.close();
let figeeOuverte = false;
try {
  const figee = (await readdir(telechargements)).find((n) => n.endsWith(".html"));
  if (!figee) throw new Error("page figée absente");
  figeeOuverte = true;
  e = await launch({ port: PORT, profile: `${atelier}\\profil-figee`, width: 1600, height: 1000 });
  await e.goto(url(`${telechargements}\\${figee}`));
  await e.evaluate(VUES);
  await e.goto(url(`${telechargements}\\${figee}`));
  await exiger("page figée affichée", `!!document.querySelector(".rv-barre") && document.querySelectorAll('.rv-vue [data-cle][data-colonne]').length > 20`, 20000);
  await ongletTableau("T_CAT");
  await amener("atl-2.1", "Engagé");
  await cliquer(essai("outil-annoter"));
  await exiger("carte « Annoter » en lecture seule", `!!${essai("carte-annoter")}`, 3000);
  const lecture = await e.evaluate(`({ etat: ${essai("etat-enregistrement")}?.dataset.etat, enregistrer: ${essai("etat-enregistrement")}?.disabled, annotations: document.querySelectorAll('.rv-vue [data-annotation]').length, outils: document.querySelectorAll('[data-essai="carte-annoter"] [data-outil]').length, editables: document.querySelectorAll('.rv-vue [data-annotation][tabindex="0"]').length })`);
  await fermerCartes();
  await eloigner();
  await deux("figee-annotations");
  F(26, "page figée rouverte sans l'outil : lecture seule (« Lecture seule » à la place d'Enregistrer)", lecture.etat === "figee" && lecture.enregistrer === true, JSON.stringify(lecture));
  F(23, "annotations visibles dans la page figée, sans outils d'édition", lecture.annotations >= 3 && lecture.outils === 0 && lecture.editables === 0, JSON.stringify(lecture));
  const erreursFigee = e.errors.filter((m) => !m.includes("/dist/Exemple/"));
  if (erreursFigee.length) erreursApplication.push(...erreursFigee);
  await e.close();
} catch (erreur) {
  F(26, "page figée rouverte", false, erreur.message);
  if (figeeOuverte) await e.close();
}

/* ─────────── Lanceur réel (H17) ─────────── */
try {
  // Copie de l'outil livrable dans l'atelier : le lanceur se situe par son propre dossier ; profil et port d'essai par variables d'environnement.
  const outilEssai = `${atelier}\\outil`;
  await rm(outilEssai, { recursive: true, force: true });
  await mkdir(`${outilEssai}\\Exemple`, { recursive: true });
  await copyFile(`${projet}\\Lancer Comparateur Excel.vbs`, `${outilEssai}\\Lancer Comparateur Excel.vbs`);
  await copyFile(`${atelier}\\dist\\index.html`, `${outilEssai}\\Comparateur Excel.html`);
  for (const nom of Object.values(NOMS)) await copyFile(`${projet}\\essais\\jeu-essai\\${nom}`, `${outilEssai}\\Exemple\\${nom}`);
  const profilEssai = `${atelier}\\profil-lanceur`;
  await rm(profilEssai, { recursive: true, force: true });
  const avant = new Set(execFileSync("powershell", ["-NoProfile", "-Command", "(Get-Process msedge -ErrorAction SilentlyContinue).Id -join ','"], { encoding: "utf8" }).trim().split(",").filter(Boolean));
  spawn("wscript.exe", [`${outilEssai}\\Lancer Comparateur Excel.vbs`], { env: { ...process.env, COMPARATEUR_ESSAI_PROFIL: profilEssai, COMPARATEUR_ESSAI_PORT: String(PORT + 100) }, detached: true, stdio: "ignore" }).unref();
  let cibles = null;
  for (let i = 0; i < 60 && !cibles; i++) { try { cibles = await (await fetch(`http://127.0.0.1:${PORT + 100}/json`)).json(); } catch { await sleep(250); } }
  if (!cibles) throw new Error("la fenêtre lancée ne répond pas sur le port d'essai");
  const cible = cibles.find((c) => c.type === "page" && c.url.includes("Comparateur%20Excel.html"));
  const ws = new WebSocket(cible.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let n = 0;
  const attente = new Map();
  ws.onmessage = (m) => { const msg = JSON.parse(m.data); attente.get(msg.id)?.(msg.result?.result?.value); };
  const evaluer = (expression) => new Promise((resolve) => { const id = ++n; attente.set(id, resolve); ws.send(JSON.stringify({ id, method: "Runtime.evaluate", params: { expression, awaitPromise: true, returnByValue: true } })); });
  let liste = null;
  for (let i = 0; i < 40 && !liste; i++) {
    liste = await evaluer(`(async () => { try { const r = await fetch(${texte(url(`${outilEssai}\\Exemple`) + "/")}); const t = await r.text(); return [...t.matchAll(/addRow\\("([^"]+)"/g)].map((x) => x[1]).filter((x) => x.endsWith(".xlsx")).join(" | "); } catch (err) { return null; } })()`);
    if (!liste) await sleep(250);
  }
  const lecture = await evaluer(`(async () => { try { await fetch(location.href.replace(/[^/]*$/, "Exemple/")); return true; } catch { return false; } })()`);
  const fenetre = await evaluer(`({ titre: document.title, application: matchMedia("(display-mode: standalone)").matches || window.menubar.visible === false })`);
  ws.close();
  const apres = execFileSync("powershell", ["-NoProfile", "-Command", "(Get-CimInstance Win32_Process -Filter \"Name='msedge.exe'\" | Where-Object { $_.CommandLine -like '*profil-lanceur*' -and $_.CommandLine -notlike '*--type=*' }).ProcessId -join ','"], { encoding: "utf8" }).trim().split(",").filter(Boolean);
  const nouveau = apres.filter((pid) => !avant.has(pid));
  F("H17", "lanceur réel : Edge en fenêtre d'application sur Comparateur Excel.html, profil dédié, lecture par chemin possible, Exemple listé", lecture === true && (liste ?? "").split(" | ").length === 3 && nouveau.length === 1, `${JSON.stringify(fenetre)} ; ${liste} ; processus ${nouveau.join(",")}`);
  // Le processus du navigateur, arrêté par son PID, emmène ses processus de rendu.
  for (const pid of nouveau) execFileSync("taskkill", ["/PID", pid, "/F"]);
  await sleep(2000);
  const restants = execFileSync("powershell", ["-NoProfile", "-Command", "(Get-CimInstance Win32_Process -Filter \"Name='msedge.exe'\" | Where-Object { $_.CommandLine -like '*profil-lanceur*' }).Count"], { encoding: "utf8" }).trim();
  F("H17", "lanceur réel : fenêtre fermée par son PID, aucune autre touchée", restants === "0" || restants === "", `restants ${restants}`);
} catch (erreur) {
  F("H17", "lanceur réel", false, erreur.message);
}
try {
    const bureau = `${atelier}\\bureau-essai`;
  await rm(bureau, { recursive: true, force: true });
  await mkdir(bureau, { recursive: true });
  const installer = () => execFileSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", `${projet}\\installer-raccourci.ps1`, "-Bureau", bureau], { encoding: "utf8" }).trim().split(/\r?\n/)[0];
  const sorties = [installer(), installer()];
  const lien = execFileSync("powershell", ["-NoProfile", "-Command", `$l = (New-Object -ComObject WScript.Shell).CreateShortcut('${bureau}\\Comparateur Excel.lnk'); "$($l.TargetPath)|$($l.Arguments)|$($l.IconLocation)"`], { encoding: "utf8" }).trim();
  F("H17", "raccourci « Comparateur Excel » posé avec son icône vers le lanceur, mis à jour quand on relance", /^Raccourci pos/.test(sorties[0]) && /^Raccourci mis . jour/.test(sorties[1]) && lien.includes("wscript.exe") && lien.includes("Lancer Comparateur Excel.vbs") && lien.includes(".ico"), `${sorties.join(" ; ")} ; ${lien}`);
} catch (erreur) {
  F("H17", "raccourci", false, erreur.message);
}

F("---", "aucune erreur dans les pages", erreursApplication.length === 0, erreursApplication.join(" | "));
const echecs = constats.filter((c) => c.startsWith("ÉCHEC")).length;
const fonctions = new Set(constats.filter((c) => c.startsWith("OK")).map((c) => Number(c.slice(6, 8))).filter((x) => x > 0));
console.log(`${constats.length - echecs} constats OK sur ${constats.length} ; fonctions exercées : ${fonctions.size} sur 37 ; captures : ${captures}`);
process.exitCode = echecs ? 1 : 0;
