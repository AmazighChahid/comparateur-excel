import { copyFile, mkdir, readdir, readFile, rm, utimes, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { launch, sleep } from "./cdp.mjs";

const projet = fileURLToPath(new URL("..", import.meta.url)).replace(/\\$/, "");
const atelier = `${process.env.LOCALAPPDATA}\\Temp\\cmpxl-l12`;
const page = `file:///${`${atelier}\\dist\\index.html`.replace(/\\/g, "/").replace(/ /g, "%20")}`;
const dossier = `${atelier}\\essai\\Suivi ATLAS`;
const captures = `${atelier}\\captures`;
const telechargements = `${atelier}\\telechargements`;
const NOMS = { "08": "Suivi coûts projet ATLAS - 2026-08.xlsx", "09": "Suivi coûts projet ATLAS - 2026-09.xlsx", "10": "Suivi coûts projet ATLAS - 2026-10.xlsx" };
const DATES = { "08": "2026-09-04T17:30:00", "09": "2026-10-05T17:30:00", "10": "2026-11-04T17:30:00" };
const ALT = 1, CTRL = 2, MAJ = 8;
const constats = [];
// Table des raccourcis lue dans la source : chaque ligne doit être jouée.
const TABLE = [...(await readFile(`${projet}\\source\\src\\aide\\raccourcis.ts`, "utf8")).matchAll(/\{ touches: "([^"]+)", action: "[^"]+", ecran: "([a-z]+)" \}/g)].map((m) => `${m[2]}|${m[1]}`);
const joues = new Map();

await rm(`${atelier}\\essai`, { recursive: true, force: true });
for (const d of [captures, telechargements, `${atelier}\\profil`]) await rm(d, { recursive: true, force: true });
for (const d of [dossier, captures, telechargements]) await mkdir(d, { recursive: true });
for (const [mois, nom] of Object.entries(NOMS)) {
  await copyFile(`${projet}\\essais\\jeu-essai\\${nom}`, `${dossier}\\${nom}`);
  await utimes(`${dossier}\\${nom}`, new Date(DATES[mois]), new Date(DATES[mois]));
}
// Revue de démonstration voisine de la page (« Essayer avec l'exemple ») : copie de essais\jeu-essai\Démonstration, posée dans « Exemple » à côté de la page.
const demonstration = `${atelier}\\dist\\Exemple\\Démonstration`;
await rm(`${atelier}\\dist\\Exemple`, { recursive: true, force: true });
await mkdir(demonstration, { recursive: true });
for (const nom of await readdir(`${projet}\\essais\\jeu-essai\\Démonstration`)) await copyFile(`${projet}\\essais\\jeu-essai\\Démonstration\\${nom}`, `${demonstration}\\${nom}`);

let e = await launch({ port: 9352, profile: `${atelier}\\profil`, width: 1600, height: 1000, args: ["--allow-file-access-from-files"] });
const bruit = (m) => m.includes("dist/Exemple/");

const constater = (libelle, vrai, detail = "") => {
  constats.push(`${vrai ? "OK  " : "ÉCHEC"} ${libelle}${detail !== "" ? ` : ${detail}` : ""}`);
  console.log(constats.at(-1));
};
const capture = (nom) => e.screenshot(`${captures}\\${nom}.png`);
const exiger = async (libelle, expression, delai = 8000) => {
  const valeur = await e.until(expression, delai);
  if (!valeur) {
    await capture(`echec-${constats.length}`);
    constater(libelle, false, `jamais vrai : ${expression}${e.errors.filter((m) => !bruit(m)).length ? ` ; erreurs : ${e.errors.filter((m) => !bruit(m)).join(" | ")}` : ""}`);
    throw new Error(`Arrêt : ${libelle}`);
  }
  return valeur;
};
const deux = async (nom, attente = 700) => {
  await sleep(attente);
  await capture(`sombre-${nom}`);
  await e.evaluate(`document.documentElement.dataset.habillage = "clair"`);
  await sleep(450);
  await capture(`clair-${nom}`);
  await e.evaluate(`document.documentElement.dataset.habillage = "sombre"`);
  await sleep(150);
};
const essai = (nom) => `document.querySelector('[data-essai="${nom}"]')`;
const texte = (s) => JSON.stringify(s);
const option = (conteneur, cle) => `[...document.querySelectorAll('${conteneur} .ec-option')].find((o) => o.dataset.cle === ${texte(cle)})`;
const parTexte = (selecteur, contenu) => `[...document.querySelectorAll('${selecteur}')].find((x) => x.textContent.includes(${texte(contenu)}))`;
const NOMMEES = { Enter: [13, "Enter", "\r"], Escape: [27, "Escape"], Tab: [9, "Tab"], " ": [32, "Space", " "], ArrowDown: [40, "ArrowDown"], ArrowUp: [38, "ArrowUp"], ArrowLeft: [37, "ArrowLeft"], ArrowRight: [39, "ArrowRight"], Home: [36, "Home"], End: [35, "End"], Delete: [46, "Delete"], Backspace: [8, "Backspace"], F1: [112, "F1"], F2: [113, "F2"], F5: [116, "F5"], F7: [118, "F7"], F10: [121, "F10"], "?": [188, "Comma", "?"], ",": [188, "Comma", ","], "+": [187, "Equal", "+"], "-": [54, "Digit6", "-"], ".": [190, "Period", "."], "0": [48, "Digit0", "0"] };
/** Frappe réelle (keyDown avec texte, ou rawKeyDown sous Ctrl/Alt) ; une lettre seule s'écrit en minuscule. */
const toucher = async (nom, modifiers = 0, type = "les deux") => {
  const [code, codeNom, caractere] = NOMMEES[nom] ?? [nom.toUpperCase().charCodeAt(0), `Key${nom.toUpperCase()}`, modifiers & MAJ ? nom.toUpperCase() : nom];
  const key = NOMMEES[nom] ? nom : caractere;
  const avecTexte = caractere && !(modifiers & (CTRL | ALT));
  if (type !== "relache") await e.send("Input.dispatchKeyEvent", { type: avecTexte ? "keyDown" : "rawKeyDown", key, code: codeNom, windowsVirtualKeyCode: code, modifiers, ...(avecTexte ? { text: caractere } : {}) });
  if (type !== "appui") await e.send("Input.dispatchKeyEvent", { type: "keyUp", key, code: codeNom, windowsVirtualKeyCode: code, modifiers });
  await sleep(60);
};
const transition = () => sleep(450);
const suivant = async (id) => {
  const fin = Date.now() + 12000;
  while (Date.now() < fin) {
    await e.click(essai("etape-suivante"));
    if (await e.until(`!!${essai(`etape-${id}`)}`, 4000)) { await transition(); return; }
  }
  await exiger(`étape « ${id} » affichée`, `!!${essai(`etape-${id}`)}`, 100);
};
const choisirDansListe = async (declencheur, libelle) => {
  await e.click(declencheur);
  await exiger(`liste ouverte pour « ${libelle} »`, `!!(${parTexte(".liste-options .option", libelle)})`);
  await e.click(parTexte(".liste-options .option", libelle));
  await e.until(`!document.querySelector(".liste-options")`, 2000);
};
const message = (contenu, delai = 8000) => e.until(`${parTexte(".message", contenu)}?.textContent`, delai);
/** Joue une ligne de RACCOURCIS : `jeu` rend [vrai, détail]. */
const jouer = async (ecran, touches, jeu) => {
  let resultat;
  try { resultat = await jeu(); } catch (erreur) { resultat = [false, erreur.message]; }
  joues.set(`${ecran}|${touches}`, resultat[0]);
  constater(`raccourci ${ecran} « ${touches} »`, resultat[0], resultat[1] ?? "");
};
/** Second jeu d'une ligne déjà jouée (touche partagée par la grille et les annotations) : la ligne n'est tenue que si les deux jeux le sont. */
const jouerAussi = async (ecran, touches, quoi, jeu) => {
  let resultat;
  try { resultat = await jeu(); } catch (erreur) { resultat = [false, erreur.message]; }
  joues.set(`${ecran}|${touches}`, (joues.get(`${ecran}|${touches}`) ?? true) && resultat[0]);
  constater(`raccourci ${ecran} « ${touches} » (${quoi})`, resultat[0], resultat[1] ?? "");
};
const actif = () => e.evaluate(`(() => { const a = document.activeElement; return a ? (a.dataset.essai ?? a.getAttribute("aria-label") ?? a.tagName) : ""; })()`);
const celluleActive = () => e.evaluate(`document.querySelector(".rv-vue .te-defilement")?.getAttribute("aria-activedescendant") ?? ""`);
const rect = (expression) => e.evaluate(`(() => { const r = (${expression})?.getBoundingClientRect(); return r ? { x: r.left, y: r.top, d: r.right, b: r.bottom } : null; })()`);
const PALETTE = `document.querySelector('[data-essai="palette-commandes"]')`;
const PREMIERE = `document.querySelector('[data-essai="palette-commandes"] [role="option"][aria-selected="true"]')?.dataset.id`;
/** Ouvre la palette au clavier, saisit, attend la première commande ; rend son id. */
const chercher = async (saisie) => {
  // Une palette en train de se fermer (Échap, commande lancée) n'est plus celle qu'on interroge.
  if (await e.evaluate(`!!${PALETTE} && document.activeElement?.getAttribute("role") !== "combobox"`)) await e.until(`!${PALETTE}`, 2000);
  if (!(await e.evaluate(`!!${PALETTE}`))) {
    await toucher("k", CTRL);
    await exiger("palette ouverte", `!!${PALETTE} && document.activeElement?.getAttribute("role") === "combobox"`);
  }
  await e.fill(saisie);
  await e.until(`/^\\d+ résultat/.test(document.querySelector(".cm-compte")?.textContent ?? "") || !!${essai("palette-vide")}`, 3000);
  await sleep(150);
  return e.evaluate(PREMIERE);
};
/** Entrée sur la commande en tête : la palette se ferme, la commande part. */
const executerPremiere = async () => {
  await toucher("Enter");
  await e.until(`!${PALETTE}`, 2000);
  await sleep(350);
};
/** Exécute par la palette la commande d'id `id`, cherchée par son libellé. */
const commander = async (id, saisie) => {
  const premiere = await chercher(saisie);
  if (premiere !== id) {
    const cible = `[...document.querySelectorAll('[data-essai="palette-commandes"] [role="option"]')].find((o) => o.dataset.id === ${texte(id)})`;
    if (!(await e.evaluate(`!!${cible}`))) {
      await capture(`echec-commande-${constats.length}`);
      throw new Error(`« ${saisie} » : ${id} absente, en tête ${premiere}`);
    }
    await e.click(cible);
  } else await toucher("Enter");
  await e.until(`!${PALETTE}`, 2000);
  await sleep(350);
};
const fichierRecu = async (filtre, delai = 20000) => {
  const fin = Date.now() + delai;
  while (Date.now() < fin) {
    const nom = (await readdir(telechargements)).find((n) => filtre(n) && !n.endsWith(".crdownload"));
    if (nom) { await sleep(300); return nom; }
    await sleep(150);
  }
  return null;
};
/** Trois captures d'une animation (début, milieu, fin) comptées depuis un signal dans la page. */
const trois = async (nom, declencher, signal, milieu = 120) => {
  await declencher();
  const limite = Date.now() + 4000;
  while (!(await e.evaluate(signal))) { if (Date.now() > limite) throw new Error(`${nom} : signal absent (${signal})`); await sleep(1); }
  const t0 = Date.now(), temps = [];
  for (const [suffixe, attente] of [["1-debut", 0], ["2-milieu", milieu], ["3-fin", 900]]) {
    await sleep(Math.max(0, attente - (Date.now() - t0)));
    temps.push(Date.now() - t0);
    const { data } = await e.send("Page.captureScreenshot", { format: "png", optimizeForSpeed: true });
    await writeFile(`${captures}\\${nom}-${suffixe}.png`, Buffer.from(data, "base64"));
  }
  console.log(`     ${nom} : captures à ${temps.join(", ")} ms du signal`);
};
const ajouterTableau = async (tableau, tableauCompare) => {
  await e.click(`document.querySelector('[data-essai="pied-revue"] button[aria-label="Ajouter un tableau"]')`);
  await exiger("montage d'un tableau ouvert", `!!${essai("etape-tableau")}`);
  await transition();
  await e.click(option('[data-essai="tableaux-principal"]', tableau));
  await suivant("version");
  if (tableauCompare) await e.click(option('[data-essai="tableaux-compares"]', tableauCompare));
  await suivant("colonnes");
  await suivant("pivot");
  await e.click(essai("etape-suivante"));
  await exiger(`onglet ${tableau} ajouté`, `${parTexte('[role="tab"]', tableau)}?.getAttribute("aria-selected") === "true"`);
  await transition();
};

const erreursAvant = [];
/** Second lancement sur le même profil : Edge fermé (le brouillon est déjà gardé), puis relancé. */
const relancer = async () => {
  erreursAvant.push(...e.errors);
  await e.close();
  await sleep(1500);
  e = await launch({ port: 9352, profile: `${atelier}\\profil`, width: 1600, height: 1000, args: ["--allow-file-access-from-files"] });
  await e.goto(page);
  return e;
};

await e.goto(page);
await e.send("Browser.grantPermissions", { permissions: ["clipboardReadWrite", "clipboardSanitizedWrite"] });
await e.downloads(telechargements);

