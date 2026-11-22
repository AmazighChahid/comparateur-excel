import { execFileSync } from "node:child_process";
import { copyFile, cp, mkdir, readdir, readFile, rename, rm, utimes, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { launch, sleep } from "./cdp.mjs";

const projet = fileURLToPath(new URL("..", import.meta.url)).replace(/\\$/, "");
const atelier = `${process.env.LOCALAPPDATA}\\Temp\\cmpxl-l6`;
const page = `file:///${`${atelier}\\dist\\index.html`.replace(/\\/g, "/").replace(/ /g, "%20")}`;
const dossier = `${atelier}\\essai\\Suivi ATLAS`;
const captures = `${atelier}\\captures`;
const telechargements = `${atelier}\\telechargements`;
const NOMS = { "08": "Suivi coûts projet ATLAS - 2026-08.xlsx", "09": "Suivi coûts projet ATLAS - 2026-09.xlsx", "10": "Suivi coûts projet ATLAS - 2026-10.xlsx" };
// OneDrive réécrit les classeurs et change leur date : les copies prennent les dates du jeu d'essai, dans l'ordre des mois.
const DATES = { "08": "2026-09-04T17:30:00", "09": "2026-10-05T17:30:00", "10": "2026-11-04T17:30:00" };
const attendu = JSON.parse(await readFile(`${projet}\\essais\\jeu-essai\\attendu.json`, "utf8"));
const CODES = { Enter: [13, "Enter", "\r"], " ": [32, "Space", " "], Tab: [9, "Tab"], F5: [116, "F5"], Escape: [27, "Escape"], ArrowDown: [40, "ArrowDown"], ArrowUp: [38, "ArrowUp"], ArrowLeft: [37, "ArrowLeft"], ArrowRight: [39, "ArrowRight"], "?": [188, "Comma", "?"], e: [69, "KeyE"], z: [90, "KeyZ"], y: [89, "KeyY"], s: [83, "KeyS"], k: [75, "KeyK"] };
const ALT = 1, CTRL = 2, MAJ = 8;
const constats = [];

// Jeu d'essai copié deux fois : dossier saisi par son chemin, et « Exemple » voisin de la page (essai sur l'exemple).
await rm(`${atelier}\\essai`, { recursive: true, force: true });
for (const cible of [dossier, `${atelier}\\dist\\Exemple`]) {
  await mkdir(cible, { recursive: true });
  for (const [mois, nom] of Object.entries(NOMS)) {
    await copyFile(`${projet}\\essais\\jeu-essai\\${nom}`, `${cible}\\${nom}`);
    await utimes(`${cible}\\${nom}`, new Date(DATES[mois]), new Date(DATES[mois]));
  }
}
// Revue de démonstration (essais\demonstration.mjs) : « Essayer avec l'exemple » l'ouvre depuis Exemple\Démonstration voisin de la page.
await cp(`${projet}\\essais\\jeu-essai\\Démonstration`, `${atelier}\\dist\\Exemple\\Démonstration`, { recursive: true, preserveTimestamps: true });
for (const d of [captures, telechargements, `${atelier}\\profil`]) await rm(d, { recursive: true, force: true });
await mkdir(captures, { recursive: true });
await mkdir(telechargements, { recursive: true });

const e = await launch({ port: 9346, profile: `${atelier}\\profil`, width: 1600, height: 1000, args: ["--allow-file-access-from-files"] });
const { send, evaluate, until, click, screenshot } = e;


/** Recharge la page et accepte l'avertissement de fermeture ; rend vrai s'il a paru. Le rechargement n'est pas attendu : il reste suspendu tant que l'avertissement est ouvert. */
const recharger = async () => {
  const avant = avertissements;
  void send("Page.reload", { ignoreCache: true });
  const fin = Date.now() + 8000;
  while (Date.now() < fin && avertissements === avant) {
    if (!(await demanderVeille("Page.handleJavaScriptDialog", { accept: true })).error) avertissements++;
    await sleep(150);
  }
  await sleep(500);
  return avertissements > avant;
};

const constater = (libelle, vrai, detail = "") => {
  constats.push(`${vrai ? "OK  " : "ÉCHEC"} ${libelle}${detail !== "" ? ` : ${detail}` : ""}`);
  console.log(constats.at(-1));
};
const reserver = (libelle, _vrai, detail = "") => console.log(`RÉSERVE ${libelle}${detail !== "" ? ` : ${detail}` : ""}`);
const exiger = async (libelle, expression, delai = 8000) => {
  const valeur = await until(expression, delai);
  if (!valeur) {
    await capture(`echec-${constats.length}`);
    constater(libelle, false, `jamais vrai : ${expression}`);
    throw new Error(`Arrêt : ${libelle}`);
  }
  return valeur;
};
const capture = (nom) => screenshot(`${captures}\\${nom}.png`);
/** Même écran en sombre puis en clair (habillage posé directement, la bascule animée est éprouvée à part). */
const deux = async (nom) => {
  await sleep(700);
  await capture(`sombre-${nom}`);
  await evaluate(`document.documentElement.dataset.habillage = "clair"`);
  await sleep(450);
  await capture(`clair-${nom}`);
  await evaluate(`document.documentElement.dataset.habillage = "sombre"`);
  await sleep(150);
};
const essai = (nom) => `document.querySelector('[data-essai="${nom}"]')`;
const texte = (s) => JSON.stringify(s);
/** Élément d'une liste à choix (data-cle) dans un conteneur. */
const option = (conteneur, cle) => `[...document.querySelectorAll('${conteneur} .ec-option')].find((o) => o.dataset.cle === ${texte(cle)})`;
const parTexte = (selecteur, contenu) => `[...document.querySelectorAll('${selecteur}')].find((x) => x.textContent.includes(${texte(contenu)}))`;
const toucher = async (nom, modifiers = 0) => {
  const [code, codeNom, caractere] = CODES[nom];
  const avecTexte = caractere && !(modifiers & CTRL);
  await send("Input.dispatchKeyEvent", { type: avecTexte ? "keyDown" : "rawKeyDown", key: nom, code: codeNom, windowsVirtualKeyCode: code, modifiers, ...(avecTexte ? { text: caractere } : {}) });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: nom, code: codeNom, windowsVirtualKeyCode: code, modifiers });
};
/** Tab jusqu'à ce que l'élément actif réponde à `condition` (expression sur `a`). */
const tabJusqua = async (condition, maximum = 40) => {
  for (let i = 0; i < maximum; i++) {
    if (await evaluate(`(() => { const a = document.activeElement; return !!a && (${condition}); })()`)) return true;
    await toucher("Tab");
    await sleep(60);
  }
  return false;
};
const saisir = async (selecteur, valeur) => {
  await click(`document.querySelector(${texte(selecteur)})`);
  await e.fill(valeur);
};
/** Choisit une option d'une liste déroulante du système d'interface. */
const choisirDansListe = async (declencheur, libelle) => {
  await click(declencheur);
  await exiger(`liste ouverte pour « ${libelle} »`, `!!(${parTexte(".liste-options .option", libelle)})`);
  await click(parTexte(".liste-options .option", libelle));
  await until(`!document.querySelector(".liste-options")`, 2000);
};
const compter = (selecteur) => evaluate(`document.querySelectorAll(${texte(selecteur)}).length`);

/** Trois captures d'une transition de vue (début, milieu, fin), comptées depuis le signal ; prises au plus vite. */
const trois = async (nom, declencher, signal, milieu = 170) => {
  await declencher();
  const limite = Date.now() + 4000;
  while (!(await evaluate(signal))) { if (Date.now() > limite) throw new Error(`${nom} : le signal n'est jamais venu (${signal})`); await sleep(1); }
  const t0 = Date.now();
  const temps = [];
  for (const [suffixe, attente] of [["1-debut", 0], ["2-milieu", milieu], ["3-fin", 900]]) {
    await sleep(Math.max(0, attente - (Date.now() - t0)));
    temps.push(Date.now() - t0);
    const { data } = await send("Page.captureScreenshot", { format: "png", optimizeForSpeed: true });
    await writeFile(`${captures}\\${nom}-${suffixe}.png`, Buffer.from(data, "base64"));
  }
  console.log(`     ${nom} : captures à ${temps.join(", ")} ms du signal`);
};

/** Bilan de la comparaison et de la version affichées (jauge de la barre, tirée des résultats de l'état), face à attendu.json. */
const bilan = async (libelle, tableau) => {
  await transition();
  await exiger(`grille de ${libelle} affichée`, `!!${essai("grille")} && !!${essai("jauge-revue")}`);
  const voulu = { ajoutees: tableau.lignes.ajoutees.length, supprimees: tableau.lignes.supprimees.length, cellules: tableau.nombreCellules };
  const lire = `(() => { const b = ${essai("jauge-revue")}; return { ajoutees: Number(b.dataset.ajoutees), supprimees: Number(b.dataset.supprimees), cellules: Number(b.dataset.cellules) }; })()`;
  await until(`(() => { const l = ${lire}; return l.ajoutees === ${voulu.ajoutees} && l.supprimees === ${voulu.supprimees} && l.cellules === ${voulu.cellules}; })()`, 4000);
  const lu = await evaluate(lire);
  constater(`${libelle} : bilan conforme à attendu.json`, lu.ajoutees === voulu.ajoutees && lu.supprimees === voulu.supprimees && lu.cellules === voulu.cellules, `ajoutées ${lu.ajoutees}/${voulu.ajoutees}, supprimées ${lu.supprimees}/${voulu.supprimees}, cellules ${lu.cellules}/${voulu.cellules}`);
};
const t = (i, j) => attendu.comparaisons[i].tableaux[j];
/** Vrai si un écart du volet porte ce commentaire. */
const commentaire = (contenu) => `[...document.querySelectorAll('[data-essai="ecart-volet"] .vl-extrait')].some((x) => x.textContent.includes(${texte(contenu)}))`;
/** Version comparée affichée, choisie dans le menu du sélecteur des versions. */
const afficherVersion = async (libelle) => {
  await click(essai("versions"));
  await exiger(`menu des versions ouvert (${libelle})`, `!!(${parTexte(".menu-element", `Face à ${libelle}`)})`);
  await click(parTexte(".menu-element", `Face à ${libelle}`));
  await until(`!document.querySelector(".menu")`, 2000);
};
const versionsDeLaRevue = () => evaluate(`${essai("versions")}?.dataset.versions ?? ""`);
const etape = (id) => `!!${essai(`etape-${id}`)}`;
const transition = () => sleep(450);
const suivant = async (id) => { await click(essai("etape-suivante")); await exiger(`étape « ${id} » affichée`, etape(id)); await transition(); };

await e.goto(page);
await evaluate(`localStorage.setItem("comparateur-excel.volet.ancre", "true"); localStorage.setItem("comparateur-excel.aide.visite", "true"); localStorage.setItem("comparateur-excel.aide.astuces", JSON.stringify("clicDroit,versions,glisser")); true`);
// Seconde connexion DevTools, à la page de l'application (Edge a d'autres cibles « page ») : l'avertissement de fermeture (brouillon non enregistré) bloque la page pilotée ; il s'accepte d'ici.
const cibles = await (await fetch("http://127.0.0.1:9346/json")).json();
const veille = new WebSocket(cibles.find((c) => c.type === "page" && c.url.startsWith(page)).webSocketDebuggerUrl);
await new Promise((resolve, reject) => { veille.onopen = resolve; veille.onerror = reject; });
let numeroVeille = 0;
const attentes = new Map();
let avertissements = 0;
veille.onmessage = (message) => {
  const msg = JSON.parse(message.data);
  if (msg.id && attentes.has(msg.id)) attentes.get(msg.id)(msg);
  if (msg.method === "Page.javascriptDialogOpening" && msg.params.type === "beforeunload") {
    avertissements++;
    veille.send(JSON.stringify({ id: 100000 + avertissements, method: "Page.handleJavaScriptDialog", params: { accept: true } }));
  }
};
const demanderVeille = (method, params = {}) => new Promise((resolve) => { const id = ++numeroVeille; attentes.set(id, resolve); veille.send(JSON.stringify({ id, method, params })); });
await demanderVeille("Page.enable");

try {
  // 1. Premier lancement, chemin du dossier saisi
  await exiger("accueil : premier lancement guidé", `!!${essai("ouverture")} && !!document.querySelector(".ac-chemin input")`);
  constater("essai sur l'exemple proposé (Exemple voisin de la page lisible)", !!(await until(`!!${essai("essayer-exemple")}`, 4000)));
  constater("accueil vide (constat 25, ajout) : « Ajouter des classeurs… » ouvre un choix de plusieurs fichiers", await evaluate(`(${essai("ajouter-classeurs")}?.textContent.includes("Ajouter des classeurs") ?? false) && ${essai("champ-ajout")}?.multiple === true`));
  constater("typographie (constat 23) : écran d'ouverture sans espace ordinaire avant « : ; ? ! » ni dans « »", await evaluate(`!/ [:;?!»]|« /.test(document.querySelector(".ac-corps").innerText)`), await evaluate(`(document.querySelector(".ac-corps").innerText.match(/.{0,20}( [:;?!»]|« ).{0,20}/) ?? [""])[0]`));
  await deux("accueil-vide");
  await saisir(".ac-chemin input", `${atelier}\\essai\\Introuvable`);
  await click(essai("ouvrir-chemin"));
  await exiger("chemin introuvable : erreur à l'écran", `!!document.querySelector(".ac-ouverture .encart-erreur")`);
  await deux("accueil-erreur");
  await saisir(".ac-chemin input", dossier);
  await click(essai("ouvrir-chemin"));
  await exiger("dossier ouvert", `document.querySelectorAll('[data-essai="classeurs"] .ec-option').length === 3`);
  const liste = await evaluate(`[...document.querySelectorAll('[data-essai="classeurs"] .ec-option')].map((o) => o.textContent)`);
  constater("pas 1 : trois classeurs de suivi listés avec date et taille, les plus récents d'abord", liste.length === 3 && liste[0].includes("2026-10") && liste[2].includes("2026-08") && liste.every((l) => /\d{4}.*\d{2}:\d{2}.*Ko/.test(l)), liste.join(" | "));
  constater("accueil (constat 24) : mode du dossier en mots du métier (« Accès en lecture seule »)", await evaluate(`${essai("dossier")}.textContent.includes("Accès en lecture seule")`), await evaluate(`${essai("dossier")}.textContent`));
  await deux("accueil-liste");
  // « Changer de dossier » : retour à la saisie (champ vide et actif), dossier quitté proposé en un clic, pas de réouverture d'office
  await click(`document.querySelector('button[aria-label="Changer de dossier"]')`);
  await exiger("changer de dossier : saisie d'un chemin", `!!document.querySelector(".ac-chemin input")`);
  await sleep(1500);
  const saisieVide = await evaluate(`(() => { const c = document.querySelector(".ac-chemin input"); return !!c && c.value === "" && document.activeElement === c && !document.querySelector('[data-essai="classeurs"]'); })()`);
  const reprendre = await evaluate(`${essai("reprendre-dossier")}?.textContent ?? ""`);
  constater("changer de dossier : champ vide et actif, dossier quitté proposé (« Reprendre … »), rien de rouvert d'office", saisieVide && reprendre.includes("Suivi ATLAS"), reprendre);
  await click(essai("reprendre-dossier"));
  await exiger("dossier repris en un clic", `document.querySelectorAll('[data-essai="classeurs"] .ec-option').length === 3`);

  // 2. Classeur 10 : nouvelle revue, T_CAT et son aperçu
  await click(option('[data-essai="classeurs"]', NOMS["10"]));
  if (await until(`!!document.querySelector(".ac-detail-lecture")`, 1500)) await capture("sombre-accueil-chargement");
  await exiger("classeur 10 lu : aucune revue, « Nouvelle revue » proposé", `!!${essai("nouvelle-revue")}`);
  await deux("accueil-classeur");
  await trois("transition-accueil-montage", () => click(essai("nouvelle-revue")), etape("tableau"), 130);
  await exiger("tableaux du classeur 10 listés", `document.querySelectorAll('[data-essai="tableaux-principal"] .ec-option').length === 4`);
  await click(option('[data-essai="tableaux-principal"]', "T_CAT"));
  await exiger("pas 2 : T_CAT choisi, aperçu des 20 premières lignes", `document.querySelectorAll(".mo-apercu tbody tr").length === 20 && document.querySelector(".mo-apercu h3")?.textContent === "T_CAT"`);
  constater("pas 2 : T_CAT choisi, aperçu affiché", true, await evaluate(`document.querySelector(".ec-apercu-pied").textContent`));
  await deux("montage-1-tableau");
  await click(essai("etape-suivante"));
  await sleep(100);
  const capteur = await evaluate(`(() => { const b = ${essai("etape-suivante")}.getBoundingClientRect(); return document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)?.tagName ?? "aucun"; })()`);
  await click(essai("etape-retour"));
  constater("clic 100 ms après le départ d'une transition d'étape : il agit (retour à l'étape « tableau »)", !!(await until(`${etape("tableau")} && !${etape("version")}`, 2000)), `pointeur capté par <${capteur}> pendant la transition, clic rejoué à sa fin`);
  await transition();
  const vt = `document.getAnimations().filter((a) => a.effect?.pseudoElement?.startsWith("::view-transition"))`;
  await click(essai("etape-suivante"));
  const limiteVt = Date.now() + 4000;
  while (!(await evaluate(`(() => { const l = ${vt}; l.forEach((a) => a.pause()); return l.length > 0; })()`))) if (Date.now() > limiteVt) throw new Error("changement d'étape : aucune transition de vue");
  const images = [];
  for (const [i, t] of [0, 60, 120, 180, 240].entries()) {
    images.push(await evaluate(`(() => { const l = ${vt}; l.forEach((a) => { a.currentTime = ${t}; }); const noms = [...new Set(l.map((a) => a.effect.pseudoElement.match(/\\((.+)\\)/)[1]))].filter((n) => n !== "root"); const o = (p) => Math.round(Number(getComputedStyle(document.documentElement, p).opacity) * 100) / 100; return { t: ${t}, couches: noms.map((n) => ({ nom: n, ancien: o("::view-transition-old(" + n + ")"), nouveau: o("::view-transition-new(" + n + ")") })) }; })()`));
    const { data } = await send("Page.captureScreenshot", { format: "png" });
    await writeFile(`${captures}\\etape-cinq-${i + 1}.png`, Buffer.from(data, "base64"));
  }
  await evaluate(`${vt}.forEach((a) => a.play())`);
  const double = (image) => Math.max(0, ...image.couches.map((c) => Math.min(c.ancien, c.nouveau)));
  constater("changement d'étape, image du milieu (120 ms) : une seule couche lisible", double(images[2]) <= 0.1 && images[2].couches.some((c) => c.nom === "ecran" && c.nouveau >= 0.3), JSON.stringify(images[2].couches));
  constater("changement d'étape, cinq images : jamais deux couches lisibles", images.every((image) => double(image) <= 0.1), images.map((image) => `${image.t} ms : ${image.couches.map((c) => `${c.nom} ${c.ancien}/${c.nouveau}`).join(", ")}`).join(" ; "));
  await exiger("étape « version » après les cinq images", etape("version"));
  await transition();
  await click(essai("etape-retour"));
  await exiger("retour à l'étape « tableau »", `${etape("tableau")} && !${etape("version")}`);
  await transition();

  // 3. Classeur 09 : T_CAT repris
  await trois("transition-etape", () => click(essai("etape-suivante")), etape("version"), 110);
  await click(option('[data-essai="classeurs-compares"]', NOMS["09"]));
  await exiger("pas 3 : T_CAT repris dans 09 (même nom)", `${essai("tableau-repris")}?.textContent.includes("T_CAT")`);
  constater("pas 3 : libellé proposé depuis le nom du fichier", (await evaluate(`[...document.querySelectorAll(".mo-classeur-reglages input")][0].value`)) === "Septembre 2026");
  await deux("montage-2-version");

  // 4. Colonnes
  await suivant("colonnes");
  await exiger("correspondance proposée", `document.querySelectorAll('[data-essai="correspondance"] [data-colonne]').length > 10`);
  const confiance = (colonne) => evaluate(`document.querySelector('[data-essai="correspondance"] [data-colonne=${texte(colonne)}]')?.dataset.confiance`);
  const avant = { pilote: await confiance("Pilote du lot"), reste: await confiance("Reste à engager (k€)"), marge: await confiance("Marge") };
  const alertes = await evaluate(`["Pilote du lot", "Marge", "Reste à engager (k€)"].every((c) => document.querySelector('[data-essai="correspondance"] [data-colonne="' + c + '"]').classList.contains("alerte"))`);
  constater("pas 4 : « Reste à engager (k€) » lié « proche », « Marge » et « Pilote du lot » sans pendant, avec avertissement", avant.reste === "proche" && avant.marge === "aucune" && avant.pilote === "aucune" && alertes, JSON.stringify(avant));
  await deux("montage-3-colonnes");
  await choisirDansListe(`document.querySelector('[data-essai="correspondance"] [data-colonne="Pilote du lot"] .liste-declencheur')`, "Responsable");
  constater("pas 4 : « Pilote du lot » ↔ « Responsable » associé à la main", (await confiance("Pilote du lot")) === "manuelle" && !(await evaluate(`${essai("orphelines")}?.textContent.includes("Responsable")`)), await evaluate(`${essai("orphelines")}?.textContent ?? ""`));

  // 5. Pivot
  await suivant("pivot");
  await exiger("pivot proposé", `!!document.querySelector('[data-essai="candidats-pivot"] .ec-option.choisie')`);
  const pivot = await evaluate(`document.querySelector('[data-essai="candidats-pivot"] .ec-option.choisie').dataset.cle`);
  await sleep(900);
  const chiffres = await evaluate(`[...document.querySelectorAll('[data-essai="bilan"] dd .lecteur')].map((d) => d.textContent)`);
  constater("pas 5 : pivot proposé « Code WBS », bilan en direct", pivot === "Code WBS" && chiffres[0] === "42" && chiffres[1] === "3" && chiffres[2] === "2", `${pivot} ; communes, ajoutées, supprimées, cellules : ${chiffres.join(", ")}`);
  await deux("montage-4-pivot");

  // 6. Écran de revue
  await click(essai("etape-suivante"));
  await exiger("écran de revue ouvert", `!!document.querySelector(".rv-barre") && !!${essai("grille")}`);
  await bilan("pas 6 : T_CAT 10 / 09", t(0, 0));
  constater("titre de la fenêtre : point du brouillon et nom de la revue", (await evaluate("document.title")).startsWith("• Octobre 2026"), await evaluate("document.title"));
  await deux("revue-remplie");
  // Allègement : écran au repos (barre de 44 px, pied de 30 px, tableau presque seul), menu « ⋯ », sélecteur des versions, mode épuré
  if (await evaluate(`!!${essai("replier-volet")}`)) await click(essai("replier-volet"));
  await evaluate("document.activeElement?.blur()");
  await e.mouse("mouseMoved", 3, 3);
  await sleep(700);
  const mesurer = () => evaluate(`(() => { const v = document.querySelector(".rv-vue").getBoundingClientRect(); return { haut: Math.round(v.top), barre: Math.round(document.querySelector(".rv-haut").getBoundingClientRect().height), pied: Math.round(document.querySelector(".rv-bas").getBoundingClientRect().height), largeur: Math.round((v.width / innerWidth) * 100), rangees: document.querySelectorAll(".rv-haut-barre .rv-barre").length }; })()`);
  const repos = await mesurer();
  constater("allègement : une barre de 44 px, un pied de 30 px, emplacement du tableau à 60 px du haut au plus, au moins 95 % de la largeur", repos.barre === 44 && repos.pied === 30 && repos.haut <= 60 && repos.largeur >= 95 && repos.rangees === 1, JSON.stringify(repos));
  await deux("revue-repos");
  await send("Emulation.setDeviceMetricsOverride", { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false });
  await sleep(600);
  const petit = await mesurer();
  constater("allègement à 1366 × 768 : barre sur une rangée, rien ne déborde", petit.barre === 44 && (await evaluate(`(() => { const b = document.querySelector(".rv-barre"); return b.scrollWidth <= b.clientWidth + 1; })()`)), JSON.stringify(petit));
  await deux("revue-repos-1366");
  await send("Emulation.clearDeviceMetricsOverride");
  await sleep(500);
  await click(essai("menu-plus"));
  await exiger("menu « ⋯ » ouvert", `!!(${parTexte(".menu-element", "Mode épuré")})`);
  const entreesPlus = await evaluate(`[...document.querySelectorAll(".menu-element")].map((x) => x.textContent).join(" | ")`);
  constater("menu « ⋯ » : renommer, exporter, annuler, rétablir, palette, mode épuré, habillage, aide, raccourcis, préférences", ["Renommer la revue", "Exporter", "Annuler", "Rétablir", "Palette de commandes", "Mode épuré", "Habillage", "Mode d'emploi", "Raccourcis clavier", "Préférences"].every((m) => entreesPlus.includes(m)), entreesPlus);
  await deux("revue-menu-plus");
  const menuPlus = await evaluate(`(() => { const m = document.querySelector(".menu"); const r = m.getBoundingClientRect(); return { hauteur: Math.round(r.height), contenu: m.scrollHeight, visible: m.clientHeight, bas: Math.round(r.bottom), fenetre: innerHeight }; })()`);
  constater("menu « ⋯ » entier à 1000 px de haut : aucun défilement interne, dans la fenêtre", menuPlus.contenu <= menuPlus.visible + 1 && menuPlus.bas <= menuPlus.fenetre, JSON.stringify(menuPlus));
  // Bascule d'habillage depuis le menu (constat 16 de la revue) : le menu n'est pas pris en fantôme ; dévoilement, ou fondu court si l'instantané a été long.
  await click(parTexte(".menu-element", "Habillage"));
  const depart = Date.now();
  const limiteBascule = Date.now() + 3000;
  let bascule = null;
  while (!bascule && Date.now() < limiteBascule) bascule = await evaluate(`(() => { const a = document.getAnimations().find((x) => x.effect?.pseudoElement === "::view-transition-new(root)" && x.effect.getKeyframes().length); if (!a) return null; const k = Object.keys(a.effect.getKeyframes()[0]).filter((c) => ["opacity", "clipPath"].includes(c)); const m = document.querySelector(".couche:has(> .menu)"); return { animation: k.join(","), menuMasque: !m || getComputedStyle(m).visibility === "hidden" }; })()`);
  constater("bascule d'habillage depuis « ⋯ » : animée, menu absent des instantanés", !!bascule && bascule.menuMasque, `${JSON.stringify(bascule)}, départ de l'animation à ${Date.now() - depart} ms du clic`);
  await until("document.documentElement.dataset.habillage === 'clair' && !document.documentElement.dataset.transition", 3000);
  await capture("revue-habillage-depuis-menu");
  await click(essai("menu-plus"));
  await exiger("menu « ⋯ » rouvert", `!!(${parTexte(".menu-element", "Habillage")})`);
  await click(parTexte(".menu-element", "Habillage"));
  await until("document.documentElement.dataset.habillage === 'sombre' && !document.documentElement.dataset.transition", 3000);
  await sleep(300);
  await click(essai("versions"));
  await exiger("sélecteur des versions ouvert", `!!(${parTexte(".menu-element", "Face à Septembre 2026")})`);
  const entreesVersions = await evaluate(`[...document.querySelectorAll(".menu-element")].map((x) => x.textContent).join(" | ")`);
  constater("sélecteur des versions : version affichée, gestion des versions, ajout", entreesVersions.includes("Face à Septembre 2026") && entreesVersions.includes("Renommer la principale") && entreesVersions.includes("Ajouter une version comparée"), entreesVersions);
  await deux("revue-selecteur-versions");
  await toucher("Escape");
  await until(`!document.querySelector(".menu")`, 2000);
  await toucher("e", CTRL | MAJ);
  await exiger("mode épuré", `document.querySelector(".rv")?.dataset.epure === "true"`);
  await sleep(700);
  const epure = await mesurer();
  constater("mode épuré (Ctrl+Maj+E) : barre, rail et pied repliés, il ne reste que le tableau", epure.haut <= 2 && epure.pied === 0 && !(await evaluate(`!!document.querySelector(".rv-place-volet")`)), JSON.stringify(epure));
  await deux("revue-epure");
  await e.mouse("mouseMoved", 800, 1);
  const revele = await until(`getComputedStyle(document.querySelector(".rv-haut-barre")).opacity === "1"`, 2000);
  await sleep(400);
  await capture("sombre-revue-epure-barre");
  constater("mode épuré : la barre revient quand la souris touche le haut de l'écran", !!revele);
  await e.mouse("mouseMoved", 3, 600);
  await sleep(400);
  await toucher("Escape");
  constater("mode épuré : Échap le quitte", !!(await until(`document.querySelector(".rv")?.dataset.epure === "false"`, 2000)));
  await sleep(600);
  const fermerPreferences = async () => {
    await click(essai("menu-plus"));
    await exiger("menu « ⋯ » ouvert (préférences)", `!!(${parTexte(".menu-element", "Préférences")})`);
    await click(parTexte(".menu-element", "Préférences"));
    await exiger("préférences ouvertes", `!!document.querySelector(".fenetre")`);
    await sleep(400);
    await toucher("Escape");
    await until(`!document.querySelector(".fenetre")`, 2000);
    await sleep(400);
    return evaluate(`(() => { const a = document.activeElement; return { element: a.tagName + "." + String(a.className).split(" ")[0], anneau: getComputedStyle(a).boxShadow, infobulle: !!document.querySelector(".infobulle") }; })()`);
  };
  const focusPreferences = await fermerPreferences();
  constater("préférences fermées par Échap : focus à la zone principale, sans anneau ni infobulle, jamais sur « Revenir à l'accueil »", focusPreferences.element.startsWith("MAIN") && focusPreferences.anneau === "none" && !focusPreferences.infobulle, JSON.stringify(focusPreferences));
  await capture("revue-focus-apres-preferences");
  await toucher("e", CTRL | MAJ);
  await exiger("mode épuré (préférences)", `document.querySelector(".rv")?.dataset.epure === "true"`);
  await sleep(500);
  await e.mouse("mouseMoved", 800, 1);
  await until(`getComputedStyle(document.querySelector(".rv-haut-barre")).opacity === "1"`, 2000);
  await sleep(300);
  const focusEpure = await fermerPreferences();
  await e.mouse("mouseMoved", 3, 600);
  await sleep(300);
  await toucher("Escape");
  constater("mode épuré, préférences fermées : le premier Échap qui suit quitte le mode", !!(await until(`document.querySelector(".rv")?.dataset.epure === "false"`, 2000)), JSON.stringify(focusEpure));
  await sleep(600);

  // 7. Seconde comparaison T_Risques (TableauRisques en 09), T_Provisions (pivot composé), version 08
  await click(`document.querySelector('button[aria-label="Ajouter un tableau"]')`);
  await exiger("montage d'un tableau ouvert", etape("tableau"));
  await transition();
  await click(option('[data-essai="tableaux-principal"]', "T_Risques"));
  await suivant("version");
  await exiger("pas 3 : pour T_Risques, la liste des tableaux de 09 est proposée", `!!${essai("tableaux-compares")} && !${essai("tableau-repris")}`);
  constater("pas 3 : pour T_Risques, la liste des tableaux de 09 est proposée", true);
  await deux("montage-2-liste");
  await click(option('[data-essai="tableaux-compares"]', "TableauRisques"));
  await suivant("colonnes");
  await suivant("pivot");
  await exiger("pivot de T_Risques proposé", `document.querySelector('[data-essai="candidats-pivot"] .ec-option.choisie')?.dataset.cle === "ID risque"`);
  await click(essai("etape-suivante"));
  await exiger("onglet T_Risques ajouté", `${parTexte('[role="tab"]', "T_Risques")}?.getAttribute("aria-selected") === "true"`);
  await bilan("T_Risques 10 / 09", t(0, 1));
  await click(`document.querySelector('button[aria-label="Ajouter un tableau"]')`);
  await exiger("montage d'un tableau ouvert", etape("tableau"));
  await transition();
  await click(option('[data-essai="tableaux-principal"]', "T_Provisions"));
  await suivant("version");
  await suivant("colonnes");
  await suivant("pivot");
  const composes = await exiger("pivot de T_Provisions proposé", `document.querySelector('[data-essai="candidats-pivot"] .ec-option.choisie')?.dataset.cle`);
  constater("pas 5 : pivot proposé pour T_Provisions : Poste + Mois", composes === "Poste + Mois", composes);
  await click(essai("etape-suivante"));
  await exiger("onglet T_Provisions ajouté", `${parTexte('[role="tab"]', "T_Provisions")}?.getAttribute("aria-selected") === "true"`);
  await bilan("T_Provisions 10 / 09", t(0, 2));
  await click(essai("versions"));
  await exiger("menu des versions ouvert", `!!(${parTexte(".menu-element", "Ajouter une version comparée")})`);
  await click(parTexte(".menu-element", "Ajouter une version comparée"));
  await exiger("montage d'une version ouvert", etape("version"));
  await transition();
  await click(option('[data-essai="classeurs-compares"]', NOMS["08"]));
  await exiger("tableaux de 08 lus", `!!${essai("tableau-repris")} || !!${essai("tableaux-compares")}`);
  await click(parTexte('[role="radio"]', "T_Risques · Août 2026"));
  await exiger("T_Risques en 08 : liste proposée", `!!${essai("tableaux-compares")}`);
  await click(option('[data-essai="tableaux-compares"]', "TableauRisques"));
  await suivant("colonnes");
  await choisirDansListe(`document.querySelector('[data-essai="correspondance"] [data-colonne="Pilote du lot"] .liste-declencheur')`, "Responsable");
  await click(essai("etape-suivante"));
  await exiger("version 08 ajoutée", `${essai("versions")}?.dataset.versions.includes("Août 2026")`);
  await click(parTexte('[role="tab"]', "T_CAT"));
  await afficherVersion("Août 2026");
  await bilan("pas 7 : T_CAT 10 / 08", t(1, 0));
  await click(parTexte('[role="tab"]', "T_Risques"));
  await bilan("T_Risques 10 / 08", t(1, 1));
  constater("pas 7 : trois comparaisons en onglets, versions 09 et 08", (await compter('[role="tab"]')) === 3 && (await versionsDeLaRevue()).includes("Septembre 2026"));
  await deux("revue-versions");

  // 10. Annulation : commentaire posé, Ctrl+Z, Ctrl+Y
  await click(parTexte('[role="tab"]', "T_CAT"));
  await afficherVersion("Septembre 2026");
  const premierEcart = `[...document.querySelectorAll('[data-essai="ecart-volet"]')].sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)[0]`;
  let auteurDemande = false;
  const commenter = async (texteCommentaire) => {
    // Volet fermé par défaut (allègement) : il s'ouvre par son rail avant de poser le commentaire.
    if (await evaluate(`!!${essai("deplier-volet")}`)) await click(essai("deplier-volet"));
    await exiger("volet ouvert, écarts listés", `!!document.querySelector('[data-essai="ecart-volet"]')`);
    const premier = await evaluate(`(() => { const x = ${premierEcart}; return x.dataset.cle + " · " + x.dataset.colonne; })()`);
    await click(`${premierEcart}.querySelector(".vl-tete")`);
    await exiger("écart déplié dans le volet", `!!${essai("detail-ecart")}`);
    // Le dépli s'anime et fait défiler le volet : la zone de saisie est visée une fois posée.
    const zone = `document.querySelector('[data-essai="saisie-commentaire"] textarea')`;
    for (let i = 0; i < 5 && !(await evaluate(`document.activeElement === ${zone}`)); i++) { await sleep(300); await click(zone); }
    await exiger("zone de commentaire active", `document.activeElement === ${zone}`);
    await send("Input.insertText", { text: texteCommentaire });
    await toucher("Enter", CTRL);
    await exiger("commentaire validé, écart replié", `!${essai("detail-ecart")}`);
    // Premier commentaire de la session sans auteur connu (constat 32) : le nom est demandé une fois, le commentaire est gardé puis signé.
    if (!auteurDemande && (await until(`!!${essai("fenetre-auteur")}`, 2000))) {
      auteurDemande = true;
      await deux("auteur-demande");
      await send("Input.insertText", { text: "Claire Essai" });
      await toucher("Enter");
      await exiger("nom saisi : fenêtre fermée", `!${essai("fenetre-auteur")}`);
      const signe = await until(`new Promise((ok) => { const r = indexedDB.open("comparateur-excel"); r.onsuccess = () => { const q = r.result.transaction("brouillons").objectStore("brouillons").getAll(); q.onsuccess = () => { r.result.close(); ok(q.result.some((v) => v.commentaires.some((c) => c.texte === ${texte(texteCommentaire)} && c.auteur === "Claire Essai"))); }; }; })`, 4000);
      constater("premier commentaire sans auteur (constat 32) : « Comment signer vos commentaires ? » une fois, commentaire gardé puis signé, nom retenu", !!signe && (await evaluate(`localStorage.getItem("comparateur-excel.auteur")`)) === JSON.stringify("Claire Essai"));
    }
    return premier;
  };
  await commenter("Essai d'annulation");
  await exiger("commentaire posé", commentaire("Essai d'annulation"));
  await evaluate("document.activeElement.blur()");
  await toucher("z", CTRL);
  const retire = await until(`!${commentaire("Essai d'annulation")}`, 3000);
  await toucher("y", CTRL);
  const rendu = await until(commentaire("Essai d'annulation"), 3000);
  constater("pas 10 : Ctrl+Z retire le commentaire, Ctrl+Y le rend", !!retire && !!rendu);
  await toucher("z", CTRL);
  await exiger("commentaire d'essai annulé", `!${commentaire("Essai d'annulation")}`);

  // 8. Commentaire, brouillon, page rechargée, brouillon proposé
  const cle = await commenter("Hausse du CAT validée en comité");
  await exiger("pas 8 : commentaire posé par commenter", commentaire("Hausse du CAT validée"));
  // Actualiser : le classeur de septembre change sur le disque pendant la revue (copie d'un autre suivi par-dessus) ; indice au retour dans l'application, relecture d'un clic, commentaire gardé ; puis retour au classeur d'origine.
  const cellulesJauge = () => evaluate(`Number(${essai("jauge-revue")}.dataset.cellules)`);
  const cellulesAvant = await cellulesJauge();
  await copyFile(`${projet}\\essais\\jeu-essai\\${NOMS["08"]}`, `${dossier}\\${NOMS["09"]}`);
  await utimes(`${dossier}\\${NOMS["09"]}`, new Date(), new Date());
  await evaluate(`window.dispatchEvent(new Event("focus")); true`);
  const indice = await until(`${essai("actualiser")}?.dataset.change === "true"`, 4000);
  constater("actualiser : au retour dans l'application, le bouton signale le classeur changé (point et bulle), rien n'est relu sans le clic", !!indice && (await cellulesJauge()) === cellulesAvant);
  await capture("sombre-actualiser-indice");
  const departRelecture = Date.now();
  await click(essai("actualiser"));
  const tourne = await evaluate(`${essai("actualiser")}?.classList.contains("en-cours") && !!${essai("grille")}`);
  const message = await until(`[...document.querySelectorAll(".message")].map((m) => m.textContent).find((t) => t.includes("Septembre 2026 relu")) ?? ""`, 8000);
  await until(`Number(${essai("jauge-revue")}.dataset.cellules) !== ${cellulesAvant}`, 4000);
  const cellulesApres = await cellulesJauge();
  constater("actualiser : septembre relu sans écran de chargement, écarts recalculés, ce qui a changé est dit, commentaire gardé", !!message && cellulesApres !== cellulesAvant && (await evaluate(commentaire("Hausse du CAT validée"))), `${message} ; cellules en écart ${cellulesAvant} → ${cellulesApres} ; ${Date.now() - departRelecture} ms ; icône ${tourne ? "tournante, grille affichée" : "non vue en rotation"}`);
  await capture("sombre-actualiser-relu");
  await click(essai("actualiser"));
  constater("actualiser : classeur inchangé depuis la relecture, rien n'est relu (« Aucun changement »)", !!(await until(`[...document.querySelectorAll(".message")].some((m) => m.textContent.includes("Aucun changement"))`, 4000)));
  await copyFile(`${projet}\\essais\\jeu-essai\\${NOMS["09"]}`, `${dossier}\\${NOMS["09"]}`);
  await utimes(`${dossier}\\${NOMS["09"]}`, new Date(DATES["09"]), new Date(DATES["09"]));
  await toucher("F5");
  constater("actualiser (F5) : retour au classeur de septembre d'origine, écarts comme avant", !!(await until(`Number(${essai("jauge-revue")}.dataset.cellules) === ${cellulesAvant}`, 8000)));
  const boutonRepos = await evaluate(`(() => { const b = ${essai("etat-enregistrement")}; return { marque: b.classList.contains("marque"), secondaire: b.classList.contains("secondaire"), point: !!b.querySelector(".rv-point") }; })()`);
  await e.mouse("mouseMoved", ...Object.values(await e.center(essai("etat-enregistrement"))).slice(0, 2));
  const bulleBrouillon = await until(`[...document.querySelectorAll(".infobulle")].map((i) => i.textContent).find((t) => t.includes("Brouillon depuis")) ?? ""`, 3000);
  constater("Enregistrer au repos (constat 12) : bouton secondaire, point d'accent, bulle « Brouillon depuis … »", !boutonRepos.marque && boutonRepos.secondaire && boutonRepos.point && !!bulleBrouillon, `${JSON.stringify(boutonRepos)} ; ${bulleBrouillon}`);
  await capture("sombre-enregistrer-brouillon");
  await e.mouse("mouseMoved", 700, 500);
  constater("pas 8 : état « brouillon » affiché", (await evaluate(`${essai("etat-enregistrement")}.dataset.etat`)) === "brouillon", cle);
  await sleep(1500);
  constater("fermeture de la page avec un brouillon : avertissement du navigateur", await recharger());
  await exiger("page rechargée : dossier retenu rouvert", `document.querySelectorAll('[data-essai="classeurs"] .ec-option').length === 3`, 10000);
  await click(option('[data-essai="classeurs"]', NOMS["10"]));
  await exiger("pas 8 : brouillon proposé après rechargement", `!!${essai("carte-brouillon")}`);
  constater("pas 8 : brouillon proposé après rechargement", true, await evaluate(`${essai("carte-brouillon")}.textContent`));
  await deux("accueil-brouillon");
  await evaluate(`document.documentElement.dataset.habillage = "clair"`);
  await click(essai("reprendre-brouillon"));
  if (await until(`!!${essai("chargement")}`, 2000)) { await sleep(400); await capture("clair-revue-chargement"); }
  await exiger("brouillon rouvert : revue et commentaire", commentaire("Hausse du CAT validée"), 15000);
  await evaluate(`document.documentElement.dataset.habillage = "sombre"`);

  // 9. Enregistrement sans droit d'écriture : trois replis ; classeur complété téléchargé, contrôlé par Excel, replacé, revue rouverte
  await evaluate("document.activeElement.blur()");
  await toucher("s", CTRL);
  await exiger("pas 9 : replis proposés sans droit d'écriture", `!!${essai("replis")}`);
  const replis = await evaluate(`["autoriser", "telecharger-classeur", "telecharger-json"].map((n) => !!document.querySelector('[data-essai="' + n + '"]'))`);
  constater("pas 9 : « Autoriser l'écriture », « Télécharger le classeur complété », « Télécharger la revue (.revue.json) »", replis.every(Boolean), replis.join(", "));
  await deux("revue-erreur");
  const refusBouton = await evaluate(`(() => { const b = ${essai("etat-enregistrement")}; const i = ${essai("incident")}; return { etat: b.dataset.etat, refuse: b.classList.contains("refuse"), danger: b.classList.contains("danger"), texte: i?.textContent ?? "" }; })()`);
  constater("écriture refusée (constats 24, 28) : bouton « refusé » en ton d'avertissement, « Accès au dossier en lecture seule », sans jargon", refusBouton.etat === "refuse" && refusBouton.refuse && !refusBouton.danger && refusBouton.texte.includes("lecture seule") && !refusBouton.texte.includes("lu par son chemin"), JSON.stringify(refusBouton).slice(0, 260));
  await e.downloads(telechargements);
  await click(essai("telecharger-classeur"));
  let recu = null;
  for (let i = 0; i < 100 && !recu; i++) { recu = (await readdir(telechargements)).find((n) => n === NOMS["10"]) ?? null; await sleep(100); }
  constater("pas 9 : classeur complété téléchargé", !!recu, recu ?? "absent");
  await sleep(500);
  let verification;
  try {
    verification = JSON.parse(execFileSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", `${projet}\\essais\\verifier-excel.ps1`, "-Classeur", `${telechargements}\\${NOMS["10"]}`], { encoding: "utf8" }));
  } catch (erreur) {
    verification = { erreur: `${erreur.status} ${erreur.stdout ?? ""} ${erreur.stderr ?? ""}` };
  }
  constater("pas 9 : classeur complété sain dans Excel (verifier-excel.ps1), onglets Revue et Revue_Param", verification.repare === false && !verification.erreur && verification.onglets?.some((o) => o.nom === "Revue") && verification.onglets?.some((o) => o.nom === "Revue_Param"), JSON.stringify({ repare: verification.repare, erreur: verification.erreur, onglets: verification.onglets?.map((o) => `${o.nom}:${o.visibilite}`) }));
  await copyFile(`${telechargements}\\${NOMS["10"]}`, `${dossier}\\${NOMS["10"]}`);
  await utimes(`${dossier}\\${NOMS["10"]}`, new Date(DATES["10"]), new Date(DATES["10"]));
  await evaluate("document.activeElement.blur()");
  await toucher("s", CTRL);
  constater("classeur principal modifié depuis sa lecture : relu juste avant l'écriture, écarts recalculés, c'est dit", !!(await until(`[...document.querySelectorAll(".message")].some((m) => m.textContent.includes("a changé depuis sa lecture"))`, 6000)));
  await recharger();
  await exiger("page rechargée", `document.querySelectorAll('[data-essai="classeurs"] .ec-option').length === 3`, 10000);
  await click(option('[data-essai="classeurs"]', NOMS["10"]));
  await exiger("pas 9 : classeur replacé, revue proposée à l'ouverture", `!!${essai("ouvrir-revue")}`);
  constater("pas 9 : brouillon plus ancien que la revue enregistrée : non proposé", !(await evaluate(`!!${essai("carte-brouillon")}`)));
  await click(essai("ouvrir-revue"));
  if (await until(`!!${essai("chargement")}`, 2000)) { await sleep(400); await capture("sombre-revue-chargement"); }
  await exiger("pas 9 : revue rouverte depuis le classeur, commentaire compris", commentaire("Hausse du CAT validée"), 15000);
  constater("pas 9 : revue rouverte : trois comparaisons, versions 09 et 08, état propre", (await compter('[role="tab"]')) === 3 && (await versionsDeLaRevue()).includes("Août 2026") && (await evaluate(`${essai("etat-enregistrement")}.dataset.etat`)) === "propre");

  // Reprise de l'onglet Revue d'Excel : la revue écrite par l'outil dans la copie du classeur 10 est retouchée dans Excel (COM : statuts passés à « Justifié », un commentaire changé, tri) ; Actualiser reprend les saisies, Ctrl+Z les défait ; puis une retouche reprise à l'ouverture de la revue.
  const retoucher = (...options) => JSON.parse(execFileSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", `${projet}\\essais\\retoucher-revue.ps1`, "-Classeur", `${dossier}\\${NOMS["10"]}`, ...options], { encoding: "utf8" }));
  const justifiesJauge = () => evaluate(`Number(${essai("jauge-revue")}.dataset.justifies)`);
  const justifiesAvant = await justifiesJauge();
  const retouche = retoucher("-Justifier", "-Commentaire", "Hausse du CAT validée en comité, confirmée dans Excel.", "-Trier");
  await evaluate(`window.dispatchEvent(new Event("focus")); true`);
  await until(`${essai("actualiser")}?.dataset.change === "true"`, 4000);
  await click(essai("actualiser"));
  const messageReprise = await until(`[...document.querySelectorAll(".message")].map((m) => m.textContent).find((t) => t.includes("Onglet Revue d'Excel relu")) ?? ""`, 10000);
  await until(`Number(${essai("jauge-revue")}.dataset.justifies) > ${justifiesAvant}`, 4000);
  const justifiesRepris = await justifiesJauge();
  const commentaireRepris = await until(commentaire("confirmée dans Excel"), 3000);
  constater("reprise de l'onglet Revue d'Excel (Actualiser) : statuts passés à « Justifié » et commentaire changé dans Excel repris, c'est dit", !retouche.erreur && retouche.justifies > 0 && !!messageReprise && justifiesRepris > justifiesAvant && !!commentaireRepris, `Excel : ${retouche.justifies} statuts, commentaire « ${retouche.commentaire?.apres} », tri ${retouche.trie ? "posé" : "absent"} ; ${messageReprise} ; justifiés ${justifiesAvant} → ${justifiesRepris}`);
  await capture("sombre-reprise-excel");
  await evaluate("document.activeElement?.blur()");
  await toucher("z", CTRL);
  constater("reprise de l'onglet Revue d'Excel : Ctrl+Z la défait d'un coup", !!(await until(`Number(${essai("jauge-revue")}.dataset.justifies) === ${justifiesAvant}`, 4000)) && !(await evaluate(commentaire("confirmée dans Excel"))));
  // À l'ouverture : l'onglet retouché encore une fois est repris quand la revue est rouverte depuis le classeur.
  await click(essai("accueil"));
  await exiger("retour à l'accueil (reprise)", `document.querySelectorAll('[data-essai="classeurs"] .ec-option').length >= 3`);
  await transition();
  const retoucheOuverture = retoucher("-Commentaire", "Commentaire repris à l'ouverture de la revue.");
  await click(`document.querySelector('button[aria-label="Actualiser la liste"]')`);
  await sleep(600);
  await click(option('[data-essai="classeurs"]', NOMS["10"]));
  await exiger("revue proposée (reprise à l'ouverture)", `!!${essai("ouvrir-revue")}`);
  await click(essai("ouvrir-revue"));
  if (await until(`!!${essai("ecarter-et-continuer")}`, 1500)) await click(essai("ecarter-et-continuer"));
  const messageOuverture = await until(`[...document.querySelectorAll(".message")].map((m) => m.textContent).find((t) => t.includes("Onglet Revue d'Excel relu") && t.includes("enregistrer")) ?? ""`, 15000);
  constater("reprise de l'onglet Revue d'Excel à l'ouverture d'une revue dont l'onglet a changé", !retoucheOuverture.erreur && !!messageOuverture && !!(await until(commentaire("repris à l'ouverture"), 4000)), messageOuverture);
  // Retour à l'état du parcours : classeur 10 tel que l'outil l'a écrit, revue rouverte, brouillon écarté.
  await click(essai("accueil"));
  await exiger("retour à l'accueil (fin de la reprise)", `document.querySelectorAll('[data-essai="classeurs"] .ec-option').length >= 3`);
  await transition();
  await copyFile(`${telechargements}\\${NOMS["10"]}`, `${dossier}\\${NOMS["10"]}`);
  await utimes(`${dossier}\\${NOMS["10"]}`, new Date(DATES["10"]), new Date(DATES["10"]));
  await click(`document.querySelector('button[aria-label="Actualiser la liste"]')`);
  await sleep(600);
  await click(option('[data-essai="classeurs"]', NOMS["10"]));
  await exiger("revue proposée (fin de la reprise)", `!!${essai("ouvrir-revue")}`);
  await click(essai("ouvrir-revue"));
  if (await until(`!!${essai("ecarter-et-continuer")}`, 1500)) await click(essai("ecarter-et-continuer"));
  await exiger("revue rouverte telle que l'outil l'a écrite", `!!${essai("grille")} && ${essai("etat-enregistrement")}?.dataset.etat === "propre"`, 15000);

  // Version suivante : un classeur de novembre arrive, « Reprendre une revue » reprend celle d'octobre
  const novembre = "Suivi coûts projet ATLAS - 2026-11.xlsx";
  await copyFile(`${projet}\\essais\\jeu-essai\\${NOMS["10"]}`, `${dossier}\\${novembre}`);
  await utimes(`${dossier}\\${novembre}`, new Date("2026-12-04T17:30:00"), new Date("2026-12-04T17:30:00"));
  await click(essai("accueil"));
  await exiger("retour à l'accueil", `document.querySelectorAll('[data-essai="classeurs"] .ec-option').length >= 3`);
  await transition();
  await click(`document.querySelector('button[aria-label="Actualiser la liste"]')`);
  await exiger("classeur de novembre listé", `!!(${option('[data-essai="classeurs"]', novembre)})`);
  await click(option('[data-essai="classeurs"]', novembre));
  await exiger("classeur de novembre lu", `!!${essai("reprendre-revue")}`);
  await click(essai("reprendre-revue"));
  await exiger("revues du dossier sondées : celle d'octobre proposée", `!!(${option('[data-essai="reprise"]', NOMS["10"])})`);
  await deux("accueil-reprise");
  await click(parTexte('[data-essai="reprise"] button', "Reprendre cette revue"));
  await exiger("montage de la version suivante ouvert", etape("tableau"));
  await transition();
  await exiger("tableaux de la revue reprise listés", `document.querySelectorAll('.mo-liste .ec-option').length === 3`);
  constater("version suivante, étape 1 (constat 30) : aperçu du premier tableau repris", !!(await until(`document.querySelectorAll(".mo-apercu tbody tr").length > 0`, 3000)), await evaluate(`document.querySelector(".mo-apercu h3")?.textContent ?? "aucun aperçu"`));
  await suivant("version");
  await suivant("colonnes");
  await click(parTexte('[role="radio"]', "T_CAT · Septembre 2026"));
  const reprise = await confiance("Pilote du lot");
  await suivant("pivot");
  await exiger("pivot repris", `document.querySelector('[data-essai="candidats-pivot"] .ec-option.choisie')?.dataset.cle === "Code WBS"`);
  await click(essai("etape-suivante"));
  await exiger("revue suivante ouverte", `!!${essai("grille")}`);
  const versionsSuivantes = (await versionsDeLaRevue()).split("|").join(", ");
  const titre = await evaluate(`document.querySelector('[data-essai="versions"] b').textContent`);
  constater("version suivante : novembre principal, octobre, septembre et août comparées, correspondance reprise (Pilote du lot ↔ Responsable)", versionsSuivantes === "Octobre 2026, Septembre 2026, Août 2026" && titre === "Novembre 2026" && reprise === "manuelle" && (await compter('[role="tab"]')) === 3, `${titre} ; ${versionsSuivantes} ; Pilote du lot face à septembre : ${reprise}`);
  await deux("revue-suivante");

  // Couches provisoires : synthèse, palette, raccourcis, présentation
  await click(parTexte('[role="radio"]', "Synthèse"));
  await exiger("synthèse provisoire", `!!${essai("synthese")}`);
  await deux("revue-synthese");
  await click(parTexte('[role="radio"]', "Tableau"));
  await toucher("k", CTRL);
  await exiger("Ctrl+K ouvre la palette", `!!${essai("palette-commandes")}`);
  await deux("revue-palette");
  await toucher("Escape");
  await exiger("Échap ferme la palette", `!${essai("palette-commandes")} && !document.querySelector(".voile")`);
  await evaluate("document.activeElement?.blur()");
  await toucher("?");
  await exiger("« ? » ouvre la feuille des raccourcis", `!!${essai("raccourcis")}`);
  await deux("revue-raccourcis");
  await toucher("Escape");
  await exiger("Échap ferme la feuille des raccourcis", `!${essai("raccourcis")} && !document.querySelector(".voile")`);
  await click(essai("presenter"));
  await exiger("présentation provisoire en plein écran", `!!${essai("presentation")}`);
  await deux("revue-presentation");
  await toucher("Escape");
  await exiger("Échap quitte la présentation", `!${essai("presentation")}`);

  // Version introuvable : classeur 08 renommé, désigné à nouveau
  const archive = "Suivi coûts projet ATLAS - 2026-08 (archive).xlsx";
  await rename(`${dossier}\\${NOMS["08"]}`, `${dossier}\\${archive}`);
  await click(essai("accueil"));
  await exiger("retour à l'accueil", `document.querySelectorAll('[data-essai="classeurs"] .ec-option').length >= 3`);
  await transition();
  await click(`document.querySelector('button[aria-label="Actualiser la liste"]')`);
  await exiger("liste actualisée", `!!(${option('[data-essai="classeurs"]', archive)})`);
  await click(option('[data-essai="classeurs"]', NOMS["10"]));
  await exiger("revue proposée", `!!${essai("ouvrir-revue")}`);
  const tableauxListes = await evaluate(`[...document.querySelectorAll('[data-essai="tableaux-classeur"] tbody tr')].map((x) => x.textContent)`);
  constater("classeur qui porte la revue (constats 29, 35) : tableaux listés avec feuille et taille, sans T_Revue", tableauxListes.length === 4 && !tableauxListes.some((n) => n.includes("T_Revue")) && tableauxListes.every((n) => / × /.test(n) || /×/.test(n)), tableauxListes.join(" | "));
  await deux("accueil-revue-existante");
  await click(essai("ouvrir-revue"));
  await exiger("classeur de la version 08 introuvable : question à l'écran", `!!${essai("introuvable")}`, 15000);
  await deux("revue-introuvable");
  constater("version introuvable (constat 27) : « En attente de votre choix » à la place d'une progression figée", await evaluate(`!!${essai("attente-choix")} && !${essai("chargement")}.textContent.includes("%")`));
  await choisirDansListe(`document.querySelector('[data-essai="introuvable"] .liste-declencheur')`, archive);
  await click(essai("designer"));
  await exiger("classeur désigné : revue ouverte", `!!${essai("grille")} && !${essai("chargement")}`, 15000);
  constater("version introuvable désignée à nouveau : revue ouverte, à enregistrer", (await evaluate(`${essai("etat-enregistrement")}.dataset.etat`)) === "brouillon");

  // 11. Montage au clavier seul : nouvelle revue sur le classeur 09 face au 08
  await click(essai("accueil"));
  await exiger("retour à l'accueil", `document.querySelectorAll('[data-essai="classeurs"] .ec-option').length >= 3`);
  await transition();
  await evaluate("document.activeElement.blur()");
  const clavier = [];
  clavier.push(await tabJusqua(`a.matches('[data-essai="classeurs"]')`));
  await toucher("ArrowDown"); await toucher("ArrowDown"); await toucher("ArrowDown");
  clavier.push(await until(`${option('[data-essai="classeurs"]', NOMS["09"])}?.getAttribute("aria-selected") === "true"`, 2000));
  await exiger("classeur 09 lu", `!!${essai("nouvelle-revue")}`);
  clavier.push(await tabJusqua(`a.matches('[data-essai="nouvelle-revue"]')`));
  await toucher("Enter");
  clavier.push(await until(etape("tableau"), 4000));
  await sleep(600);
  clavier.push(await tabJusqua(`a.matches('[data-essai="tableaux-principal"]')`));
  await toucher("ArrowDown");
  clavier.push(await until(`document.querySelector('[data-essai="tableaux-principal"] .ec-option.choisie')?.dataset.cle === "T_CAT"`, 2000));
  await toucher("Enter", CTRL);
  clavier.push(await until(etape("version"), 4000));
  await sleep(600);
  clavier.push(await tabJusqua(`a.matches('[data-essai="classeurs-compares"]')`));
  await toucher("ArrowDown"); await toucher("ArrowDown"); await toucher("ArrowDown");
  clavier.push(await until(`document.querySelector('[data-essai="classeurs-compares"] .ec-option.choisie')?.dataset.cle.includes("2026-08")`, 2000));
  await exiger("T_CAT repris dans 08", `!!${essai("tableau-repris")}`);
  await toucher("Enter", CTRL);
  clavier.push(await until(etape("colonnes"), 4000));
  await sleep(800);
  await toucher("Enter", CTRL);
  clavier.push(await until(etape("pivot"), 4000));
  await sleep(800);
  await toucher("Enter", CTRL);
  clavier.push(await until(`!!${essai("grille")}`, 6000));
  constater("pas 11 : montage rejoué au clavier seul (Tab, ↑ ↓, Entrée, Ctrl+Entrée)", clavier.every(Boolean) && (await evaluate(`document.querySelector('[data-essai="versions"] b').textContent`)) === "Septembre 2026", clavier.map((v) => (v ? "o" : "x")).join(""));

  await click(essai("accueil"));
  await exiger("retour à l'accueil (exemple)", `document.querySelectorAll('[data-essai="classeurs"] .ec-option').length >= 3`);
  await transition();
  await click(`document.querySelector('button[aria-label="Changer de dossier"]')`);
  await exiger("saisie d'un dossier, exemple proposé", `!!${essai("essayer-exemple")}`);
  await transition();
  const departExemple = Date.now();
  await click(essai("essayer-exemple"));
  await exiger("exemple : revue de démonstration ouverte", `!!${essai("grille")} && !${essai("chargement")}`, 20000);
  const dureeExemple = Date.now() - departExemple;
  const visite = await until(`!!document.querySelector(".ai-visite-carte")`, 6000);
  const exemple = await evaluate(`(() => { const j = ${essai("jauge-revue")}; return { onglets: [...document.querySelectorAll('[role="tab"]')].map((o) => o.textContent).join(" | "), versions: ${essai("versions")}.dataset.versions, justifies: Number(j.dataset.justifies), etat: ${essai("etat-enregistrement")}.dataset.etat, annotation: !!document.querySelector(".an-forme"), chemin: /AppData|Temp\\\\|dist\\\\/.test(document.body.innerText) }; })()`);
  constater("exemple (constat 10) : un clic ouvre la revue de démonstration (T_CAT et T_Risques face à septembre et août, écarts justifiés, annotation), sans chemin technique", exemple.onglets.includes("T_CAT") && exemple.onglets.includes("T_Risques") && exemple.versions === "Septembre 2026|Août 2026" && exemple.justifies > 0 && exemple.etat === "propre" && exemple.annotation && !exemple.chemin, `${dureeExemple} ms ; ${JSON.stringify(exemple)}`);
  constater("exemple : la visite guidée enchaîne", !!visite);
  if (visite) await deux("exemple-visite");
  for (let i = 0; i < 6 && (await evaluate(`!!document.querySelector(".ai-visite-carte")`)); i++) { await toucher("Escape"); await sleep(500); }
  await sleep(400);
  await deux("exemple-revue");

  // Place de la cellule ATL-1 · Engagé, vue posée : le clic du constat 20 y sera donné pendant le retour au tableau.
  const pointCellule = await evaluate(`(() => { const c = document.querySelector('.rv-vue [data-cle="atl-1"][data-colonne="Engagé"]'); if (!c) return null; const r = c.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);
  // Bascule Tableau → Synthèse (constat 2) : cinq images, animations arrêtées à 0, 60, 120, 180 et 240 ms ; la zone de travail n'est jamais vide.
  await click(parTexte('[role="radio"]', "Synthèse"));
  const limiteVue = Date.now() + 4000;
  while (!(await evaluate(`(() => { const l = ${vt}; l.forEach((a) => a.pause()); return l.length > 0; })()`))) if (Date.now() > limiteVue) throw new Error("bascule vers la synthèse : aucune transition de vue");
  const vueImages = [];
  for (const [i, t] of [0, 60, 120, 180, 240].entries()) {
    vueImages.push(await evaluate(`(() => { const l = ${vt}; l.forEach((a) => { a.currentTime = ${t}; }); const noms = [...new Set(l.map((a) => a.effect.pseudoElement.match(/\\((.+)\\)/)[1]))]; const o = (p) => Math.round(Number(getComputedStyle(document.documentElement, p).opacity) * 100) / 100; return { t: ${t}, couches: noms.map((n) => ({ nom: n, ancien: o("::view-transition-old(" + n + ")"), nouveau: o("::view-transition-new(" + n + ")") })) }; })()`));
    const { data } = await send("Page.captureScreenshot", { format: "png" });
    await writeFile(`${captures}\\bascule-cinq-${i + 1}.png`, Buffer.from(data, "base64"));
  }
  await evaluate(`${vt}.forEach((a) => a.play())`);
  const plein = (image) => Math.max(0, ...image.couches.filter((c) => c.nom === "ecran").map((c) => Math.max(c.ancien, c.nouveau)));
  constater("bascule Tableau → Synthèse (constat 2) : par transition de vue, barre, rail et pied dans le même mouvement ; aucune image vide, celle du milieu comprise", vueImages.every((b) => plein(b) >= 0.3), vueImages.map((b) => `${b.t} ms : ${b.couches.map((c) => `${c.nom} ${c.ancien}/${c.nouveau}`).join(", ")}`).join(" ; "));
  await exiger("synthèse de la démonstration affichée", `!!${essai("synthese")}`);
  await transition();
  const widgets = await compter(".sy-carte");
  constater("exemple : page de synthèse composée (titre, indicateur, jauge, pont, principaux écarts)", widgets === 5, `${widgets} widgets`);
  await deux("exemple-synthese");

  // Clic 120 ms après le retour Synthèse → Tableau (constat 20) : il épingle la carte de la cellule visée.
  await evaluate(`(() => { window.gestes = []; for (const t of ["pointerdown", "pointerup", "click"]) document.addEventListener(t, (ev) => window.gestes.push(t + ">" + (ev.target.className?.baseVal ?? ev.target.className ?? ev.target.tagName) + (ev.isTrusted ? "" : "(rejoué)")), true); return true; })()`);
  await click(parTexte('[role="radio"]', "Tableau"));
  await sleep(120);
  if (pointCellule) await e.clickAt(pointCellule.x, pointCellule.y);
  await sleep(800);
  const carteSousPointeur = await evaluate(`${essai("mini-carte")}?.dataset.deployee === "true"`);
  await e.mouse("mouseMoved", 700, 22);
  await sleep(800);
  const carteApres = await evaluate(`!!${essai("mini-carte")}`);
  const epinglee = !!pointCellule && carteSousPointeur && carteApres;
  // Témoin : la même suite d'événements rejouée à vue posée (comme le fait ui\mouvement.ts après une transition) épingle-t-elle la carte ?
  let temoin = "";
  if (!epinglee && pointCellule) {
    await evaluate(`(() => { const c = document.elementFromPoint(${pointCellule.x}, ${pointCellule.y}); const commun = { bubbles: true, cancelable: true, composed: true, view: window, clientX: ${pointCellule.x}, clientY: ${pointCellule.y}, button: 0, pointerId: 1, pointerType: "mouse", isPrimary: true }; c.dispatchEvent(new PointerEvent("pointerdown", { ...commun, buttons: 1 })); c.dispatchEvent(new MouseEvent("mousedown", { ...commun, buttons: 1 })); c.dispatchEvent(new PointerEvent("pointerup", { ...commun, buttons: 0 })); c.dispatchEvent(new MouseEvent("mouseup", { ...commun, buttons: 0 })); c.dispatchEvent(new MouseEvent("click", { ...commun, buttons: 0 })); return true; })()`);
    await sleep(800);
    temoin = ` ; témoin à vue posée, mêmes événements rejoués : carte ${(await evaluate(`!!${essai("mini-carte")}`)) ? "épinglée" : "absente"}`;
    await toucher("Escape");
    await e.clickAt(pointCellule.x, pointCellule.y);
    await sleep(800);
    temoin += ` ; vrai clic à vue posée : carte ${(await evaluate(`!!${essai("mini-carte")}`)) ? "épinglée" : "absente"}`;
  }
  (epinglee ? constater : reserver)("clic 120 ms après le retour Synthèse → Tableau (constat 20) : la carte s'épingle", epinglee, pointCellule ? `carte déployée sous le pointeur : ${carteSousPointeur ? "oui" : "non"}, encore là le pointeur parti : ${carteApres ? "oui" : "non"} ; ` + (await evaluate("window.gestes.slice(-8).join(' ; ')")) + temoin : "cellule ATL-1 · Engagé absente du tableau");
  await toucher("Escape");
  await sleep(400);

  // Pied (constat 13) : zoom calé au bord droit ; une sélection fait paraître ses statistiques sans le déplacer.
  const zoomDroite = () => evaluate(`(() => { const z = document.querySelector('[data-essai="pied-grille"] [data-essai="zoom"]')?.closest(".gr-groupe"); const r = z?.getBoundingClientRect(); return r ? Math.round(r.right) : null; })()`);
  const zoomAvant = await zoomDroite();
  const centreCellule = (cle) => evaluate(`(() => { const r = document.querySelector('.rv-vue [data-cle="${cle}"][data-colonne="Engagé"]')?.getBoundingClientRect(); return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null; })()`);
  const a1 = await centreCellule("atl-1.1"), a2 = await centreCellule("atl-1.2");
  if (a1 && a2) {
    await e.clickAt(a1.x, a1.y);
    await sleep(300);
    await toucher("Escape");
    await e.mouse("mouseMoved", a2.x, a2.y);
    await e.mouse("mousePressed", a2.x, a2.y, { buttons: 1, modifiers: MAJ });
    await e.mouse("mouseReleased", a2.x, a2.y, { modifiers: MAJ });
  }
  const stats = await until(`!!${essai("stats-selection")}`, 3000);
  await sleep(300);
  const zoomApres = await zoomDroite();
  const largeur = await evaluate("innerWidth");
  constater("pied (constat 13) : zoom calé au bord droit, immobile quand les statistiques de la sélection paraissent", !!stats && zoomAvant !== null && zoomAvant === zoomApres && largeur - zoomAvant <= 16, `zoom à droite x = ${zoomAvant} puis ${zoomApres} (fenêtre ${largeur}) ; statistiques ${stats ? "affichées" : "absentes"}`);
  await deux("pied-selection");
  await toucher("Escape");

  // Onglet de tableau (constat 15) : l'onglet répond tout de suite, le tableau courant s'estompe, le nouveau entre en fondu.
  const ongletRisques = parTexte('[role="tab"]', "T_Risques");
  // Relevé dans la page, image par image : appui, onglet choisi (avec le tableau courant estompé), nouveau tableau affiché.
  await evaluate(`(() => { const o = () => ${ongletRisques}; const r = window.releveOnglet = { appui: 0, choisi: 0, estompe: false, tableau: 0 }; document.addEventListener("pointerdown", () => { r.appui = performance.now(); const suivre = () => { const t = performance.now(); if (!r.choisi && o()?.getAttribute("aria-selected") === "true") { r.choisi = t; r.estompe = document.querySelector(".rv-vue").getAnimations().length > 0; } if (document.querySelector('.rv-vue [role="grid"]')?.getAttribute("aria-label") === "Tableau T_Risques") r.tableau = t; else requestAnimationFrame(suivre); }; requestAnimationFrame(suivre); }, { capture: true, once: true }); return true; })()`);
  await click(ongletRisques);
  await capture("sombre-onglet-reponse");
  await exiger("tableau T_Risques affiché", `document.querySelector('.rv-vue [role="grid"]')?.getAttribute("aria-label") === "Tableau T_Risques"`);
  const releve = await evaluate("window.releveOnglet");
  constater("onglet de tableau (constat 15) : l'onglet répond en moins de 100 ms, le tableau s'estompe, puis le nouveau entre en fondu", releve.choisi > 0 && releve.choisi - releve.appui < 100 && releve.estompe && releve.tableau > releve.choisi, `onglet choisi à ${Math.round(releve.choisi - releve.appui)} ms de l'appui (tableau ${releve.estompe ? "estompé" : "non estompé"}), T_Risques affiché à ${Math.round(releve.tableau - releve.appui)} ms`);
  await transition();
  await deux("exemple-risques");

  // Version comparée au clavier (Alt+← / Alt+→), mesurée trois fois : de l'appui à l'image où le libellé du sélecteur a changé ; Event Timing donne le traitement synchrone de l'appui (rendu React compris) et l'appui jusqu'à l'image suivante.
  await evaluate(`(() => {
    const libelle = () => document.querySelector('[data-essai="versions"]')?.getAttribute("aria-label") ?? "";
    window.mesuresVersion = [];
    window.evenementsVersion = [];
    new PerformanceObserver((liste) => { for (const e of liste.getEntries()) if (e.name === "keydown") window.evenementsVersion.push({ traitement: Math.round(e.processingEnd - e.processingStart), image: Math.round(e.duration) }); }).observe({ type: "event", durationThreshold: 16 });
    document.addEventListener("keydown", (ev) => {
      if (!ev.altKey || (ev.key !== "ArrowLeft" && ev.key !== "ArrowRight")) return;
      const t0 = ev.timeStamp, avant = libelle();
      const suivre = () => { if (libelle() !== avant) window.mesuresVersion.push(Math.round(performance.now() - t0)); else if (performance.now() - t0 < 2000) requestAnimationFrame(suivre); };
      requestAnimationFrame(suivre);
    }, { capture: true });
    return true;
  })()`);
  // Sur T_CAT, le plus gros tableau de la démonstration, volet ancré ouvert.
  await click(parTexte('[role="tab"]', "T_CAT"));
  await exiger("tableau T_CAT affiché (mesure des versions)", `document.querySelector('.rv-vue [role="grid"]')?.getAttribute("aria-label") === "Tableau T_CAT"`);
  await sleep(800);
  for (const touche of ["ArrowLeft", "ArrowRight", "ArrowLeft"]) {
    await evaluate(`document.querySelector(".rv-vue .te-defilement")?.focus(); true`);
    await toucher(touche, ALT);
    await sleep(900);
  }
  await toucher("ArrowRight", ALT);
  await sleep(600);
  const mesuresVersion = await evaluate("window.mesuresVersion");
  const evenementsVersion = await evaluate("window.evenementsVersion");
  constater("version comparée au clavier (Alt+← / Alt+→) : le libellé du sélecteur change en moins de 100 ms, trois fois", mesuresVersion.length === 4 && mesuresVersion.slice(0, 3).every((m) => m < 100), `appui → libellé changé : ${mesuresVersion.join(", ")} ms ; Event Timing (traitement synchrone / appui → image) : ${evenementsVersion.map((e) => `${e.traitement}/${e.image}`).join(", ")} ms`);

  // Retour au dossier du parcours : l'accueil nomme l'exemple sans chemin technique.
  await click(essai("accueil"));
  await exiger("accueil de la démonstration", `document.querySelectorAll('[data-essai="classeurs"] .ec-option').length === 3`);
  constater("exemple : l'accueil nomme « Exemple de démonstration », sans chemin technique", await evaluate(`${essai("dossier")}.textContent.includes("Exemple de démonstration")`), await evaluate(`${essai("dossier")}.textContent`));
  await transition();
  await click(`document.querySelector('button[aria-label="Changer de dossier"]')`);
  await exiger("saisie d'un chemin", `!!document.querySelector(".ac-chemin input")`);
  await saisir(".ac-chemin input", dossier);
  await click(essai("ouvrir-chemin"));
  await exiger("dossier du parcours rouvert", `!!(${option('[data-essai="classeurs"]', NOMS["10"])})`);

  // Ajout par glisser-déposer : deux classeurs et un .txt déposés sur l'accueil ; voile, liste du dossier complétée, .txt refusé et nommé.
  const ajouts = `${atelier}\\essai\\Ajouts`;
  await mkdir(ajouts, { recursive: true });
  const JUILLET = "Suivi coûts projet ATLAS - 2026-07.xlsx", REVISION = "Suivi coûts projet ATLAS - 2026-09 (révision).xlsx", NOTES = "notes de réunion.txt", ABIME = "Classeur abîmé.xlsx";
  await copyFile(`${projet}\\essais\\jeu-essai\\${NOMS["08"]}`, `${ajouts}\\${JUILLET}`);
  await utimes(`${ajouts}\\${JUILLET}`, new Date("2026-08-04T17:30:00"), new Date("2026-08-04T17:30:00"));
  await copyFile(`${projet}\\essais\\jeu-essai\\${NOMS["09"]}`, `${ajouts}\\${REVISION}`);
  await utimes(`${ajouts}\\${REVISION}`, new Date("2026-08-20T17:30:00"), new Date("2026-08-20T17:30:00"));
  await writeFile(`${ajouts}\\${NOTES}`, "Notes de réunion fictives.");
  await writeFile(`${ajouts}\\${ABIME}`, "Ceci n'est pas un classeur.");
  const deposes = [JUILLET, REVISION, NOTES].map((n) => `${ajouts}\\${n}`);
  const champAjout = async (fichiers) => {
    const { root } = await send("DOM.getDocument", {});
    const { nodeId } = await send("DOM.querySelector", { nodeId: root.nodeId, selector: '[data-essai="champ-ajout"]' });
    await send("DOM.setFileInputFiles", { nodeId, files: fichiers });
  };
  const centrePage = await evaluate("({ x: Math.round(innerWidth / 2), y: Math.round(innerHeight / 2) })");
  const glisser = (type) => send("Input.dispatchDragEvent", { type, x: centrePage.x, y: centrePage.y, data: { items: [], files: deposes, dragOperationsMask: 1 } });
  let voie = "glisser-déposer simulé (Input.dispatchDragEvent)";
  try {
    await glisser("dragEnter");
    await glisser("dragOver");
  } catch (erreur) {
    voie = `glisser simulé refusé par DevTools (${erreur.message})`;
  }
  const voileVu = await until(`!!${essai("voile-depot")}`, 2000);
  if (voileVu) {
    await sleep(500);
    await capture("sombre-accueil-depot-voile");
    await glisser("dragOver");
  }
  constater("dépôt : voile « Déposez vos classeurs Excel » sur toute la page pendant le glisser", !!voileVu && (await evaluate(`${essai("voile-depot")}?.textContent.includes("Déposez vos classeurs Excel") ?? false`)), voie);
  if (voileVu) await glisser("drop").catch((erreur) => { voie += ` ; dépôt refusé (${erreur.message})`; });
  let ajoutes = await until(`document.querySelectorAll('[data-essai="marque-ajoute"]').length === 2`, 4000);
  if (!ajoutes) {
    voie += " ; fichiers passés au bouton « Ajouter des classeurs… » (DOM.setFileInputFiles)";
    if (await evaluate(`!!${essai("voile-depot")}`)) await glisser("dragCancel").catch(() => undefined);
    await champAjout(deposes);
    ajoutes = await until(`document.querySelectorAll('[data-essai="marque-ajoute"]').length === 2`, 4000);
  }
  const listeAjouts = await evaluate(`[...document.querySelectorAll('[data-essai="classeurs"] .ec-option')].map((o) => o.dataset.cle)`);
  const refusTxt = await until(`[...document.querySelectorAll(".message")].some((m) => m.textContent.includes(${texte(NOTES)}) && m.textContent.includes("refusé"))`, 3000);
  constater("ajout : les deux classeurs rejoignent la liste du dossier ouvert, marqués « ajouté », triés par date ; le .txt est refusé et nommé", !!ajoutes && listeAjouts.includes(JUILLET) && listeAjouts.includes(REVISION) && listeAjouts.includes(NOMS["10"]) && listeAjouts.at(-1) === JUILLET && !!refusTxt, `${voie} ; ${listeAjouts.join(" | ")}`);
  await deux("accueil-ajouts");
  await champAjout([`${ajouts}\\${JUILLET}`]);
  constater("ajout : un classeur déjà dans la liste (même nom, taille, date) n'est pas repris", !!(await until(`[...document.querySelectorAll(".message")].some((m) => m.textContent.includes("Déjà dans la liste"))`, 3000)) && (await compter('[data-essai="marque-ajoute"]')) === 2);
  await click(`${option('[data-essai="classeurs"]', JUILLET)}.querySelector('[data-essai="retirer-ajout"]')`);
  const retireAjout = await until(`!(${option('[data-essai="classeurs"]', JUILLET)})`, 3000);
  await click(parTexte(".message-action", "Annuler"));
  const remisAjout = await until(`!!(${option('[data-essai="classeurs"]', JUILLET)})`, 3000);
  constater("ajout : un classeur ajouté se retire de la liste (croix au survol) et revient par « Annuler »", !!retireAjout && !!remisAjout);
  // Panneaux de l'accueil à la hauteur de leur contenu (constat 35), à 1600 et 2560 px.
  const panneaux = await evaluate(`(() => { const p = document.querySelector(".ac-classeurs"); const contenu = [...p.children].reduce((n, x) => n + x.scrollHeight, 0); const f = document.querySelector(".ac-detail, .ac-attente"); return { panneau: Math.round(p.getBoundingClientRect().height), contenu, fiche: Math.round(f.getBoundingClientRect().height), ficheContenu: f.scrollHeight, fenetre: innerHeight }; })()`);
  constater("accueil (constat 35) : panneaux à la hauteur de leur contenu, sans cadre vide", panneaux.panneau <= panneaux.contenu + 4 && panneaux.fiche <= panneaux.ficheContenu + 4 && panneaux.panneau < panneaux.fenetre - 200, JSON.stringify(panneaux));
  await send("Emulation.setDeviceMetricsOverride", { width: 2560, height: 1440, deviceScaleFactor: 1, mobile: false });
  await sleep(600);
  await capture("sombre-accueil-2560");
  await send("Emulation.clearDeviceMetricsOverride");
  await sleep(400);
  // Classeur illisible (constat 26) : erreur avec « Réessayer » et « Choisir un autre classeur ».
  await champAjout([`${ajouts}\\${ABIME}`]);
  await exiger("classeur abîmé ajouté", `!!(${option('[data-essai="classeurs"]', ABIME)})`);
  await click(option('[data-essai="classeurs"]', ABIME));
  await exiger("classeur illisible : erreur à l'écran", `!!${essai("erreur-classeur")}`);
  const sortiesIllisible = await evaluate(`({ reessayer: !!${parTexte(`[data-essai="erreur-classeur"] button`, "Réessayer")}, autre: !!${essai("autre-classeur")} })`);
  await deux("accueil-classeur-illisible");
  await click(essai("autre-classeur"));
  constater("classeur illisible (constat 26) : « Réessayer » et « Choisir un autre classeur » (focus à la liste)", sortiesIllisible.reessayer && sortiesIllisible.autre && (await evaluate(`document.activeElement?.matches('[data-essai="classeurs"]') ?? false`)), JSON.stringify(sortiesIllisible));
  await click(`${option('[data-essai="classeurs"]', ABIME)}.querySelector('[data-essai="retirer-ajout"]')`);
  await exiger("classeur abîmé retiré", `!(${option('[data-essai="classeurs"]', ABIME)})`);

  const texteAccueil = await evaluate(`document.querySelector(".ac-corps").innerText`);
  constater("typographie (constat 23) : accueil sans espace ordinaire avant « : ; ? ! » ni dans « »", !/ [:;?!»]|« /.test(texteAccueil), (texteAccueil.match(/.{0,20}( [:;?!»]|« ).{0,20}/) ?? [""])[0]);
  // Dossiers récents : un second dossier ouvert après le premier ; liste en tête de l'écran d'ouverture, retrait puis « Annuler », épingle, premier dossier rouvert d'un clic avec ses classeurs ajoutés.
  const boreal = `${atelier}\\essai\\Suivi BOREAL`;
  const CLASSEUR_BOREAL = "Suivi coûts projet BOREAL - 2026-10.xlsx";
  await mkdir(boreal, { recursive: true });
  await copyFile(`${projet}\\essais\\jeu-essai\\${NOMS["09"]}`, `${boreal}\\${CLASSEUR_BOREAL}`);
  await click(`document.querySelector('button[aria-label="Changer de dossier"]')`);
  await exiger("saisie d'un chemin (dossiers récents)", `!!document.querySelector(".ac-chemin input")`);
  await saisir(".ac-chemin input", boreal);
  await click(essai("ouvrir-chemin"));
  await exiger("second dossier ouvert", `!!(${option('[data-essai="classeurs"]', CLASSEUR_BOREAL)})`);
  await transition();
  await click(`document.querySelector('button[aria-label="Changer de dossier"]')`);
  await exiger("saisie d'un chemin, dossiers récents listés", `document.querySelectorAll('[data-essai="dossier-recent"]').length >= 2`);
  const recent = (nom) => `[...document.querySelectorAll('[data-essai="dossier-recent"]')].find((x) => x.textContent.includes(${texte(nom)}))`;
  const listeRecents = () => evaluate(`[...document.querySelectorAll('[data-essai="dossier-recent"]')].map((x) => x.textContent)`);
  const recentsAvant = await listeRecents();
  constater("dossiers récents : chaque dossier ouvert y entre, le plus récent en tête, avec la date d'ouverture et la dernière revue", recentsAvant[0].includes("Suivi BOREAL") && recentsAvant[1].includes("Suivi ATLAS") && recentsAvant[1].includes("revue") && recentsAvant.every((t) => /Ouvert le/.test(t)), recentsAvant.join(" | "));
  await deux("accueil-recents");
  await click(`${recent("Suivi BOREAL")}.querySelector('[data-essai="retirer-recent"]')`);
  const recentRetire = await until(`!${recent("Suivi BOREAL")}`, 3000);
  await click(`[...document.querySelectorAll(".message")].filter((m) => m.textContent.includes("retiré des dossiers récents")).at(-1)?.querySelector(".message-action")`);
  const recentRemis = await until(`!!${recent("Suivi BOREAL")}`, 3000);
  constater("dossiers récents : un dossier retiré de la liste revient par « Annuler » (rien n'est touché sur le disque)", !!recentRetire && !!recentRemis);
  await click(`${recent("Suivi ATLAS")}.querySelector('[data-essai="epingler-recent"]')`);
  constater("dossiers récents : un dossier épinglé passe en tête", !!(await until(`[...document.querySelectorAll('[data-essai="dossier-recent"]')][0]?.textContent.includes("Suivi ATLAS")`, 3000)));
  await click(`${recent("Suivi ATLAS")}.querySelector(".ac-recent-ouvrir")`);
  await exiger("premier dossier rouvert depuis la liste", `!!(${option('[data-essai="classeurs"]', NOMS["10"])})`);
  const ajoutsRepris = await until(`document.querySelectorAll('[data-essai="marque-ajoute"]').length === 2`, 3000);
  // Une poignée venue d'un dépôt simulé par DevTools ne se relit pas (SecurityError de getFile) : l'outil doit alors nommer les classeurs à rajouter, avec le motif.
  const aRajouter = ajoutsRepris ? "" : await evaluate(`[...document.querySelectorAll(".message")].map((m) => m.textContent).find((t) => t.includes("Classeurs à rajouter") && t.includes(${texte(JUILLET)}) && t.includes(${texte(REVISION)})) ?? ""`);
  constater("dossiers récents : le premier dossier rouvert d'un clic ; ses classeurs ajoutés repris par leur poignée, ou nommés « à rajouter » avec le motif quand la poignée ne se relit pas", !!ajoutsRepris || aRajouter !== "", ajoutsRepris ? "2 classeurs ajoutés repris par leur poignée" : `poignées du dépôt simulé non relues : ${aRajouter.slice(0, 220)}`);
  if (!ajoutsRepris) await champAjout([`${ajouts}\\${JUILLET}`, `${ajouts}\\${REVISION}`]);
  await exiger("classeurs ajoutés de nouveau dans la liste", `document.querySelectorAll('[data-essai="marque-ajoute"]').length === 2`);
  await deux("accueil-recent-rouvert");

  // Revue montée sur un classeur ajouté, face à un autre classeur ajouté comme version comparée ; attente nommée (constat 18), pivot en mots du métier (constat 24), focus au tableau (constat 21).
  await click(option('[data-essai="classeurs"]', REVISION));
  await exiger("classeur ajouté lu : « Nouvelle revue »", `!!${essai("nouvelle-revue")}`);
  await click(essai("nouvelle-revue"));
  await exiger("montage sur le classeur ajouté", etape("tableau"));
  await transition();
  await click(option('[data-essai="tableaux-principal"]', "T_CAT"));
  await suivant("version");
  await click(option('[data-essai="classeurs-compares"]', JUILLET));
  await exiger("T_CAT repris dans le classeur ajouté", `${essai("tableau-repris")}?.textContent.includes("T_CAT")`);
  await suivant("colonnes");
  await suivant("pivot");
  await exiger("pivot proposé (classeurs ajoutés)", `!!document.querySelector('[data-essai="candidats-pivot"] .ec-option.choisie')`);
  const textePivot = await evaluate(`document.querySelector('[data-essai="candidats-pivot"] .ec-option.choisie small').textContent`);
  constater("pivot (constat 24) : « Unique dans les deux versions · … des lignes rapprochées »", textePivot.startsWith("Unique dans les deux versions") && textePivot.includes("des lignes rapprochées"), textePivot);
  await deux("montage-pivot-mots");
  await click(essai("etape-suivante"));
  const attenteOuverture = await evaluate(`(${essai("etape-suivante")}?.dataset.attente ?? "") || (${essai("grille")} ? "revue déjà ouverte" : "")`);
  await exiger("revue montée avec un classeur ajouté comme version comparée", `!!${essai("grille")}`, 15000);
  constater("« Ouvrir la revue » (constat 18) : attente nommée dès le clic", attenteOuverture !== "", attenteOuverture);
  const versionsAjout = await versionsDeLaRevue();
  constater("revue montée sur un classeur ajouté, face à un classeur ajouté comme version comparée", versionsAjout === "Juillet 2026", versionsAjout);
  constater("arrivée sur la revue (constat 21) : focus au tableau, flèches actives sans Tab", !!(await until(`document.activeElement?.classList.contains("te-defilement") ?? false`, 3000)), await evaluate(`document.activeElement?.className ?? ""`));
  await deux("revue-classeur-ajoute");

  // 12. Bascule d'habillage, mouvement réduit
  await transition();
  await click(essai("accueil"));
  await exiger("retour à l'accueil", `document.querySelectorAll('[data-essai="classeurs"] .ec-option').length >= 3`);
  await transition();
  await sleep(500);
  await trois("transition-habillage", () => click(essai("habillage")), "document.documentElement.dataset.habillage === 'clair'", 170);
  constater("habillage clair retenu", (await evaluate(`localStorage.getItem("comparateur-excel.habillage")`)) === "clair");
  await click(essai("habillage"));
  await until("document.documentElement.dataset.habillage === 'sombre'", 3000);
  await sleep(600);
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await click(option('[data-essai="classeurs"]', archive));
  await exiger("classeur 08 lu", `!!${essai("nouvelle-revue")}`);
  await trois("reduit-accueil-montage", () => click(essai("nouvelle-revue")), etape("tableau"), 60);
  const transformation = await evaluate(`getComputedStyle(document.querySelector(".ec-option")).transform`);
  constater("mouvement réduit : liste sans glissement", transformation === "none", transformation);
  await click(essai("quitter-montage"));
  await send("Emulation.setEmulatedMedia", { features: [] });

  // Galerie
  await e.goto(`${page}#galerie`);
  constater("#galerie garde la galerie du lot L0", !!(await until(`!!document.querySelector(".galerie")`, 4000)));
} catch (erreur) {
  constater("scénario interrompu", false, erreur.message);
}

// Le chemin introuvable saisi exprès laisse son refus dans le journal du navigateur.
const erreurs = e.errors.filter((m) => !m.includes("essai/Introuvable"));
constater("aucune erreur dans la page", erreurs.length === 0, erreurs.join(" | "));
veille.close();
await e.close();
const echecs = constats.filter((c) => c.startsWith("ÉCHEC")).length;
console.log(`${constats.length - echecs} constats OK sur ${constats.length} ; captures : ${captures}`);
process.exitCode = echecs ? 1 : 0;