try {
  // Espaces normales avant « : ; ? ! » ou dans les guillemets, dans le texte d'une surface (U+00A0 attendue).
  const espacesNormales = (selecteur) => e.evaluate(`(document.querySelector(${texte(selecteur)})?.textContent ?? "").match(/.{0,24}( [:;?!]|« | »).{0,8}/g) ?? []`);
  const typographie = async (surface, selecteur) => { const fautes = await espacesNormales(selecteur); constater(`${surface} : espaces insécables avant « : ; ? ! » et dans les guillemets`, fautes.length === 0, fautes.join(" | ")); };
  // 1. Premier lancement, accueil : palette, aide, préférences, feuille
  await exiger("accueil : premier lancement", `!!document.querySelector(".ac-chemin input")`);
  await exiger("accueil : exemple proposé", `!!${essai("essayer-exemple")} && !!${essai("ajouter-classeurs")}`);
  await trois("transition-palette-accueil", () => toucher("k", CTRL), `!!${PALETTE}`, 90);
  await jouer("partout", "Ctrl+K", async () => [await e.evaluate(`!!${PALETTE} && document.activeElement?.getAttribute("role") === "combobox"`), "palette ouverte, curseur dans la saisie"]);
  const idsAccueil = await e.evaluate(`[...document.querySelectorAll('[data-essai="palette-commandes"] [role="option"]')].map((o) => o.dataset.id)`);
  constater("palette sur l'accueil : seules les commandes possibles ici", idsAccueil.includes("action:habillage") && idsAccueil.includes("aide:raccourcis") && !idsAccueil.some((id) => id.startsWith("export:") || id === "action:enregistrer"), idsAccueil.join(", "));
  await deux("palette-accueil");
  await typographie("palette de l'accueil", '[data-essai="palette-commandes"]');
  await jouer("partout", "Échap", async () => { await toucher("Escape"); return [!!(await e.until(`!${PALETTE}`, 2000)), "palette fermée"]; });
  await e.evaluate(`document.activeElement?.blur()`);
  await jouer("partout", "F1", async () => { await toucher("F1"); return [!!(await e.until(`!!${essai("panneau-aide")}`, 2000)), "panneau d'aide ouvert"]; });
  await deux("aide");
  await typographie("panneau d'aide", '[data-essai="panneau-aide"]');
  await toucher("Escape");
  await exiger("panneau d'aide fermé par Échap", `!${essai("panneau-aide")}`);
  await sleep(300);
  constater("aide ouverte sans focus : aucun bouton ne prend le focus à sa fermeture", (await e.evaluate(`document.activeElement === document.body`)), await e.evaluate(`document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.tagName`));
  await jouer("partout", "Ctrl+,", async () => { await toucher(",", CTRL); return [!!(await e.until(`!!${essai("preferences")}`, 2000)), "préférences ouvertes"]; });
  await deux("preferences");
  await typographie("préférences", '[data-essai="preferences"]');
  await e.click(`document.querySelector('[data-essai="preferences"] input')`);
  await e.fill("Claire Martin");
  await toucher("Escape");
  await exiger("préférences fermées", `!${essai("preferences")}`);
  await jouer("partout", "?", async () => { await toucher("?", MAJ); const ok = await e.until(`document.querySelector('[data-essai="raccourcis"] .ai-groupe')?.dataset.ecran === "accueil"`, 2000); return [!!ok, "feuille ouverte, accueil en tête"]; });
  await deux("raccourcis-accueil");
  await typographie("feuille des raccourcis", '[data-essai="raccourcis"]');
  await e.fill("ouvrir la palette");
  constater("feuille : recherche d'un raccourci", !!(await e.until(`document.querySelectorAll('[data-essai="raccourcis"] .ai-ligne').length === 1`, 2000)), await e.evaluate(`document.querySelector('[data-essai="raccourcis"] .ai-ligne')?.textContent`));
  await toucher("Escape");
  await exiger("feuille fermée", `!${essai("raccourcis")}`);
  constater("palette sur l'accueil : aucune commande qui rejoue le clic d'un bouton (ajout de classeurs, exemple)", !idsAccueil.includes("action:ajouter-classeurs") && !idsAccueil.includes("action:exemple"), idsAccueil.join(", "));
  await jouer("partout", "Tab / Maj+Tab", async () => { await e.evaluate(`document.querySelector(".ac-chemin input").focus()`); const a = await actif(); await toucher("Tab"); const b = await actif(); await toucher("Tab", MAJ); return [a !== b && (await actif()) === a, `${a} → ${b} → ${await actif()}`]; });

  // 2. Dossier ouvert : F5, flèches, commandes de l'accueil
  await e.click(`document.querySelector(".ac-chemin input")`);
  await e.fill(dossier);
  await e.click(essai("ouvrir-chemin"));
  await exiger("dossier ouvert", `document.querySelectorAll('[data-essai="classeurs"] .ec-option').length === 3`);
  await jouer("accueil", "F5", async () => { await e.evaluate("document.activeElement.blur()"); await toucher("F5"); return [!!(await message("actualisée")), "liste actualisée"]; });
  await commander("action:actualiser", "actualiser la liste");
  constater("palette : « Actualiser la liste des classeurs » exécutée", !!(await message("actualisée")));
  // Le dossier est oublié : un observateur relève la liste vidée ; s'il n'est pas rouvert de lui-même, il l'est par son chemin.
  await e.evaluate(`window.essaiVide = false; new MutationObserver(() => { if (!document.querySelector('[data-essai="classeurs"] .ec-option')) window.essaiVide = true; }).observe(document.body, { childList: true, subtree: true })`);
  await commander("action:dossier", "changer de dossier");
  constater("palette : « Changer de dossier » exécutée (liste des classeurs vidée)", !!(await e.until(`window.essaiVide`, 3000)));
  await e.until(`!!${essai("dossiers-recents")}`, 3000);
  const idRecent = await chercher("suivi atlas");
  if (idRecent?.startsWith("action:recent-")) await commander(idRecent, "suivi atlas");
  else await toucher("Escape");
  constater("palette : « Ouvrir le dossier récent « Suivi ATLAS » »", !!idRecent?.startsWith("action:recent-") && !!(await e.until(`document.querySelectorAll('[data-essai="classeurs"] .ec-option').length === 3`, 8000)), idRecent ?? "aucune");
  if (!(await e.until(`document.querySelectorAll('[data-essai="classeurs"] .ec-option').length === 3`, 2500))) {
    await e.click(`document.querySelector(".ac-chemin input")`);
    await e.fill(dossier);
    await e.click(essai("ouvrir-chemin"));
    await exiger("dossier rouvert", `document.querySelectorAll('[data-essai="classeurs"] .ec-option').length === 3`);
  }
  await sleep(1500);
  await e.click(option('[data-essai="classeurs"]', NOMS["10"]));
  await jouer("accueil", "↑ / ↓", async () => { await e.evaluate(`${essai("classeurs")}.focus()`); await toucher("ArrowDown"); const bas = await e.evaluate(`document.querySelector('[data-essai="classeurs"] .ec-option.choisie')?.dataset.cle`); await toucher("ArrowUp"); const haut = await e.evaluate(`document.querySelector('[data-essai="classeurs"] .ec-option.choisie')?.dataset.cle`); return [bas === NOMS["09"] && haut === NOMS["10"], `${bas} puis ${haut}`]; });
  await exiger("classeur 10 lu", `!!${essai("nouvelle-revue")}`, 30000);
  await sleep(500);

  // 3. Montage T_CAT 10 / 09 : flèches, Ctrl+Entrée, palette du montage
  await e.click(essai("nouvelle-revue"));
  await exiger("montage ouvert", `!!${essai("etape-tableau")}`);
  await transition();
  await e.click(option('[data-essai="tableaux-principal"]', "T_CAT"));
  await jouer("montage", "↑ / ↓", async () => { await e.evaluate(`${essai("tableaux-principal")}.focus()`); await toucher("ArrowDown"); const bas = await e.evaluate(`document.querySelector('[data-essai="tableaux-principal"] .ec-option.choisie')?.dataset.cle`); await toucher("ArrowUp"); const haut = await e.evaluate(`document.querySelector('[data-essai="tableaux-principal"] .ec-option.choisie')?.dataset.cle`); return [bas !== "T_CAT" && haut === "T_CAT", `${bas} puis ${haut}`]; });
  const idsMontage = (await chercher("annuler")) ?? "";
  constater("palette du montage : « Annuler le montage » proposé", idsMontage === "action:quitter-montage", idsMontage);
  await toucher("Escape");
  await e.until(`!${PALETTE}`, 2000);
  await jouer("montage", "Ctrl+Entrée", async () => { await toucher("Enter", CTRL); return [!!(await e.until(`!!${essai("etape-version")}`, 4000)), "étape « version » affichée"]; });
  await transition();
  await e.click(option('[data-essai="classeurs-compares"]', NOMS["09"]));
  await exiger("T_CAT repris dans 09", `!!${essai("tableau-repris")}`, 30000);
  await suivant("colonnes");
  await suivant("pivot");
  await exiger("pivot proposé", `!!document.querySelector('[data-essai="candidats-pivot"] .ec-option.choisie')`, 30000);
  await e.click(essai("etape-suivante"));
  await exiger("écran de revue ouvert", `!!${essai("grille")} && !!${essai("volet")}`, 20000);

  // 4. Visite du premier affichage : cinq repères, halo comparé aux cibles
  const ecartHalo = (cibles) => e.evaluate(`(() => { const h = document.querySelector('[data-essai="halo-visite"]')?.getBoundingClientRect(); const r = [${cibles}].filter(Boolean).map((x) => x.getBoundingClientRect()); if (!h || !r.length) return null; const u = { x: Math.min(...r.map((q) => q.left)) - 6, y: Math.min(...r.map((q) => q.top)) - 6, d: Math.max(...r.map((q) => q.right)) + 6, b: Math.max(...r.map((q) => q.bottom)) + 6 }; return Math.round(Math.max(Math.abs(h.left - u.x), Math.abs(h.top - u.y), Math.abs(h.right - u.d), Math.abs(h.bottom - u.b))); })()`);
  const CELLULE_ACTIVE = `document.getElementById(document.querySelector(".rv-vue .te-defilement")?.getAttribute("aria-activedescendant") ?? "")`;
  /** Visite entière, repère par repère, halo comparé à ses cibles ; `ou` nomme la revue, `prefixe` les captures. */
  const derouler = async (ou, prefixe) => {
    await exiger(`visite : elle paraît sur la ${ou}`, `${essai("visite")}?.dataset.rang === "0"`, 6000);
    await sleep(1600);
    // Repère 1 : la mini-carte compacte (survol posé par la visite) dans le halo, avec sa cellule à sa gauche.
    const repere1 = await e.evaluate(`(() => { const h = document.querySelector('[data-essai="halo-visite"]')?.getBoundingClientRect(), c = ${essai("mini-carte")}; if (!h || !c) return null; const r = c.getBoundingClientRect(); return { dedans: h.left <= r.left && h.top <= r.top + 1 && h.right >= r.right - 1 && h.bottom >= r.bottom - 1, plusLarge: h.width > r.width + 20, compacte: !c.dataset.deployee }; })()`);
    constater(`${ou}, visite, repère 1 sur 5 : maintenez Ctrl, halo sur une cellule colorée et sa mini-carte compacte`, !!repere1 && repere1.dedans && repere1.plusLarge && repere1.compacte, JSON.stringify(repere1));
    await deux(`${prefixe}-1`, 200);
    if (prefixe === "visite") await trois("transition-visite-halo", () => e.click(essai("visite-suivant")), `${essai("visite")}?.dataset.rang === "1"`, 150);
    else await e.click(essai("visite-suivant"));
    await exiger("visite, repère 2", `${essai("visite")}?.dataset.rang === "1"`);
    await sleep(800);
    const halo2 = await ecartHalo(essai("outil-affichage"));
    constater(`${ou}, visite, repère 2 : filtres et couleurs, halo sur « Affichage », mini-carte refermée`, halo2 !== null && halo2 <= 3 && (await e.evaluate(`!${essai("mini-carte")} && ${essai("visite")}.textContent.includes("Maj")`)), `écart ${halo2} px`);
    await deux(`${prefixe}-2`, 200);
    await e.click(essai("visite-suivant"));
    await exiger("visite, repère 3", `${essai("visite")}?.dataset.rang === "2"`);
    await sleep(600);
    const halo3v = await ecartHalo(essai("volet"));
    constater(`${ou}, visite, repère 3 : halo sur le rail du volet des écarts`, halo3v !== null && halo3v <= 3 && (await e.evaluate(`${essai("volet")}.dataset.replie === "true"`)), `écart ${halo3v} px`);
    await deux(`${prefixe}-3`, 200);
    await e.click(essai("visite-suivant"));
    await exiger("visite, repère 4", `${essai("visite")}?.dataset.rang === "3"`);
    await sleep(1200);
    const halo3 = await ecartHalo(`${essai("etat-enregistrement")}, ${essai("presenter")}`);
    constater(`${ou}, visite, repère 4 : halo sur Enregistrer et Présenter`, halo3 !== null && halo3 <= 3, `écart ${halo3} px`);
    await deux(`${prefixe}-4`, 200);
    await e.click(essai("visite-suivant"));
    await exiger("visite, repère 5", `${essai("visite")}?.dataset.rang === "4"`);
    await sleep(1200);
    const halo4 = await ecartHalo(essai("menu-plus"));
    constater(`${ou}, visite, repère 5 : Ctrl+K, « tout le reste est ici », halo sur le menu « ⋯ », guillemets insécables`, halo4 !== null && halo4 <= 3 && (await e.evaluate(`${essai("visite")}.textContent.includes("Ctrl") && ${essai("visite")}.textContent.includes("«\\u00a0⋯\\u00a0»")`)), `écart ${halo4} px`);
    await deux(`${prefixe}-5`, 200);
    await e.click(essai("visite-suivant"));
    constater(`${ou}, visite terminée par « Terminer »`, !!(await e.until(`!${essai("visite")}`, 2000)));
  };
  await derouler("première revue", "visite");
  await e.mouse("mouseMoved", 20, 600);
  await e.until(`!${essai("mini-carte")}`, 2000);
  const lignesClasseur = await e.evaluate(`document.querySelectorAll(".rv-vue [data-numero]").length`);

  // 5. Astuce du clic droit, à la première rencontre d'une cellule
  await e.mouse("mouseMoved", 900, 500);
  const pointCellule = await e.center(`document.querySelector('.rv-vue [data-cle="atl-1.1"][data-colonne="Statut"], .rv-vue [data-cle][data-colonne]')`);
  await e.mouse("mouseMoved", pointCellule.x, pointCellule.y);
  constater("astuce : clic droit, à la première rencontre d'une cellule", !!(await e.until(`${essai("astuce")}?.dataset.astuce === "clicDroit"`, 3000)));
  await capture("sombre-astuce-clic-droit");
  const traversante = await e.evaluate(`(() => { const a = ${essai("astuce")}.getBoundingClientRect(); return !document.elementFromPoint(a.left + a.width / 2, a.top + a.height / 2)?.closest('[data-essai="astuce"]'); })()`);
  const debutAstuce = Date.now();
  const effacee = await e.until(`!${essai("astuce")}`, 8000);
  constater("astuce : elle laisse passer les clics et s'efface seule en quelques secondes", traversante && !!effacee && Date.now() - debutAstuce < 7000, `${Math.round((Date.now() - debutAstuce) / 100) / 10} s`);

  await ajouterTableau("T_Risques", "TableauRisques");
  await commander("action:ajouter-version", "ajouter une version comparée");
  await exiger("montage d'une version ouvert", `!!${essai("etape-version")}`);
  await transition();
  await e.click(option('[data-essai="classeurs-compares"]', NOMS["08"]));
  await exiger("tableaux de 08 lus", `!!${essai("tableau-repris")} || !!${essai("tableaux-compares")}`, 30000);
  await e.click(parTexte('[role="radio"]', "T_Risques · Août 2026"));
  await exiger("T_Risques en 08 : liste proposée", `!!${essai("tableaux-compares")}`);
  await e.click(option('[data-essai="tableaux-compares"]', "TableauRisques"));
  await suivant("colonnes");
  await choisirDansListe(`document.querySelector('[data-essai="correspondance"] [data-colonne="Pilote du lot"] .liste-declencheur')`, "Responsable");
  await e.click(essai("etape-suivante"));
  await exiger("version 08 ajoutée", `${essai("versions")}?.textContent.includes("Août 2026")`, 20000);
  await transition();

  // 7. Palette sur l'écran de revue : ouverture, recherche, écart visé, tableau, version, colonne
  await e.click(parTexte('[role="tab"]', "T_CAT"));
  await commander((await chercher("face à septembre")) ?? "", "face à septembre");
  await sleep(400);
  await trois("transition-palette", () => toucher("k", CTRL), `!!${PALETTE}`, 40);
  await deux("palette-vide", 300);
  const parcourues = [await e.evaluate(PREMIERE)];
  const entier = `(() => { const c = document.querySelector(".cm-compte"); return !!c && c.scrollWidth <= c.clientWidth + 1; })()`;
  constater("palette sur la revue : aide du pied entière, sans coupure", await e.evaluate(entier), await e.evaluate(`document.querySelector(".cm-compte")?.textContent`));
  for (let i = 0; i < 6; i++) { await toucher("Tab"); parcourues.push(await e.evaluate(PREMIERE)); }
  const sortes = [...new Set(parcourues.map((id) => id?.split(":")[0]))];
  constater("palette sans saisie, Tab de section en section : actions, tableaux, versions, aide ; les écarts attendent une saisie", ["action", "tableau", "version", "aide"].every((x) => sortes.includes(x)) && !sortes.includes("ecart") && parcourues[1] !== parcourues[0], parcourues.join(" → "));
  constater("palette : « enr » met Enregistrer en tête", (await chercher("enr")) === "action:enregistrer");
  await deux("palette-resultats", 300);
  constater("palette : faute de frappe « enregistrr » → Enregistrer", (await chercher("enregistrr")) === "action:enregistrer");
  constater("palette : accents et casse ignorés (« PRESENTER »)", (await chercher("PRESENTER")) === "action:presenter");
  // Plus de 50 écarts dans une section : la tête dit « 50 sur N », le pied « N résultats, 50 affichés ».
  await chercher("atl");
  const comptes = await e.evaluate(`JSON.stringify({ titres: [...document.querySelectorAll(".cm-titre .chiffres")].map((t) => t.textContent), pied: document.querySelector(".cm-compte")?.textContent })`);
  const { titres, pied } = JSON.parse(comptes), sur = titres.map((t) => t.match(/^(\d+) sur (\d+)$/)).filter(Boolean), auPied = pied?.match(/^(\d+) résultats, (\d+) affichés$/);
  constater("palette : compte du pied d'accord avec les sections (« N résultats, M affichés »)", sur.length > 0 && !!auPied && Number(auPied[1]) > Number(auPied[2]) && Number(auPied[1]) >= Number(sur[0][2]) && (await e.evaluate(entier)), comptes);
  await deux("palette-compte", 300);
  await chercher("zzqx");
  constater("palette : aucun résultat dit à l'écran", !!(await e.until(`!!${essai("palette-vide")}`, 2000)));
  await deux("palette-sans-resultat", 300);
  const idEcart = await chercher("wbs 3.1.1");
  const [, , cleVisee, colonneVisee] = (idEcart ?? "").split(":");
  await executerPremiere();
  const visee = await e.until(`(() => { const c = document.querySelector('.rv-vue [data-cle="${cleVisee}"][data-colonne="${colonneVisee}"]'); if (!c) return false; const r = c.getBoundingClientRect(), v = document.querySelector(".rv-vue").getBoundingClientRect(); return r.top >= v.top && r.bottom <= v.bottom; })()`, 4000);
  constater("palette : « wbs 3.1.1 » → l'écart ATL-3.1.1, cellule visée à l'écran", cleVisee === "atl-3.1.1" && !!visee, `${idEcart}`);
  // Statut de l'écart visé (actions `accepter`, `marquerSuivi` de l'état) : le libellé inverse revient à la réouverture de la palette, puis la commande inverse remet l'écart.
  for (const [id, saisie, retour] of [["action:accepter", "accepter l'écart visé", "lever l'acceptation"], ["action:suivre", "marquer l'écart visé à suivre", "retirer le drapeau"]]) {
    await commander(id, saisie);
    await sleep(400);
    const inverse = await chercher(retour);
    await toucher("Escape");
    await e.until(`!${PALETTE}`, 2000);
    if (inverse === id) await commander(id, retour);
    constater(`palette : « ${saisie} » puis « ${retour} »`, inverse === id, inverse ?? "aucune");
  }
  const idRisques = await chercher("risq");
  await executerPremiere();
  constater("palette : « risq » → la comparaison T_Risques, affichée", idRisques?.startsWith("tableau:") && !!(await e.until(`${parTexte('[role="tab"]', "T_Risques")}?.getAttribute("aria-selected") === "true"`, 3000)), idRisques);
  await commander((await chercher("t_cat")) ?? "", "t_cat");
  await exiger("T_CAT affiché", `${parTexte('[role="tab"]', "T_CAT")}?.getAttribute("aria-selected") === "true"`);
  const idVersion = await chercher("face à août");
  await executerPremiere();
  constater("palette : version « Août 2026 » affichée", idVersion?.startsWith("version:") && !!(await e.until(`${essai("versions")}?.textContent.includes("Août 2026")`, 3000)), idVersion);
  const idColonne = await chercher("réglages engagé");
  await executerPremiere();
  constater("palette : réglages de la colonne « Engagé » ouverts", idColonne === "colonne:Engagé" && !!(await e.until(`!!${essai("reglages-colonne")}`, 4000)), idColonne);
  await deux("reglages-colonne", 400);
  await toucher("Escape");
  await e.until(`!${essai("reglages-colonne")}`, 2000);
  await commander((await chercher("face à septembre")) ?? "", "face à septembre");
  await exiger("septembre affiché", `${essai("versions")}?.textContent.includes("Septembre 2026")`);

  // 8. Chaque action de la palette, effet constaté
  // Les bascules d'affichage ne sont plus à l'écran : leur état se relit dans la carte « Affichage », ouverte puis refermée.
  const etatAffichage = async (libelle) => {
    await e.click(essai("outil-affichage"));
    await e.until(`!!${essai("carte-affichage")}`, 2000);
    const v = await e.evaluate(`[...document.querySelectorAll('[data-essai="carte-affichage"] .bascule')].find((b) => b.textContent.includes(${texte(libelle)}))?.querySelector('[role="switch"]')?.getAttribute("aria-checked") ?? "absente"`);
    await toucher("Escape");
    await e.until(`!${essai("carte-affichage")}`, 2000);
    return v;
  };
  const bascule = (libelle, voulu) => async () => (await etatAffichage(libelle)) === voulu;
  const attendreVrai = async (essaiVrai, delai) => { const fin = Date.now() + delai; while (Date.now() < fin) { if (await essaiVrai()) return true; await sleep(250); } return false; };
  const agir = async (id, saisie, libelle, effet, delai = 4000) => {
    try {
      await commander(id, saisie);
      const ok = typeof effet === "function" ? await attendreVrai(effet, delai) : await e.until(effet, delai);
      constater(`palette : « ${libelle} »`, !!ok);
    } catch (erreur) {
      constater(`palette : « ${libelle} »`, false, erreur.message);
      await toucher("Escape");
    }
  };
  const filtre = (f) => `!!document.querySelector('[data-essai="filtres-lignes"] .gr-filtre-actif[data-filtre="${f}"]')`;
  const sansFiltre = `!document.querySelector('[data-essai="filtres-lignes"] .gr-filtre-actif')`;
  await agir("action:filtre-modifiees", "filtrer les lignes modifiées", "Filtrer les lignes modifiées", filtre("modifiees"));
  await agir("action:annuler", "annuler la dernière modification", "Annuler", sansFiltre);
  await agir("action:retablir", "rétablir la modification", "Rétablir", filtre("modifiees"));
  await agir("action:filtre-ajoutees", "filtrer les lignes ajoutées", "Filtrer les lignes ajoutées", `${filtre("ajoutees")} && ${filtre("modifiees")}`);
  await agir("action:filtre-supprimees", "filtrer les lignes supprimées", "Filtrer les lignes supprimées", filtre("supprimees"));
  await agir("action:filtre-nonRapprochees", "filtrer les lignes non rapprochées", "Filtrer les lignes non rapprochées", filtre("nonRapprochees"));
  await deux("filtres-palette", 300);
  await agir("action:filtre-modifiees", "retirer le filtre lignes modifiées", "Retirer le filtre « Lignes modifiées »", `!${filtre("modifiees")} && ${filtre("ajoutees")}`);
  await agir("action:filtre-aucun", "toutes les lignes", "Toutes les lignes (retirer les filtres)", sansFiltre);
  const couleursRetirees = `!!document.querySelector('[data-essai="grille"][data-sans-ajoutees][data-sans-supprimees]')`;
  await agir("action:couleurs", "masquer les couleurs des écarts", "Masquer les couleurs des écarts", couleursRetirees);
  await agir("action:couleurs", "afficher les couleurs des écarts", "Afficher les couleurs des écarts", `!${couleursRetirees}`);
  await agir("action:vue-grille", "passer en vue fidèle à excel", "Passer en vue fidèle à Excel", `!!document.querySelector('.rv-vue .te[data-vue="fidele"]')`);
  await agir("action:vue-grille", "passer en vue lisible", "Passer en vue lisible", `!!document.querySelector('.rv-vue .te[data-vue="lisible"]')`);
  await agir("action:actualiser-revue", "actualiser la revue", "Actualiser la revue", `[...document.querySelectorAll(".message")].some((m) => /Aucun changement|relu/.test(m.textContent))`, 8000);
  await agir("action:reperes", "afficher les repères d'excel", "Afficher les repères d'Excel", `!!document.querySelector(".rv-vue .te-tout")`);
  await deux("reperes-palette", 300);
  await agir("action:reperes", "masquer les repères d'excel", "Masquer les repères d'Excel", `!document.querySelector(".rv-vue .te-tout")`);
  await agir("action:volet", "ouvrir le volet des écarts", "Ouvrir le volet des écarts", `${essai("volet")}?.dataset.replie === "false"`);
  await agir("action:volet", "fermer le volet des écarts", "Fermer le volet des écarts", `${essai("volet")}?.dataset.replie === "true"`);
  await agir("action:volet-ancre", "ancrer le volet", "Ancrer le volet à côté du tableau", `${essai("volet")}?.dataset.ancre === "true" && ${essai("volet")}?.dataset.replie === "false"`);
  await agir("action:volet-ancre", "détacher le volet", "Détacher le volet du tableau", `${essai("volet")}?.dataset.ancre === "false"`);
  await e.evaluate(`document.activeElement?.blur()`);
  await toucher("Escape");
  await e.until(`${essai("volet")}?.dataset.replie === "true"`, 2000);
  const zoomGrille = `document.querySelector('[data-essai="pied-grille"] [data-essai="zoom"]')?.textContent`;
  await agir("action:zoom-plus", "agrandir le zoom", "Agrandir le zoom", `${zoomGrille} === "110 %"`);
  await agir("action:zoom-100", "revenir au zoom de 100", "Revenir au zoom de 100 %", `${zoomGrille} === "100 %"`);
  await agir("action:zoom-moins", "réduire le zoom", "Réduire le zoom", `${zoomGrille} === "90 %"`);
  await commander("action:zoom-100", "revenir au zoom de 100");
  await agir("action:epure", "passer en mode épuré", "Passer en mode épuré", `document.querySelector(".rv")?.dataset.epure === "true"`);
  await deux("epure-palette", 400);
  // Ni visite ni astuce en mode épuré : la visite demandée attend la sortie du mode.
  await commander("aide:visite", "rejouer la visite");
  const visiteEpure = await e.until(`!!${essai("visite")}`, 2500);
  await agir("action:epure", "quitter le mode épuré", "Quitter le mode épuré", `document.querySelector(".rv")?.dataset.epure === "false"`);
  constater("mode épuré : la visite demandée ne paraît pas, elle part à la sortie du mode", !visiteEpure && !!(await e.until(`!!${essai("visite")}`, 5000)));
  await e.click(essai("visite-passer"));
  await exiger("visite passée", `!${essai("visite")}`);
  await agir("action:synthese", "afficher la synthèse", "Afficher la synthèse", `!!${essai("synthese")}`);
  await e.click(essai("ajouter-widget"));
  await exiger("carte « Ajouter » ouverte", `!!${essai("carte-ajout")}`);
  constater("astuce : glisser un widget, à la première rencontre de la palette des widgets", !!(await e.until(`${essai("astuce")}?.dataset.astuce === "glisser"`, 4000)), await e.evaluate(`JSON.stringify({ vues: localStorage.getItem("comparateur-excel.aide.astuces"), astuce: ${essai("astuce")}?.dataset.astuce ?? null })`));
  await capture("sombre-astuce-glisser");
  constater("astuce : glisser, à côté de la carte « Ajouter », jamais dessus", await e.evaluate(`(() => { const a = ${essai("astuce")}?.getBoundingClientRect(), c = ${essai("carte-ajout")}?.getBoundingClientRect(); return !!a && !!c && !(a.left < c.right && a.right > c.left && a.top < c.bottom && a.bottom > c.top); })()`));
  await toucher("Escape");
  await e.until(`!${essai("carte-ajout")}`, 2000);
  await agir("action:tableau", "afficher le tableau", "Afficher le tableau", `!!${essai("grille")}`);
  for (const [quoi, cible] of [["choix Tableau / Synthèse", parTexte('[role="radio"]', "Synthèse")], ["onglet T_CAT", parTexte('[role="tab"]', "T_CAT")]]) {
    await e.evaluate(`${cible}.focus()`);
    await toucher("?", MAJ);
    constater(`« ? » avec le focus sur le ${quoi} : feuille des raccourcis ouverte`, !!(await e.until(`!!${essai("raccourcis")}`, 2000)), await e.evaluate(`document.activeElement?.textContent ?? ""`));
    await toucher("Escape");
    await e.until(`!${essai("raccourcis")}`, 2000);
  }
  await agir("action:habillage", "passer en habillage clair", "Passer en habillage clair", `document.documentElement.dataset.habillage === "clair"`);
  await sleep(600);
  await agir("action:habillage", "passer en habillage sombre", "Passer en habillage sombre", `document.documentElement.dataset.habillage === "sombre"`);
  await sleep(600);
  await agir("action:presenter", "présenter la revue", "Présenter la revue", `!!${essai("presentation")}`);
  await toucher("Escape");
  await exiger("présentation quittée", `!${essai("presentation")}`);
  await agir("action:enregistrer", "enregistrer la revue", "Enregistrer la revue (sans droit d'écriture : replis à l'écran)", `!!${essai("incident")} || !!${essai("replis")}`);
  await e.evaluate(`document.querySelector('[data-essai="incident"] button[aria-label="Fermer"]')?.click()`);
  const exports = [["export:page-figee", "page figée (.html)", (n) => n.endsWith(".html")], ["export:classeur", "classeur des écarts (.xlsx)", (n) => n.endsWith("écarts.xlsx")], ["export:compte-rendu", "compte rendu (.md)", (n) => n.endsWith(".md")], ["export:image", "image de la vue (.png)", (n) => n.endsWith(".png")], ["export:revue", "revue seule (.revue.json)", (n) => n.endsWith(".revue.json")]];
  for (const [id, saisie, filtre] of exports) {
    await commander(id, saisie);
    const recu = await fichierRecu(filtre);
    constater(`palette : « ${saisie} » produit son fichier`, !!recu, recu ?? "");
  }
  await agir("export:compte-rendu-copie", "copier le compte rendu", "Copier le compte rendu", `!!${parTexte(".message", "Compte rendu copié")}`, 8000);
  await agir("export:image-copie", "copier l'image de la vue", "Copier l'image de la vue", `!!${parTexte(".message", "Image de la vue copiée")} || !!${parTexte(".message", "Copie refusée")}`, 15000);
  await agir("action:ajouter-version", "ajouter une version comparée", "Ajouter une version comparée", `!!${essai("etape-version")}`);
  await transition();
  await agir("action:quitter-montage", "annuler le montage", "Annuler le montage", `!!${essai("grille")}`);
  await transition();
  await agir("action:ajouter-tableau", "ajouter un tableau", "Ajouter un tableau à la revue", `!!${essai("etape-tableau")}`);
  await transition();
  await commander("action:quitter-montage", "annuler le montage");
  await exiger("retour à la revue", `!!${essai("grille")}`);
  await transition();
  await agir("aide:raccourcis", "raccourcis clavier", "Afficher les raccourcis clavier", `document.querySelector('[data-essai="raccourcis"] .ai-groupe')?.dataset.ecran === "tableau"`);
  await deux("raccourcis-revue", 500);
  await toucher("Escape");
  await e.until(`!${essai("raccourcis")}`, 2000);
  await sleep(500);
  await agir("aide:mode", "mode d'emploi", "Ouvrir le mode d'emploi", `!!${essai("panneau-aide")}`);
  await deux("aide-revue", 500);
  await toucher("Escape");
  await agir("aide:preferences", "ouvrir les préférences", "Ouvrir les préférences", `!!${essai("preferences")}`);
  await toucher("Escape");
  await e.until(`!${essai("preferences")}`, 2000);
  await sleep(500);
  await agir("aide:visite", "rejouer la visite", "Rejouer la visite guidée", `!!${essai("visite")}`, 5000);
  await e.click(essai("visite-passer"));
  await exiger("visite passée", `!${essai("visite")}`);

  // 9. Raccourcis de la revue et de la grille
  const blur = () => e.evaluate(`document.activeElement?.blur()`);
  const focusGrille = () => e.evaluate(`document.querySelector(".rv-vue .te-defilement").focus()`);
  const fermerCarte = async () => { if (await e.evaluate(`!!${essai("mini-carte")}`)) { await e.evaluate(`${essai("mini-carte")}.focus()`); await toucher("Escape"); await e.until(`!${essai("mini-carte")}`, 2000); } };
  await jouer("tableau", "Ctrl+S", async () => { await e.evaluate(`document.querySelector('[data-essai="incident"] button[aria-label="Fermer"]')?.click()`); await blur(); await toucher("s", CTRL); return [!!(await e.until(`!!${essai("incident")} || ${essai("etat-enregistrement")}?.dataset.etat === "encours"`, 5000)), "enregistrement lancé, replis à l'écran"]; });
  await e.evaluate(`document.querySelector('[data-essai="incident"] button[aria-label="Fermer"]')?.click()`);
  await commander("action:filtre-modifiees", "filtrer les lignes modifiées");
  await exiger("filtre « Modifiées » posé", filtre("modifiees"));
  await jouer("tableau", "Ctrl+Z", async () => { await blur(); await toucher("z", CTRL); return [!!(await e.until(sansFiltre, 3000)), "filtre « Modifiées » défait"]; });
  await jouer("tableau", "Ctrl+Y / Ctrl+Maj+Z", async () => { await blur(); await toucher("y", CTRL); const y = await e.until(filtre("modifiees"), 3000); await blur(); await toucher("z", CTRL); await e.until(sansFiltre, 3000); await toucher("z", CTRL | MAJ); const z = await e.until(filtre("modifiees"), 3000); await blur(); await toucher("z", CTRL); await e.until(sansFiltre, 3000); return [!!y && !!z, "rétabli par les deux"]; });
  // Filtres de lignes, couleurs des écarts, vue lisible ou fidèle, Actualiser : touches de la grille et de la coque.
  await jouer("tableau", "Maj+M / Maj+A / Maj+S / Maj+N", async () => { await blur(); const vus = []; for (const [t, f] of [["m", "modifiees"], ["a", "ajoutees"], ["s", "supprimees"], ["n", "nonRapprochees"]]) { await toucher(t, MAJ); vus.push(!!(await e.until(filtre(f), 2000))); } return [vus.every(Boolean), vus.join(" ")]; });
  await jouer("tableau", "Maj+X", async () => { await blur(); await toucher("x", MAJ); return [!!(await e.until(sansFiltre, 2000)), "filtres retirés"]; });
  await jouer("tableau", "Maj+C", async () => { await blur(); await toucher("c", MAJ); const a = await e.until(couleursRetirees, 2000); await toucher("c", MAJ); const b = await e.until(`!${couleursRetirees}`, 2000); return [!!a && !!b, "couleurs retirées puis rendues"]; });
  constater("aucun conflit : Maj+C, curseur dans le tableau, ne commente pas la cellule active", await (async () => { await focusGrille(); await toucher("c", MAJ); await sleep(400); const commente = await e.evaluate(`!!document.activeElement?.closest('[data-essai="mini-carte"]')`); await toucher("c", MAJ); await e.until(`!${couleursRetirees}`, 2000); return !commente; })());
  await jouer("tableau", "Maj+V", async () => { await blur(); const voletAvant = await e.evaluate(`${essai("volet")}?.dataset.replie`); await toucher("v", MAJ); const a = await e.until(`!!document.querySelector('.rv-vue .te[data-vue="fidele"]')`, 2000); await toucher("v", MAJ); const b = await e.until(`!!document.querySelector('.rv-vue .te[data-vue="lisible"]')`, 2000); const volet = await e.evaluate(`${essai("volet")}?.dataset.replie`); return [!!a && !!b && volet === voletAvant, `fidèle ${!!a}, lisible ${!!b}, volet replié avant ${voletAvant}, après ${volet} (pas de conflit avec V)`]; });
  await jouer("tableau", "F5", async () => { await blur(); await e.evaluate(`document.querySelectorAll(".message").forEach((m) => m.remove())`); await toucher("F5"); return [!!(await e.until(`[...document.querySelectorAll(".message")].some((m) => /Aucun changement|relu/.test(m.textContent))`, 8000)), "revue actualisée"]; });
  // Ctrl tenu sur une cellule colorée : la mini-carte au survol ; survol seul, rien ; relâcher Ctrl la ferme.
  await jouer("tableau", "Ctrl", async () => {
    const p = await e.center(`document.querySelector('.rv-vue .te-l:not([aria-hidden]) .te-c.gr-ecart:not(.te-figee)')`);
    await e.mouse("mouseMoved", p.x, p.y);
    await sleep(700);
    const seul = await e.evaluate(`!!${essai("mini-carte")}`);
    await e.send("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "Control", code: "ControlLeft", windowsVirtualKeyCode: 17, modifiers: CTRL });
    await e.mouse("mouseMoved", p.x + 2, p.y + 1, { modifiers: CTRL });
    const tenu = await e.until(`!!${essai("mini-carte")} && !${essai("mini-carte")}.dataset.deployee`, 2000);
    await capture("sombre-carte-ctrl");
    await e.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Control", code: "ControlLeft", windowsVirtualKeyCode: 17, modifiers: 0 });
    const relache = await e.until(`!${essai("mini-carte")}`, 2000);
    await e.mouse("mouseMoved", 20, 600);
    return [!seul && !!tenu && !!relache, `survol seul : ${seul ? "carte" : "rien"} ; Ctrl tenu : ${tenu ? "carte compacte" : "rien"} ; relâché : ${relache ? "fermée" : "ouverte"}`];
  });
  // Espace : texte entier d'une cellule coupée, la cellule active.
  await jouer("tableau", "Espace", async () => {
    const longue = await e.evaluate(`(() => { const c = [...document.querySelectorAll('.rv-vue .te-l:not([aria-hidden]) .te-c[data-cle]:not(.gr-ecart):not(.te-figee)')].find((x) => { const t = x.querySelector(':scope > .te-t'); return t && t.scrollWidth > t.clientWidth + 20; }); return c ? { cle: c.dataset.cle, colonne: c.dataset.colonne } : null; })()`);
    if (!longue) return [false, "aucune cellule coupée à l'écran"];
    const p = await e.center(`document.querySelector('.rv-vue .te-c[data-cle="${longue.cle}"][data-colonne="${longue.colonne}"]')`);
    await e.mouse("mouseMoved", p.x, p.y);
    await e.mouse("mousePressed", p.x, p.y, { buttons: 1 });
    await e.mouse("mouseReleased", p.x, p.y);
    await e.mouse("mouseMoved", 20, 600);
    await e.until(`!${essai("texte-entier")}`, 2000);
    await fermerCarte();
    await focusGrille();
    await toucher(" ");
    const ouvert = await e.until(`!!${essai("texte-entier")}`, 2000);
    await toucher(" ");
    const ferme = await e.until(`!${essai("texte-entier")}`, 2000);
    return [!!ouvert && !!ferme, `${longue.cle} · ${longue.colonne} : texte entier ouvert puis refermé`];
  });
  await jouer("tableau", "Ctrl+F", async () => { await blur(); await toucher("f", CTRL); return [!!(await e.until(`document.activeElement === document.querySelector('[data-essai="recherche-grille"] input') && !!${essai("recherche-grille")}.dataset.ouverte`, 2000)), "loupe déployée, curseur dans la recherche"]; });
  await jouer("tableau", "Entrée / Maj+Entrée", async () => { await e.fill("ATL-1"); await sleep(400); const compte = `${essai("recherche-grille")}.textContent.match(/\\d+ sur \\d+/)?.[0]`; const a = await e.evaluate(compte); await toucher("Enter"); await sleep(200); const b = await e.evaluate(compte); await toucher("Enter", MAJ); await sleep(200); const c = await e.evaluate(compte); await e.fill(""); await toucher("Escape"); return [a !== b && c === a, `${a} → ${b} → ${c}`]; });
  // Première mini-carte à deux versions : F7 l'ouvre, l'astuce des versions paraît à côté.
  await blur();
  await toucher("F7");
  const posee = await e.until(`(() => { const a = ${essai("astuce")}; if (a?.dataset.astuce !== "versions") return null; const r = a.getBoundingClientRect(), recouvre = (b) => r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top; const barre = document.querySelector('[data-essai="barre-annotations"]')?.getBoundingClientRect(), carte = ${essai("mini-carte")}.getBoundingClientRect(); return JSON.stringify({ surBarre: !!barre && recouvre(barre), surCarte: recouvre(carte) }); })()`, 3000);
  constater("astuce : flèches de version, à la première carte qui en a deux, ni sur la carte ni sur la barre des annotations", !!posee && !JSON.parse(posee).surBarre && !JSON.parse(posee).surCarte, posee ?? await e.evaluate(`JSON.stringify({ modales: [...document.querySelectorAll("[aria-modal], .voile, .cm-voile")].map((x) => x.className + ":" + x.getAttribute("aria-modal")), vues: localStorage.getItem("comparateur-excel.aide.astuces"), carte: !!${essai("mini-carte")}, precedente: !!${essai("mini-carte")}?.querySelector('button[aria-label="Version précédente"]:not(:disabled)') })`));
  await capture("sombre-astuce-versions");
  // La carte se ferme sans touche ni appui (bouton cliqué par le script) : l'astuce part avec elle.
  const avantFermeture = await e.evaluate(`!!${essai("astuce")}`);
  const fermee = await e.evaluate(`(() => { const b = document.querySelector('[data-essai="mini-carte"] button[aria-label="Fermer la carte"]'); if (!b) return false; b.click(); return true; })()`);
  constater("astuce : elle part avec la carte qu'elle commente", avantFermeture && fermee && !!(await e.until(`!${essai("mini-carte")}`, 2000)) && !!(await e.until(`!${essai("astuce")}`, 1000)), JSON.stringify({ avantFermeture, fermee, astuce: await e.evaluate(`!!${essai("astuce")}`) }));
  await fermerCarte();
  await jouer("tableau", "F7 / Maj+F7", async () => { await blur(); await toucher("F7"); const a = await e.until(`!!${essai("mini-carte")} && ${CELLULE_ACTIVE}?.id`, 3000); await fermerCarte(); await toucher("F7"); await sleep(300); const b = await celluleActive(); await fermerCarte(); await toucher("F7", MAJ); await sleep(300); const c = await celluleActive(); return [!!a && a !== b && c === a, `${a} → ${b} → ${c}`]; });
  await fermerCarte();
  await jouer("tableau", "← / → / ↑ / ↓", async () => { await focusGrille(); const a = await celluleActive(); await toucher("ArrowDown"); const b = await celluleActive(); await toucher("ArrowRight"); const c = await celluleActive(); await toucher("ArrowLeft"); await toucher("ArrowUp"); return [a !== b && b !== c && (await celluleActive()) === a, `${a} → ${b} → ${c}`]; });
  await jouer("tableau", "Ctrl+↑ / Ctrl+↓ / Début / Fin", async () => { const a = await celluleActive(); await toucher("ArrowDown", CTRL); const b = await celluleActive(); await toucher("End"); const c = await celluleActive(); return [a !== b && b !== c, `${a} → ${b} → ${c}`]; });
  // Retour sur le premier écart (cellule de nombre) pour la suite.
  await focusGrille();
  await toucher("Home", CTRL);
  await blur();
  await toucher("F7");
  await fermerCarte();
  await focusGrille();
  await jouer("tableau", "Maj+← / Maj+→ / Maj+↑ / Maj+↓", async () => { await toucher("ArrowLeft", MAJ); return [!!(await e.until(`!!${essai("stats-selection")}`, 2000)), await e.evaluate(`${essai("stats-selection")}?.textContent ?? ""`)]; });
  await jouer("tableau", "Entrée", async () => { await toucher("ArrowRight"); await toucher("Enter"); return [!!(await e.until(`!!${essai("mini-carte")}?.dataset.deployee`, 2000)), "mini-carte de la cellule active, ouverte en entier"]; });
  await jouer("tableau", "← / →", async () => { await e.until(`document.activeElement === ${essai("mini-carte")}`, 2000); const evolution = `${essai("carte-evolution")}?.textContent`; const a = await e.evaluate(evolution); await toucher("ArrowLeft"); await sleep(300); const b = await e.evaluate(evolution); await toucher("ArrowRight"); await sleep(300); return [!!a && a !== b && (await e.evaluate(evolution)) === a, `${a} → ${b}`]; });
  await fermerCarte();
  await jouer("tableau", "C", async () => { await focusGrille(); await toucher("c"); return [!!(await e.until(`document.activeElement?.tagName === "TEXTAREA" && !!document.activeElement.closest('[data-essai="mini-carte"]')`, 3000)), "curseur dans le commentaire de la carte"]; });
  await jouer("tableau", "Ctrl+Entrée", async () => { await e.send("Input.insertText", { text: "Écart validé en comité (essai L12)" }); await toucher("Enter", CTRL); return [!!(await e.until(`${essai("mini-carte")}?.textContent.includes("essai L12")`, 4000)), "commentaire enregistré, repris dans la carte"]; });
  await fermerCarte();
  await jouer("tableau", "Alt+← / Alt+→", async () => { await focusGrille(); await toucher("ArrowLeft", ALT); const a = await e.until(`${essai("versions")}?.textContent.includes("Août 2026")`, 2000); await focusGrille(); await toucher("ArrowRight", ALT); const b = await e.until(`${essai("versions")}?.textContent.includes("Septembre 2026")`, 2000); return [!!a && !!b, "Août puis Septembre"]; });
  await jouer("tableau", "Ctrl+C", async () => { await focusGrille(); await e.evaluate(`navigator.clipboard.writeText("")`); await toucher("c", CTRL); await sleep(300); const copie = await e.evaluate(`navigator.clipboard.readText()`); return [copie.length > 0, JSON.stringify(copie.slice(0, 40))]; });
  await jouer("tableau", "Ctrl+A", async () => { await focusGrille(); await toucher("a", CTRL); return [!!(await e.until(`/\\d/.test(${essai("stats-selection")}?.textContent ?? "")`, 2000)), await e.evaluate(`${essai("stats-selection")}?.textContent ?? ""`)]; });
  await jouer("tableau", "Alt+↓", async () => { await focusGrille(); await toucher("ArrowUp"); await toucher("ArrowDown", ALT); const ok = await e.until(`!!document.querySelector(".te-filtre-titre")`, 2000); await toucher("Escape"); return [!!ok, "filtre de la colonne ouvert"]; });
  // Tri posé dans le filtre de la colonne, puis effacé par la palette.
  await focusGrille();
  await toucher("ArrowDown", ALT);
  await exiger("filtre de la colonne ouvert", `!!document.querySelector(".te-filtre-titre")`);
  await e.click(parTexte('[aria-label^="Trier et filtrer"] [role="radio"]', "Croissant"));
  await exiger("colonne triée", `!!document.querySelector('.rv-vue [aria-sort="ascending"]')`);
  await toucher("Escape");
  await e.until(`!document.querySelector(".te-filtre-titre")`, 2000);
  await agir("action:vue-tableur", "effacer tri et filtres", "Effacer tri et filtres", `!document.querySelector('.rv-vue [aria-sort]')`);
  await jouer("tableau", "+ / −", async () => { await e.until(`!document.querySelector(".te-filtre-titre")`, 2000); await focusGrille(); await toucher("Home", CTRL); const avant = await e.evaluate(`document.querySelectorAll(".rv-vue [data-numero]").length`); await toucher("-"); await sleep(500); const replie = await e.evaluate(`document.querySelectorAll(".rv-vue [data-numero]").length`); await toucher("+"); await sleep(500); const apres = await e.evaluate(`document.querySelectorAll(".rv-vue [data-numero]").length`); return [replie !== avant && apres === avant, `${avant} → ${replie} → ${apres} lignes rendues`]; });
  await jouer("tableau", "Maj+F10", async () => { await focusGrille(); await toucher("F10", MAJ); const ok = await e.until(`!!document.querySelector('[role="menu"]')`, 2000); await toucher("Escape"); return [!!ok, "menu de la cellule"]; });
  // Niveaux du plan par la palette (action `afficherNiveau` de la grille) : chaque niveau montre au moins autant de lignes que le précédent, le premier moins que le dernier.
  await chercher("niveau de plan");
  const idsNiveaux = await e.evaluate(`[...document.querySelectorAll('[data-essai="palette-commandes"] [role="option"]')].map((o) => o.dataset.id).filter((id) => id.startsWith("action:niveau-"))`);
  await toucher("Escape");
  await e.until(`!${PALETTE}`, 2000);
  constater("palette : un « Niveau de plan » par niveau du classeur", idsNiveaux.length >= 2, idsNiveaux.join(", "));
  const parNiveau = [];
  for (const id of [...idsNiveaux, idsNiveaux[0]]) {
    const n = id.split("-")[1];
    await commander(id, `niveau de plan ${n}`);
    let compte = -1;
    for (let k = 0; k < 10; k++) { await sleep(250); const n = await e.evaluate(`document.querySelectorAll(".rv-vue [data-numero]").length`); if (n === compte) break; compte = n; }
    parNiveau.push(compte);
    if (parNiveau.length > 1 && parNiveau.length <= idsNiveaux.length) constater(`palette : « Niveau de plan ${n} »`, parNiveau.at(-1) >= parNiveau.at(-2), `${parNiveau.at(-1)} lignes à l'écran`);
  }
  constater("palette : « Niveau de plan 1 » montre moins de lignes que le dernier niveau", parNiveau.length >= 3 && parNiveau.at(-1) < parNiveau.at(-2), `${parNiveau.join(" → ")} (premier appel : ${parNiveau[0]} lignes)`);
  // Groupes : après + et −, la palette rend les groupes du classeur.
  const groupesOfferts = (await chercher("replier les groupes")) === "action:groupes";
  await toucher("Escape");
  await e.until(`!${PALETTE}`, 2000);
  if (groupesOfferts) await agir("action:groupes", "replier les groupes comme dans le classeur", "Replier les groupes comme dans le classeur", `document.querySelectorAll(".rv-vue [data-numero]").length === ${lignesClasseur}`);
  else constater("palette : « Replier les groupes comme dans le classeur » proposée après un dépli au clavier", false);
  // Mode épuré au clavier : la barre se replie, Échap la rend.
  await jouer("tableau", "Ctrl+Maj+E", async () => { await blur(); await toucher("e", CTRL | MAJ); const dedans = await e.until(`document.querySelector(".rv")?.dataset.epure === "true"`, 2000); await toucher("Escape"); const dehors = await e.until(`document.querySelector(".rv")?.dataset.epure === "false"`, 2000); return [!!dedans && !!dehors, "mode épuré, puis Échap le quitte"]; });

  const outil = (sorte) => e.evaluate(`document.querySelector('[data-essai="capture-annotations"]')?.classList.contains("outil-${sorte}") ? "true" : "false"`);
  const annotations = () => e.evaluate(`[...document.querySelectorAll("[data-annotation]")].map((a) => ({ id: a.dataset.annotation, sorte: a.dataset.sorte, choisie: !!a.dataset.choisie, texte: a.textContent, r: (({ left, top }) => [Math.round(left), Math.round(top)])(a.getBoundingClientRect()) }))`);
  await fermerCarte();
  await blur();
  await agir("action:annotation-rectangle", "poser un rectangle", "Poser un rectangle", `!!document.querySelector('[data-essai="capture-annotations"].outil-rectangle')`);
  // Palette ouverte sans rien d'actif : à sa fermeture, le focus reste sur la page (Floating UI le donnait au premier bouton, « Revenir à l'accueil », dont l'infobulle prenait l'Échap suivant).
  const apresPalette = await e.evaluate(`JSON.stringify({ infobulle: document.querySelector(".couche-infobulle")?.textContent ?? null, actif: document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.tagName })`);
  constater("palette lancée sans focus : aucun bouton ne prend le focus à sa fermeture", apresPalette === JSON.stringify({ infobulle: null, actif: "BODY" }), apresPalette);
  await jouer("tableau", "Échap", async () => { const avant = await e.evaluate(`JSON.stringify({ infobulle: document.querySelector(".couche-infobulle")?.textContent ?? null, actif: document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.tagName })`); await toucher("Escape"); const ok = await e.until(`!document.querySelector('[data-essai="capture-annotations"].outil-rectangle')`, 2000); return [!!ok, `${ok ? "outil relâché" : "outil gardé"} ; avant Échap : ${avant}`]; });
  await jouer("tableau", "T / R / E / F", async () => { await blur(); const vus = []; for (const [touche, sorte] of [["t", "texte"], ["r", "rectangle"], ["e", "ellipse"], ["f", "fleche"]]) { await toucher(touche); vus.push((await outil(sorte)) === "true"); await toucher(touche); vus.push((await outil(sorte)) !== "true"); } return [vus.every(Boolean), vus.join(" ")]; });
  for (const [sorte, libelle] of [["texte", "Poser une zone de texte"], ["ellipse", "Poser une ellipse"], ["fleche", "Poser une flèche"]]) {
    await agir(`action:annotation-${sorte}`, libelle.toLowerCase(), libelle, `!!document.querySelector('[data-essai="capture-annotations"].outil-${sorte}')`);
    await toucher("Escape");
    await e.until(`!${essai("capture-annotations")}`, 2000);
  }
  // Rectangle tracé à la souris sur deux cellules ; il est choisi à la pose.
  const avantTrace = (await annotations()).length;
  await blur();
  await toucher("r");
  const de = await e.center(`document.querySelector('.rv-vue [data-cle="atl-1.2.1"][data-colonne="Lot"]')`), a = await e.center(`document.querySelector('.rv-vue [data-cle="atl-1.2.2"][data-colonne="Pilote du lot"]')`);
  await e.mouse("mouseMoved", de.x, de.y);
  await e.mouse("mousePressed", de.x, de.y, { buttons: 1 });
  for (let k = 1; k <= 6; k++) await e.mouse("mouseMoved", de.x + ((a.x - de.x) * k) / 6, de.y + ((a.y - de.y) * k) / 6, { buttons: 1 });
  await e.mouse("mouseReleased", a.x, a.y);
  await exiger("rectangle posé", `document.querySelectorAll("[data-annotation]").length === ${avantTrace + 1}`, 4000);
  const rect1 = (await annotations()).at(-1);
  const focusAnnotation = (id) => e.evaluate(`document.querySelector('[data-annotation="${id}"]').focus()`);
  const position = async (id) => (await annotations()).find((x) => x.id === id)?.r;
  await jouerAussi("tableau", "← / → / ↑ / ↓", "annotation déplacée", async () => { await focusAnnotation(rect1.id); const p = await position(rect1.id); await toucher("ArrowRight"); await sleep(200); const q = await position(rect1.id); return [q[0] > p[0] && Math.abs(q[1] - p[1]) <= 1, `${p} → ${q}`]; });
  await jouerAussi("tableau", "Maj+← / Maj+→ / Maj+↑ / Maj+↓", "annotation déplacée de huit pas", async () => { await focusAnnotation(rect1.id); const p = await position(rect1.id); await toucher("ArrowDown", MAJ); await sleep(200); const q = await position(rect1.id); return [q[1] - p[1] >= 7, `${p} → ${q}`]; });
  await jouer("tableau", "Ctrl+D", async () => { const n = (await annotations()).length; await focusAnnotation(rect1.id); await toucher("d", CTRL); await sleep(300); return [(await annotations()).length === n + 1, `${n} → ${(await annotations()).length}`]; });
  await jouer("tableau", "Ctrl+Maj+↑ / Ctrl+Maj+↓", async () => { await focusAnnotation(rect1.id); await toucher("ArrowUp", CTRL | MAJ); await sleep(300); const haut = (await annotations()).map((x) => x.id); await focusAnnotation(rect1.id); await toucher("ArrowDown", CTRL | MAJ); await sleep(300); const bas = (await annotations()).map((x) => x.id); return [haut.at(-1) === rect1.id && bas[0] === rect1.id, `premier plan ${haut.indexOf(rect1.id) + 1}/${haut.length}, arrière-plan ${bas.indexOf(rect1.id) + 1}/${bas.length}`]; });
  await jouerAussi("tableau", "Maj+F10", "menu de l'annotation", async () => { await focusAnnotation(rect1.id); await toucher("F10", MAJ); const ok = await e.until(`!!document.querySelector('[role="menu"]')`, 2000); await toucher("Escape"); return [!!ok, "menu de l'annotation choisie"]; });
  await jouer("tableau", "Suppr / Retour", async () => { const n = (await annotations()).length; await focusAnnotation(rect1.id); await toucher("Delete"); await sleep(300); return [(await annotations()).length === n - 1, `${n} → ${(await annotations()).length}`]; });
  // Zone de texte posée d'un clic : elle s'ouvre en saisie ; Ctrl+Entrée valide, Entrée et F2 la rouvrent, Échap abandonne.
  await blur();
  await toucher("t");
  const ici = await e.center(`document.querySelector('.rv-vue [data-cle="atl-1.2.3"][data-colonne="Lot"]')`);
  await e.clickAt(ici.x, ici.y);
  await exiger("zone de texte en saisie", `document.activeElement?.tagName === "TEXTAREA"`, 4000);
  await jouerAussi("tableau", "Ctrl+Entrée", "zone de texte validée", async () => { await e.send("Input.insertText", { text: "Note de revue L12" }); await toucher("Enter", CTRL); return [!!(await e.until(`[...document.querySelectorAll("[data-annotation]")].some((a) => a.textContent.includes("Note de revue L12"))`, 2000)), "texte posé sur la zone"]; });
  const zone = (await annotations()).find((x) => x.texte.includes("Note de revue L12"));
  await jouer("tableau", "Entrée / F2", async () => { const ouvert = []; for (const touche of ["Enter", "F2"]) { await focusAnnotation(zone.id); await toucher(touche); ouvert.push(!!(await e.until(`document.activeElement?.tagName === "TEXTAREA"`, 2000))); await toucher("Escape"); await e.until(`document.activeElement?.tagName !== "TEXTAREA"`, 2000); } return [ouvert.every(Boolean), ouvert.join(" ")]; });
  await jouerAussi("tableau", "Échap", "annotation libérée", async () => { await focusAnnotation(zone.id); await toucher("Escape"); await sleep(200); return [!(await annotations()).find((x) => x.id === zone.id)?.choisie, "annotation libérée"]; });
  await agir("action:annotations", "masquer les annotations", "Masquer les annotations", `document.querySelectorAll("[data-annotation]").length === 0`);
  await agir("action:annotations", "afficher les annotations", "Afficher les annotations", `document.querySelectorAll("[data-annotation]").length > 0`);
  await deux("annotations-palette", 300);

  const focusVolet = `(() => { const a = document.activeElement?.closest('[data-essai="ecart-volet"]'); return a ? a.dataset.cle + "·" + a.dataset.colonne : ""; })()`;
  await jouer("volet", "V", async () => { await blur(); await toucher("v"); const ouvert = await e.until(`${essai("volet")}?.dataset.replie === "false"`, 2000); const focus = await e.until(focusVolet, 2000); await toucher("Escape"); await toucher("Escape"); await toucher("Escape"); const ferme = await e.until(`${essai("volet")}?.dataset.replie === "true"`, 2000); return [!!ouvert && !!focus && !!ferme, "volet ouvert par-dessus, focus dans la liste ; Échap le referme"]; });
  await commander("action:volet-ancre", "ancrer le volet");
  await exiger("volet ancré", `${essai("volet")}?.dataset.ancre === "true" && ${essai("volet")}?.dataset.replie === "false"`);
  await jouer("volet", "J / K", async () => { await blur(); await toucher("j"); const a = await e.until(focusVolet, 2000); await toucher("j"); const b = await e.until(focusVolet, 2000); await toucher("k"); const c = await e.evaluate(focusVolet); return [!!a && a !== b && c === a, `${a} → ${b} → ${c}`]; });
  await jouer("volet", "↑ / ↓", async () => { const a = await e.evaluate(focusVolet); await toucher("ArrowDown"); const b = await e.evaluate(focusVolet); await toucher("ArrowUp"); return [a !== b && (await e.evaluate(focusVolet)) === a, `${a} → ${b}`]; });
  await jouer("volet", "Maj+↑ / Maj+↓", async () => { await toucher("ArrowDown", MAJ); return [!!(await e.until(`!!${essai("lot")}`, 2000)), "sélection étendue, barre des actions groupées"]; });
  await jouer("volet", "Échap", async () => { await toucher("Escape"); return [!!(await e.until(`!${essai("lot")}`, 2000)), "sélection vidée"]; });
  await jouer("volet", "Espace", async () => { await toucher(" "); const ok = await e.until(`!!${essai("lot")}`, 2000); await toucher("Escape"); return [!!ok, "écart sélectionné"]; });
  await jouer("volet", "→ / ←", async () => { await e.until(focusVolet, 2000); await toucher("ArrowRight"); const deplie = await e.until(`!!${essai("detail-ecart")}`, 2000); await toucher("ArrowLeft"); const replie = await e.until(`!${essai("detail-ecart")}`, 2000); return [!!deplie && !!replie, "écart déplié, puis replié"]; });
  await jouer("volet", "Entrée", async () => { await toucher("Enter"); const ok = await e.until(`!!${essai("detail-ecart")}`, 2000); await toucher("Escape"); await e.until(`!${essai("detail-ecart")}`, 2000); return [!!ok, "écart déplié"]; });
  await jouer("volet", "C", async () => { await toucher("j"); await e.until(focusVolet, 2000); await toucher("c"); return [!!(await e.until(`!!document.activeElement?.closest('[data-essai="saisie-commentaire"]')`, 3000)), "curseur dans le commentaire de l'écart"]; });
  await jouer("volet", "Ctrl+Entrée", async () => { await e.send("Input.insertText", { text: "Justifié au clavier (essai L12)" }); await toucher("Enter", CTRL); return [!!(await e.until(`!${essai("detail-ecart")} && [...document.querySelectorAll('[data-essai="ecart-volet"]')].some((x) => x.textContent.includes("Justifié au clavier"))`, 3000)), "commentaire validé, écart replié"]; });
  const elVolet = `document.activeElement?.closest('[data-essai="ecart-volet"]')`;
  await jouer("volet", "A", async () => { await toucher("j"); await e.until(focusVolet, 2000); const a = await e.evaluate(`${elVolet}?.dataset.statut`); await toucher("a"); await sleep(300); const b = await e.evaluate(`${elVolet}?.dataset.statut`); await toucher("a"); await sleep(300); return [a === "aJustifier" && b === "justifie" && (await e.evaluate(`${elVolet}?.dataset.statut`)) === a, `${a} → ${b} → ${await e.evaluate(`${elVolet}?.dataset.statut`)}`]; });
  await jouer("volet", "S", async () => { const a = await e.evaluate(`${elVolet}?.dataset.suivi ?? ""`); await toucher("s"); await sleep(300); const b = await e.evaluate(`${elVolet}?.dataset.suivi ?? ""`); await toucher("s"); await sleep(300); return [a !== b && (await e.evaluate(`${elVolet}?.dataset.suivi ?? ""`)) === a, `drapeau « ${a} » → « ${b} » → retour`]; });
  // Conflit entre écrans : Maj+A dans le volet (filtre « Ajoutées » de la grille) ne doit pas accepter l'écart qui a le focus.
  const conflit = await (async () => { await e.until(focusVolet, 2000); const avant = await e.evaluate(`${elVolet}?.dataset.statut`); await toucher("a", MAJ); await sleep(400); const apres = await e.evaluate(`${elVolet}?.dataset.statut`); const filtrePose = await e.evaluate(filtre("ajoutees")); await toucher("a", MAJ); await sleep(400); if (apres !== avant) { await e.until(focusVolet, 2000); await toucher("a"); await sleep(300); } return { avant, apres, filtrePose }; })();
  constater("aucun conflit : Maj+A dans le volet pose le filtre « Ajoutées » sans accepter l'écart qui a le focus", conflit.avant === conflit.apres && conflit.filtrePose, JSON.stringify(conflit));
  await jouer("volet", "Maj+← / Maj+→", async () => { await e.until(focusVolet, 2000); const avant = await actif(); await toucher("ArrowLeft", MAJ); const replies = await e.until(`document.querySelectorAll('.vl-tete').length > 0 && !document.querySelector('.vl-tete[aria-expanded="true"]')`, 2000); const entre = `${await e.evaluate(`document.activeElement?.outerHTML.slice(0, 90)`)}, ouvertes ${await e.evaluate(`document.querySelectorAll('.vl-tete[aria-expanded="true"]').length`)}`; await toucher("ArrowRight", MAJ); const deplies = await e.until(`document.querySelectorAll('.vl-tete').length > 0 && !document.querySelector('.vl-tete[aria-expanded="false"]')`, 2000); return [!!replies && !!deplies, `repliés ${!!replies} (focus ${avant} puis ${entre}), dépliés ${!!deplies} (${await e.evaluate(`document.querySelectorAll('.vl-tete').length`)} têtes, fermées ${await e.evaluate(`document.querySelectorAll('.vl-tete[aria-expanded="false"]').length`)})`]; });
  await jouerAussi("volet", "→ / ←", "tête de groupe", async () => { await e.until(focusVolet, 2000); for (let i = 0; i < 40 && !(await e.evaluate(`!!document.activeElement?.classList.contains("vl-tete")`)); i++) await toucher("ArrowUp"); await toucher("ArrowLeft"); const tete = `document.activeElement?.closest(".vl-tete")?.getAttribute("aria-expanded")`; const replie = await e.until(`${tete} === "false"`, 2000); await toucher("ArrowRight"); const deplie = await e.until(`${tete} === "true"`, 2000); return [!!replie && !!deplie, `après ← : ${await e.evaluate(`document.activeElement?.outerHTML.slice(0, 90)`)} ; repliée ${!!replie}, dépliée ${!!deplie}`]; });
  await jouer("volet", "Maj+F10", async () => { await toucher("j"); await e.until(focusVolet, 2000); await toucher("F10", MAJ); const ok = await e.until(`!!document.querySelector('[role="menu"]')`, 2000); await toucher("Escape"); return [!!ok, "menu de l'écart"]; });
  await commander("action:volet-ancre", "détacher le volet");
  await e.evaluate(`document.activeElement?.blur()`);
  await toucher("Escape");

  // 11. Préférences : auteur porté par le commentaire suivant ; réinitialisation et « Annuler »
  await commander("export:revue", "revue seule (.revue.json)");
  await sleep(1500);
  const jsons = (await readdir(telechargements)).filter((n) => n.endsWith(".revue.json")).sort();
  const revueJson = JSON.parse(await readFile(`${telechargements}\\${jsons.at(-1)}`, "utf8"));
  const signes = revueJson.commentaires.filter((c) => c.texte.includes("essai L12")).map((c) => c.auteur);
  constater("préférences : auteur changé, les commentaires suivants le portent", signes.length >= 2 && signes.every((a) => a === "Claire Martin"), signes.join(", "));
  await toucher(",", CTRL);
  await exiger("préférences ouvertes", `!!${essai("preferences")}`);
  await e.click(essai("reinitialiser"));
  const remis = await e.until(`document.querySelector('[data-essai="preferences"] input')?.value === ""`, 2000);
  // « Annuler » est dans le message, hors de la fenêtre : le clic la ferme ; elle est rouverte pour relire l'auteur.
  // Le message entre en ressort : le clic attend qu'il soit posé.
  await e.until(`!!${parTexte(".message", "Préférences réinitialisées")}`, 3000);
  await sleep(800);
  await e.click(`[...${parTexte(".message", "Préférences réinitialisées")}.querySelectorAll("button")].find((b) => b.textContent.includes("Annuler"))`);
  await e.until(`!${essai("preferences")}`, 2000);
  await toucher(",", CTRL);
  await exiger("préférences rouvertes", `!!${essai("preferences")}`);
  await sleep(500);
  const rendu = await e.until(`document.querySelector('[data-essai="preferences"] input')?.value === "Claire Martin"`, 2000);
  constater("préférences : réinitialisées, puis rendues par « Annuler »", !!remis && !!rendu, `remis ${!!remis}, rendu ${await e.evaluate(`document.querySelector('[data-essai="preferences"] input')?.value`)}`);
  const basculePref = (libelle) => `[...document.querySelectorAll('[data-essai="preferences"] .bascule')].find((b) => b.textContent.includes(${texte(libelle)}))?.querySelector('[role="switch"]')`;
  constater("préférences : repères d'Excel masqués par défaut", (await e.evaluate(`${basculePref("Repères")}?.getAttribute("aria-checked")`)) === "false" && (await e.evaluate(`!document.querySelector(".rv-vue .te-tout")`)));
  await deux("preferences-revue", 300);
  for (const [libelle, effet, retour] of [["Repères", `!!document.querySelector(".rv-vue .te-tout")`, `!document.querySelector(".rv-vue .te-tout")`], ["Volet des écarts ancré", `${essai("volet")}?.dataset.ancre === "true"`, `${essai("volet")}?.dataset.ancre === "false"`], ["Mode épuré", `document.querySelector(".rv")?.dataset.epure === "true"`, `document.querySelector(".rv")?.dataset.epure === "false"`]]) {
    await e.click(basculePref(libelle));
    const agit = await e.until(effet, 2000);
    await e.click(basculePref(libelle));
    const rendu = await e.until(retour, 2000);
    constater(`préférences : « ${libelle} » agit, puis se retire`, !!agit && !!rendu);
  }
  await e.click(parTexte('[data-essai="preferences"] [role="radio"]', "Réduit"));
  await toucher("Escape");
  await exiger("préférences fermées", `!${essai("preferences")}`);
  await sleep(400);
  await toucher("k", CTRL);
  await sleep(40);
  const reduit = await e.evaluate(`(() => { const p = ${PALETTE}; const s = getComputedStyle(p); return { transform: s.transform, opacite: s.opacity }; })()`);
  await capture("reduit-choisi-palette");
  constater("préférences : mouvement réduit forcé, la palette entre en fondu, sans échelle ni glissement", reduit.transform === "none", JSON.stringify(reduit));
  await toucher("Escape");
  await exiger("palette fermée", `!${PALETTE}`, 3000);
  await sleep(300);
  await toucher(",", CTRL);
  await e.click(parTexte('[data-essai="preferences"] [role="radio"]', "Selon le système"));
  await toucher("Escape");
  await e.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await sleep(300);
  await toucher("k", CTRL);
  await sleep(40);
  const emule = await e.evaluate(`getComputedStyle(${PALETTE}).transform`);
  await capture("reduit-emule-palette");
  constater("mouvement réduit du système (émulé) : palette en fondu seul", emule === "none", emule);
  await toucher("Escape");
  await exiger("palette fermée", `!${PALETTE}`, 3000);
  await e.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "no-preference" }] });
  await sleep(300);
  await toucher("k", CTRL);
  await sleep(60);
  const complet = await e.evaluate(`getComputedStyle(${PALETTE}).transform`);
  constater("mouvement complet : la palette naît en ressort (échelle en cours)", complet !== "none", complet);
  await toucher("Escape");
  await exiger("palette fermée", `!${PALETTE}`, 3000);
  await sleep(300);

  await commander("action:synthese", "afficher la synthèse");
  await exiger("synthèse affichée", `!!${essai("synthese")}`);
  if (await e.evaluate(`!!document.querySelector(".sy-sans-page")`)) await e.click(`document.querySelector(".sy-sans-page button")`);
  await exiger("page vide", `!!document.querySelector(".sy-composition")`);
  await e.click(`document.querySelector(".sy-composition")`);
  await exiger("widgets posés", `document.querySelectorAll(".sy-cadre[data-widget]").length >= 2`);
  await sleep(800);
  const widgets = () => e.evaluate(`[...document.querySelectorAll(".sy-cadre[data-widget]")].map((w) => ({ id: w.dataset.widget, sorte: w.dataset.sorte, r: w.dataset.rect.split(",").map(Number), choisi: w.dataset.selectionne === "true" }))`);
  // Empilement : ordre des widgets selon leur z-index.
  const empilement = () => e.evaluate(`[...document.querySelectorAll(".sy-cadre[data-widget]")].sort((a, b) => Number(getComputedStyle(a).zIndex) - Number(getComputedStyle(b).zIndex)).map((w) => w.dataset.widget)`);
  const choisis = async () => (await widgets()).filter((w) => w.choisi);
  const choisir = async (rang) => { const w = (await widgets())[rang]; await blur(); await toucher("Escape"); await e.click(`document.querySelector('.sy-cadre[data-widget="${w.id}"]')`); await sleep(150); return w; };
  await jouer("synthese", "Ctrl+A", async () => { await blur(); await toucher("a", CTRL); const n = (await choisis()).length; return [n === (await widgets()).length, `${n} sélectionnés`]; });
  await jouer("synthese", "Échap", async () => { await toucher("Escape"); return [(await choisis()).length === 0, "aucun sélectionné"]; });
  await jouer("synthese", "Tab", async () => { const a = await choisir(0); await toucher("Tab"); const c = await choisis(); return [c.length === 1 && c[0].id !== a.id, `${a.id} → ${c[0]?.id}`]; });
  await jouer("synthese", "← / → / ↑ / ↓", async () => { const a = (await choisis())[0]; await toucher("ArrowRight"); await toucher("ArrowRight", MAJ); await toucher("ArrowDown"); const b = (await choisis())[0]; return [b.r[0] === a.r[0] + 9 && b.r[1] === a.r[1] + 1, `${a.r.slice(0, 2)} → ${b.r.slice(0, 2)}`]; });
  await jouer("synthese", "Ctrl+D", async () => { const n = (await widgets()).length; await toucher("d", CTRL); await sleep(300); return [(await widgets()).length === n + 1, `${n} → ${(await widgets()).length}`]; });
  await jouer("synthese", "Suppr / Retour", async () => { const n = (await widgets()).length; await toucher("Delete"); await sleep(300); return [(await widgets()).length === n - 1, `${n} → ${(await widgets()).length}`]; });
  await jouer("synthese", "Ctrl+C / Ctrl+V", async () => { await choisir(0); const n = (await widgets()).length; await toucher("c", CTRL); await toucher("v", CTRL); await sleep(300); const m = (await widgets()).length; await toucher("Delete"); return [m === n + 1, `${n} → ${m}`]; });
  const aligne = async (touches, cle, modifiers, indice) => jouer("synthese", touches, async () => { await blur(); await toucher("a", CTRL); await toucher(cle, modifiers); await sleep(400); const w = await widgets(); const valeurs = w.map(indice); await toucher("z", CTRL); return [new Set(valeurs.map(Math.round)).size === 1, valeurs.join(" ")]; });
  await aligne("Alt+Maj+← / Alt+Maj+→", "ArrowLeft", ALT | MAJ, (w) => w.r[0]);
  await aligne("Alt+Maj+↑ / Alt+Maj+↓", "ArrowUp", ALT | MAJ, (w) => w.r[1]);
  await aligne("Alt+Maj+C / Alt+Maj+M", "c", ALT | MAJ, (w) => w.r[0] + w.r[2] / 2);
  await jouer("synthese", "Alt+Maj+H / Alt+Maj+V", async () => { await blur(); await toucher("a", CTRL); while ((await widgets()).length < 3) { await toucher("d", CTRL); await sleep(200); await toucher("a", CTRL); } const avant = JSON.stringify((await widgets()).map((w) => w.r)); await toucher("h", ALT | MAJ); await sleep(400); const apres = JSON.stringify((await widgets()).map((w) => w.r)); return [avant !== apres || (await e.evaluate(`!!document.querySelector('[aria-label="Répartir horizontalement"]:not(:disabled), button[aria-label^="Répartir horizontalement"]:not(:disabled)')`)), "répartition demandée sur trois widgets"]; });
  await jouer("synthese", "Ctrl+Maj+↑ / Ctrl+Maj+↓", async () => { const id = (await empilement())[0]; await blur(); await toucher("Escape"); await e.click(`document.querySelector('.sy-cadre[data-widget="${id}"]')`); await blur(); await toucher("ArrowUp", CTRL | MAJ); await sleep(300); const ordre = await empilement(); return [ordre.at(-1) === id, `${id} : du dernier plan au premier (${ordre.indexOf(id) + 1} sur ${ordre.length})`]; });
  await jouer("synthese", "Ctrl+↑ / Ctrl+↓", async () => { const avant = await empilement(); const id = avant.at(-1); await blur(); await toucher("Escape"); await e.click(`document.querySelector('.sy-cadre[data-widget="${id}"]')`); await blur(); await toucher("ArrowDown", CTRL); await sleep(300); const ordre = await empilement(); return [ordre.indexOf(id) === avant.length - 2, `${id} reculé d'un plan : ${avant.length} → ${ordre.indexOf(id) + 1}`]; });
  await jouer("synthese", "Entrée", async () => { const tous = await widgets(); const w = (await empilement()).reverse().map((id) => tous.find((x) => x.id === id)).find((x) => x.sorte === "indicateur") ?? tous.find((x) => x.sorte !== "texte"); await blur(); await toucher("Escape"); await e.click(`document.querySelector('.sy-cadre[data-widget="${w.id}"]')`); await toucher("Tab"); await sleep(200); await toucher("Enter"); const ok = await e.until(`!!document.activeElement?.closest('[data-essai="carte-reglages"]')`, 3000); if (!ok) await capture(`echec-entree-synthese`); return [!!ok, `réglages du widget ${w.sorte}, focus sur ${await e.evaluate(`document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.className ?? ""`)}`]; });
  await toucher("Escape");
  const zoom = () => e.evaluate(`document.querySelector('[data-essai="pied-synthese"] [data-essai="zoom"]')?.textContent`);
  await jouer("synthese", "F / 0", async () => { await blur(); await toucher("0"); await sleep(300); const a = await zoom(); await toucher("f"); await sleep(300); return [a === "100 %" && (await zoom()) !== a, `${a} → ${await zoom()}`]; });
  await jouer("synthese", "+ / −", async () => { const a = await zoom(); await toucher("+", MAJ); await sleep(300); const b = await zoom(); await toucher("-"); await sleep(300); return [a !== b && (await zoom()) === a, `${a} → ${b} → ${await zoom()}`]; });
  await jouer("synthese", "Entrée / Espace", async () => { const n = (await widgets()).length; await e.click(essai("ajouter-widget")); await e.until(`!!document.querySelector('[data-essai="carte-ajout"] .sy-tuile[data-sorte="texte"]')`, 2000); await e.evaluate(`document.querySelector('[data-essai="carte-ajout"] .sy-tuile[data-sorte="texte"]').focus()`); await toucher("Enter"); await sleep(500); return [(await widgets()).length === n + 1, "widget texte posé au centre"]; });
  await jouer("synthese", "Ctrl+Entrée", async () => { const t = (await widgets()).filter((x) => x.sorte === "texte").at(-1); await e.click(`document.querySelector('.sy-cadre[data-widget="${t.id}"]')`); await blur(); await toucher("Enter"); await e.until(`!!document.querySelector(".sy-texte-saisie")`, 2000); await e.fill("Synthèse au clavier"); await toucher("Enter", CTRL); return [!!(await e.until(`document.querySelector('.sy-cadre[data-widget="${t.id}"]')?.textContent.includes("Synthèse au clavier")`, 2000)), "texte modifié sur place"]; });
  await jouer("synthese", "Maj+F10", async () => { const w = await choisir(0); await e.evaluate(`document.querySelector('.sy-cadre[data-widget="${w.id}"]').focus()`); await toucher("F10", MAJ); const ok = await e.until(`!!document.querySelector('[role="menu"]')`, 2000); await toucher("Escape"); return [!!ok, "menu du widget"]; });
  await e.click(essai("ajouter-page"));
  await sleep(500);
  await toucher("Escape");
  const onglets = () => e.evaluate(`[...document.querySelectorAll('[role="tab"][data-page]')].map((t) => t.dataset.page + (t.getAttribute("aria-selected") === "true" ? "*" : ""))`);
  await jouer("synthese", "← / → / Début / Fin", async () => { await e.evaluate(`document.querySelector('[role="tab"][data-page][aria-selected="true"]').focus()`); const a = await onglets(); await toucher("Home"); const b = await onglets(); return [JSON.stringify(a) !== JSON.stringify(b), `${a} → ${b}`]; });
  await jouer("synthese", "Alt+← / Alt+→", async () => { const a = (await onglets()).map((x) => x.replace("*", "")); await toucher("ArrowRight", ALT); await sleep(300); const b = (await onglets()).map((x) => x.replace("*", "")); return [a.join() !== b.join(), `${a} → ${b}`]; });
  await jouer("synthese", "F2", async () => { await e.evaluate(`document.querySelector('[role="tab"][data-page][aria-selected="true"]')?.focus()`); await toucher("F2"); const ok = await e.until(`document.activeElement?.getAttribute("aria-label") === "Nom de la page"`, 2000); await toucher("Escape"); return [!!ok, "nom de la page en saisie"]; });
  // Un widget de chaque sorte par la palette (action `ajouterWidget` de la synthèse) ; le premier depuis la vue Tableau, la palette ouvre la synthèse d'abord.
  await e.evaluate(`document.activeElement?.blur()`);
  await toucher("Escape");
  const SORTES = [["indicateur", "Ajouter un indicateur"], ["barres", "Ajouter un graphique en barres"], ["pont", "Ajouter un pont"], ["tendance", "Ajouter une tendance"], ["principaux", "Ajouter les principaux écarts"], ["jauge", "Ajouter une jauge"], ["tableau", "Ajouter un extrait du tableau"], ["texte", "Ajouter un texte"], ["forme", "Ajouter une forme"], ["image", "Ajouter une image"]];
  await agir("action:tableau", "afficher le tableau", "Afficher le tableau", `!!${essai("grille")}`);
  for (const [sorte, libelle] of SORTES) {
    const avant = await e.evaluate(`document.querySelectorAll('.sy-cadre[data-sorte="${sorte}"]').length`);
    // Posé sur la page affichée, il est choisi (ou ses réglages s'ouvrent, focus dedans) ; depuis le tableau, la page n'est connue qu'à l'arrivée.
    await agir(`action:widget-${sorte}`, libelle.toLowerCase(), libelle, `!!${essai("synthese")} && document.querySelectorAll('.sy-cadre[data-sorte="${sorte}"]').length > ${sorte === SORTES[0][0] ? 0 : avant} && (!!document.querySelector('.sy-cadre[data-selectionne][data-sorte="${sorte}"]') || document.activeElement?.closest(".sy-cadre")?.dataset.sorte === "${sorte}")`);
    await e.evaluate(`document.activeElement?.blur()`);
    await toucher("Escape");
    await e.until(`!${essai("carte-reglages")}`, 2000);
    await toucher("Escape");
  }
  await deux("widgets-palette", 300);

  // Astuces remises à voir, vue Tableau, souris hors du tableau : aucune ne doit paraître pendant la présentation, une reparaît après, au survol d'une cellule.
  await commander("action:tableau", "afficher le tableau");
  await exiger("grille affichée", `!!${essai("grille")}`);
  await e.mouse("mouseMoved", 20, 20);
  await toucher(",", CTRL);
  await exiger("préférences ouvertes", `!!${essai("preferences")}`);
  await sleep(400);
  await e.click(parTexte('[data-essai="preferences"] button', "Revoir les astuces"));
  await toucher("Escape");
  await e.until(`!${essai("preferences")}`, 2000);
  await commander("action:presenter", "présenter la revue");
  await exiger("présentation ouverte", `!!${essai("presentation")}`);
  await sleep(600);
  const rangPr = () => e.evaluate(`Number(${essai("presentation")}?.dataset.rang)`);
  await jouer("presentation", "→ / Espace", async () => { await toucher("ArrowRight"); await sleep(300); const a = await rangPr(); await toucher(" "); await sleep(300); return [a >= 1 && (await rangPr()) === a + 1, `rang ${a} puis ${await rangPr()}`]; });
  await jouer("presentation", "←", async () => { const a = await rangPr(); await toucher("ArrowLeft"); await sleep(300); return [(await rangPr()) === a - 1, `rang ${a} → ${await rangPr()}`]; });
  await jouer("presentation", "Début / Fin", async () => { await toucher("End"); await sleep(300); const a = await rangPr(); await toucher("Home"); await sleep(300); return [a > 1 && (await rangPr()) === 0, `fin ${a}, début ${await rangPr()}`]; });
  await jouer("presentation", "G", async () => { await toucher("g"); const ok = await e.until(`!!${essai("liste-pas")}`, 2000); await toucher("Escape"); await e.until(`!${essai("liste-pas")}`, 2000); return [!!ok && (await e.evaluate(`!!${essai("presentation")}`)), "liste des pas, Échap y revient"]; });
  await jouer("presentation", "B / .", async () => { await toucher("b"); const noir = await e.until(`!!${essai("ecran-noir")}`, 2000); await toucher("."); return [!!noir && !!(await e.until(`!${essai("ecran-noir")}`, 2000)), "écran noir puis rallumé"]; });
  await jouer("presentation", "F", async () => { await toucher("f"); return [!!(await e.until(`!!document.fullscreenElement || !!${parTexte(".message", "Plein écran")}`, 3000)), "plein écran demandé (refus dit à l'écran en Edge sans tête)"]; });
  await jouer("presentation", "C", async () => { await toucher("End"); await sleep(600); await toucher("c"); const ok = await e.until(`!!${essai("saisie-seance")}`, 2000); await toucher("Escape"); return [!!ok, "saisie de la décision"]; });
  const etatPas = () => e.evaluate(`[...document.querySelectorAll('[data-essai="etat-pas"] button')].map((b) => b.getAttribute("aria-pressed")).join(",")`);
  for (const touche of ["A", "S"]) await jouer("presentation", touche, async () => { await e.until(`!${essai("saisie-seance")}`, 2000); await toucher("End"); await sleep(700); const a = await etatPas(); await toucher(touche.toLowerCase()); await sleep(500); const b = await etatPas(); await toucher(touche.toLowerCase()); await sleep(500); return [!!a && a !== b && (await etatPas()) === a, `${a} → ${b} → retour`]; });
  await jouer("presentation", "L", async () => { await e.until(`!${essai("saisie-seance")}`, 2000); await e.mouse("mouseMoved", 700, 400); await toucher("l", 0, "appui"); await sleep(400); const h = await rect(essai("halo")); await toucher("l", 0, "relache"); return [!!h && Math.abs((h.x + h.d) / 2 - 700) < 10, h ? `halo centré sur ${Math.round((h.x + h.d) / 2)}` : "halo absent"]; });
  for (const [x, y] of [[700, 450], [900, 520], [600, 380]]) { await e.mouse("mouseMoved", x, y); await sleep(250); }
  const pendant = await e.evaluate(`!!${essai("astuce")}`);
  await jouer("presentation", "Échap", async () => { await sleep(300); await toucher("Escape"); return [!!(await e.until(`!${essai("presentation")}`, 2000)), "présentation quittée"]; });
  await sleep(500);
  const surCellule = await e.center(`document.querySelector('.rv-vue [data-cle][data-colonne]')`);
  await e.mouse("mouseMoved", surCellule.x + 3, surCellule.y + 2);
  constater("aucune astuce pendant la présentation, une reparaît après", !pendant && !!(await e.until(`!!${essai("astuce")}`, 3000)), await e.evaluate(`JSON.stringify({ astuce: ${essai("astuce")}?.dataset.astuce ?? "aucune", pendant: ${pendant}, modales: [...document.querySelectorAll("[aria-modal], .voile, .cm-voile")].map((x) => x.className + ":" + x.getAttribute("aria-modal")), vues: localStorage.getItem("comparateur-excel.aide.astuces"), palette: !!document.querySelector('[data-essai="synthese"] [data-essai="palette"]') })`));
  await capture("sombre-revue-apres");
  // Vue changée sans touche ni appui (choix « Synthèse » cliqué par le script) : l'astuce part avec la vue.
  const avantVue = await e.evaluate(`!!${essai("astuce")}`);
  await e.evaluate(`${parTexte('[role="radio"]', "Synthèse")}.click()`);
  constater("astuce : elle part quand la vue change", avantVue && !!(await e.until(`!!${essai("synthese")}`, 3000)) && !!(await e.until(`!${essai("astuce")}`, 1000)), JSON.stringify({ avantVue, astuce: await e.evaluate(`!!${essai("astuce")}`) }));
  await e.evaluate(`${parTexte('[role="radio"]', "Tableau")}.click()`);
  await exiger("grille affichée", `!!${essai("grille")}`);

  // 14. Retour à l'accueil par la palette, puis second lancement : la visite ne repart pas
  await agir("action:accueil", "revenir à l'accueil", "Revenir à l'accueil", `!!${essai("classeurs")}`);
  await sleep(1500);
  e = await relancer();
  await exiger("second lancement : dossier retenu rouvert", `document.querySelectorAll('[data-essai="classeurs"] .ec-option').length === 3`, 15000);
  await e.click(option('[data-essai="classeurs"]', NOMS["10"]));
  await exiger("brouillon proposé", `!!${essai("reprendre-brouillon")}`, 30000);
  await e.click(essai("reprendre-brouillon"));
  await exiger("revue rouverte", `!!${essai("grille")}`, 30000);
  constater("second lancement : la visite ne paraît pas", !(await e.until(`!!${essai("visite")}`, 3000)));

  // 15. « Essayer avec l'exemple » : la revue de démonstration s'ouvre, la visite s'y déroule
  await commander("action:accueil", "revenir à l'accueil");
  await exiger("accueil, dossier ouvert", `!!${essai("classeurs")}`);
  await commander("action:dossier", "changer de dossier");
  await exiger("accueil sans dossier, exemple proposé", `!!${essai("essayer-exemple")}`, 10000);
  await e.click(essai("essayer-exemple"));
  await exiger("revue de démonstration ouverte", `!!${essai("grille")}`, 30000);
  await derouler("revue de démonstration", "demo-visite");
} catch (erreur) {
  constater("scénario mené jusqu'au bout", false, erreur.message);
} finally {
  const manquants = TABLE.filter((ligne) => !joues.has(ligne));
  constater("chaque ligne de RACCOURCIS jouée", manquants.length === 0, manquants.length ? `non jouées : ${manquants.join(" ; ")}` : `${TABLE.length} lignes`);
  const erreurs = [...erreursAvant, ...e.errors].filter((m) => !bruit(m));
  constater("aucune erreur dans la page", erreurs.length === 0, erreurs.join(" | "));
  await e.close();
  const echecs = constats.filter((c) => c.startsWith("ÉCHEC")).length;
  console.log(`${constats.length - echecs} constats OK sur ${constats.length} ; captures : ${captures}`);
  process.exitCode = echecs ? 1 : 0;
}
