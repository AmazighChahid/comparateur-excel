import { execFileSync } from "node:child_process";
import { copyFile, mkdir, readdir, readFile, rm, stat, utimes, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { launch, sleep } from "./cdp.mjs";

const projet = fileURLToPath(new URL("..", import.meta.url)).replace(/\\$/, "");
const atelier = `${process.env.LOCALAPPDATA}\\Temp\\${process.env.COMPARATEUR_ATELIER ?? "cmpxl-l10"}`;
const PORT = Number(process.env.COMPARATEUR_PORT ?? 9351);
const url = (chemin) => `file:///${chemin.replace(/\\/g, "/").replace(/ /g, "%20")}`;
const page = url(`${atelier}\\dist\\index.html`);
const dossier = `${atelier}\\essai\\Suivi ATLAS`;
const volume = `${atelier}\\essai\\Volume`;
const captures = `${atelier}\\captures`;
const telechargements = `${atelier}\\telechargements`;
const NOMS = { "09": "Suivi coûts projet ATLAS - 2026-09.xlsx", "10": "Suivi coûts projet ATLAS - 2026-10.xlsx" };
const DATES = { "09": "2026-10-05T17:30:00", "10": "2026-11-04T17:30:00" };
const attendu = JSON.parse(await readFile(`${projet}\\essais\\jeu-essai\\attendu.json`, "utf8"));
const TOUCHES = { ArrowRight: [39, "ArrowRight"], ArrowLeft: [37, "ArrowLeft"], Home: [36, "Home"], End: [35, "End"], Escape: [27, "Escape"], Enter: [13, "Enter", "\r"], " ": [32, "Space", " "], g: [71, "KeyG", "g"], b: [66, "KeyB", "b"], f: [70, "KeyF", "f"], c: [67, "KeyC", "c"], l: [76, "KeyL", "l"], s: [83, "KeyS", "s"], a: [65, "KeyA", "a"], E: [69, "KeyE"] };
const CTRL = 2;
const MAJ = 8;
const constats = [];
// Habillage clair des captures : COMPARATEUR_CLAIR=0 le saute quand la grille est montée.
const AVEC_CLAIR = process.env.COMPARATEUR_CLAIR !== "0";
const GRILLE = `!!document.querySelector('.rv-vue [data-cle][data-colonne]')`;
// Sonde de l'accueil sur le dossier « Exemple » voisin de la page : absent dans cet atelier, refus attendu.
const bruit = (m) => m.includes("dist/Exemple/");

await rm(`${atelier}\\essai`, { recursive: true, force: true });
for (const d of [captures, telechargements, `${atelier}\\profil`, `${atelier}\\profil-figee`, `${atelier}\\profil-volume`]) await rm(d, { recursive: true, force: true });
for (const d of [dossier, volume, captures, telechargements]) await mkdir(d, { recursive: true });
for (const [mois, nom] of Object.entries(NOMS)) {
  await copyFile(`${projet}\\essais\\jeu-essai\\${nom}`, `${dossier}\\${nom}`);
  await utimes(`${dossier}\\${nom}`, new Date(DATES[mois]), new Date(DATES[mois]));
}
for (const nom of ["Volume A.xlsx", "Volume B.xlsx"]) await copyFile(`${projet}\\essais\\jeu-essai\\Volume\\${nom}`, `${volume}\\${nom}`);

let e = await launch({ port: PORT, profile: `${atelier}\\profil`, width: 1600, height: 1000, args: ["--allow-file-access-from-files"] });

const constater = (libelle, vrai, detail = "") => {
  constats.push(`${vrai ? "OK  " : "ÉCHEC"} ${libelle}${detail !== "" ? ` : ${detail}` : ""}`);
  console.log(constats.at(-1));
};
const capture = (nom) => e.screenshot(`${captures}\\${nom}.png`);
const exiger = async (libelle, expression, delai = 8000) => {
  const valeur = await e.until(expression, delai);
  if (!valeur) {
    await capture(`echec-${constats.length}`);
    constater(libelle, false, `jamais vrai : ${expression}${e.errors.filter((m) => !bruit(m)).length ? ` ; erreurs de la page : ${e.errors.filter((m) => !bruit(m)).join(" | ")}` : ""}`);
    throw new Error(`Arrêt : ${libelle}`);
  }
  return valeur;
};
/** Même écran en sombre puis en clair. */
const deux = async (nom, attente = 900) => {
  await sleep(attente);
  await capture(`sombre-${nom}`);
  if (!AVEC_CLAIR && (await e.evaluate(GRILLE))) return;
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
const toucher = async (nom, modifiers = 0, type = "les deux") => {
  const [code, codeNom, caractere] = TOUCHES[nom];
  const avecTexte = caractere && !(modifiers & CTRL);
  if (type !== "relache") await e.send("Input.dispatchKeyEvent", { type: avecTexte ? "keyDown" : "rawKeyDown", key: nom, code: codeNom, windowsVirtualKeyCode: code, modifiers, ...(avecTexte ? { text: caractere } : {}) });
  if (type !== "appui") await e.send("Input.dispatchKeyEvent", { type: "keyUp", key: nom, code: codeNom, windowsVirtualKeyCode: code, modifiers });
};
const transition = () => sleep(450);
// Un clic donné pendant une transition de vue ou un calcul lourd (volume) peut se perdre : il est redonné toutes les 15 s tant que l'étape ne paraît pas.
const suivant = async (id, delai = 8000) => {
  const fin = Date.now() + delai;
  while (Date.now() < fin) {
    await e.click(essai("etape-suivante"));
    if (await e.until(`!!${essai(`etape-${id}`)}`, Math.min(15000, fin - Date.now()))) { await transition(); return; }
  }
  await exiger(`étape « ${id} » affichée`, `!!${essai(`etape-${id}`)}`, 100);
};
/** Attend un fichier téléchargé dont le nom vérifie `filtre`. */
const fichierRecu = async (filtre, delai = 20000) => {
  const fin = Date.now() + delai;
  while (Date.now() < fin) {
    const nom = (await readdir(telechargements)).find((n) => filtre(n) && !n.endsWith(".crdownload"));
    if (nom) { await sleep(300); return nom; }
    await sleep(150);
  }
  return null;
};
const message = (contenu) => e.until(`${parTexte(".message", contenu)}?.textContent`, 15000);

/** Monte une revue dans le dossier ouvert : principal, tableau, version comparée (tableau repris ou choisi). */
const monter = async (principal, tableau, compare, tableauCompare = null, delai = 8000) => {
  await e.click(option('[data-essai="classeurs"]', principal));
  await exiger(`classeur ${principal} lu`, `!!${essai("nouvelle-revue")}`, 60000);
  await e.click(essai("nouvelle-revue"));
  await exiger("montage ouvert", `!!${essai("etape-tableau")}`);
  await transition();
  await e.click(option('[data-essai="tableaux-principal"]', tableau));
  await suivant("version", delai);
  await e.click(option('[data-essai="classeurs-compares"]', compare));
  await exiger(`tableau de ${compare} lu`, `!!${essai("tableau-repris")} || !!${essai("tableaux-compares")}`, 60000);
  if (tableauCompare) await e.click(option('[data-essai="tableaux-compares"]', tableauCompare));
  await suivant("colonnes", delai);
  await suivant("pivot", delai);
  await exiger("pivot proposé", `!!document.querySelector('[data-essai="candidats-pivot"] .ec-option.choisie')`, 30000);
  await e.click(essai("etape-suivante"));
};
const ajouterTableau = async (tableau, tableauCompare) => {
  await sleep(800);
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
};

// Pas affiché : identité, valeurs de la carte, rectangle du halo comparé à celui de la cellule visée (marge de 6 px), une fois le ressort posé.
const LIRE_PAS = `(() => {
  const racine = document.querySelector('[data-essai="presentation"]'), carte = document.querySelector('[data-essai="carte"]');
  if (!racine || !carte) return null;
  const cle = carte.dataset.cle, colonne = carte.dataset.colonne, vue = document.querySelector(".rv-vue"), bornes = vue.getBoundingClientRect();
  const cellules = [...vue.querySelectorAll('[data-cle="' + CSS.escape(cle) + '"]' + (colonne ? '[data-colonne="' + CSS.escape(colonne) + '"]' : "[data-colonne]"))];
  if (!cellules.length) return { cle, colonne, absente: true };
  const r = cellules.map((c) => c.getBoundingClientRect());
  const cellule = { x: Math.max(Math.min(...r.map((q) => q.left)), bornes.left), y: Math.max(Math.min(...r.map((q) => q.top)), bornes.top), d: Math.min(Math.max(...r.map((q) => q.right)), bornes.right), b: Math.min(Math.max(...r.map((q) => q.bottom)), bornes.bottom) };
  const h = document.querySelector('[data-essai="halo"]').getBoundingClientRect();
  const ecart = Math.max(Math.abs(h.left - cellule.x + 6), Math.abs(h.top - cellule.y + 6), Math.abs(h.right - cellule.d - 6), Math.abs(h.bottom - cellule.b - 6));
  const lu = (s) => carte.querySelector(s + " .lecteur")?.textContent ?? null;
  const visible = cellule.d - cellule.x > 4 && cellule.b - cellule.y > 4;
  const carteRect = carte.getBoundingClientRect();
  const couvre = carteRect.top < cellule.b && carteRect.bottom > cellule.y && carteRect.left < cellule.d && carteRect.right > cellule.x;
  return { rang: Number(racine.dataset.rang), cle, colonne, avant: lu(".pr-avant"), apres: lu(".pr-apres"), ecart: lu(".pr-ecart-valeur") ?? carte.querySelector(".pr-ecart-valeur")?.textContent ?? null, commentaire: carte.querySelector('[data-essai="commentaire-pas"]')?.textContent ?? null, diff: carte.querySelector(".pr-diff")?.textContent ?? null, celluleTexte: cellules.length === 1 ? cellules[0].textContent : null, haloEcart: Math.round(ecart * 10) / 10, visible, couvre };
})()`;
const lirePas = async () => { await sleep(1300); return e.evaluate(LIRE_PAS); };
const nombre = (t) => Number(String(t).replace(/[^\d,−-]/g, "").replace("−", "-").replace(",", "."));
/** Valeurs de la carte face à attendu.json (nombre, taux, catégorie, texte) ; la valeur principale se lit aussi dans la cellule. */
const conforme = (p) => {
  if (!p || p.absente) return [false, JSON.stringify(p)];
  const tableaux = attendu.comparaisons[0].tableaux.slice(0, 2);
  const voulu = tableaux.flatMap((t) => t.cellules).find((c) => c.cle.join("¦").toLowerCase() === p.cle && c.colonne === p.colonne);
  // Ligne : rectangle réuni de ses cellules, rendues par colonnes virtualisées pendant que le halo s'étire ; 6 px de jeu.
  const halo = p.haloEcart <= (p.colonne ? 2 : 6) && p.visible && !p.couvre;
  if (!p.colonne) return [halo, `ligne ${p.cle}, halo à ${p.haloEcart} px`];
  if (!voulu) return [false, `écart ${p.cle} · ${p.colonne} absent de attendu.json`];
  if (voulu.type === "texteLong") return [halo && !!p.diff && String(voulu.apres.v).split(/\s+/).every((mot) => p.diff.includes(mot)), `${p.cle} · ${p.colonne} : passages comparés « ${p.diff} », halo à ${p.haloEcart} px de la cellule${p.couvre ? ", carte sur la cellule" : ""}`];
  const proche = (lu, v) => voulu.type === "taux" ? Math.abs(nombre(lu) / 100 - v) < 0.006 : voulu.type === "nombre" ? Math.abs(nombre(lu) - v) < 0.051 : voulu.type === "date" ? true : lu === v;
  const valeurs = proche(p.avant, voulu.avant.v) && proche(p.apres, voulu.apres.v) && (p.celluleTexte === null || p.celluleTexte.replace(/\s/g, "").includes(p.apres.replace(/\s/g, "")));
  return [halo && valeurs, `${p.cle} · ${p.colonne} : ${p.avant} → ${p.apres} (${p.ecart}), halo à ${p.haloEcart} px de la cellule${p.couvre ? ", carte sur la cellule" : ""}`];
};
const constaterPas = async (libelle, rangVoulu = null) => {
  const p = await lirePas();
  const [ok, detail] = conforme(p);
  constater(libelle, ok && (rangVoulu === null || p.rang === rangVoulu), `rang ${p?.rang} ; ${detail}`);
  return p;
};
/** Va au pas dont l'intitulé est cherché dans la liste (G). */
const allerA = async (recherche) => {
  await toucher("g");
  await exiger("liste des pas ouverte", `!!${essai("liste-pas")}`);
  await sleep(250);
  await e.send("Input.insertText", { text: recherche });
  await sleep(200);
  await toucher("Enter");
  await exiger(`liste fermée après « ${recherche} »`, `!${essai("liste-pas")}`);
};
const sansVisite = async () => {
  await e.evaluate(`localStorage.setItem("comparateur-excel.aide.visite", "true"); localStorage.setItem("comparateur-excel.aide.astuces", '"clicDroit,versions,glisser"'); localStorage.setItem("comparateur-excel.auteur", '"Jonathan B."')`);
  await e.send("Page.reload", { ignoreCache: true });
  await sleep(800);
};
/** Ouvre « ⋯ » puis son sous-menu « Exporter » ; un clic perdu pendant qu'une grande grille s'affiche est redonné. */
const ouvrirExporter = async () => {
  for (let i = 0; i < 4 && !(await e.evaluate(`!!${parTexte('[role^="menuitem"]', "Exporter")}`)); i++) {
    await e.click(essai("menu-plus"));
    await e.until(`!!${parTexte('[role^="menuitem"]', "Exporter")}`, 4000);
  }
  const p = await e.center(parTexte('[role^="menuitem"]', "Exporter"));
  await e.mouse("mouseMoved", p.x, p.y);
  await exiger("sous-menu « Exporter » ouvert", `!!${parTexte('[role^="menuitem"]', "Page figée")}`);
};
/** Arme la mesure de la prochaine frappe : `window.__latence` rendra, en ms, le temps de la frappe (horodatage de l'événement) à la première image peinte après le changement de pas (-1 si le pas n'a pas changé en 4 s). */
const armer = () => e.evaluate(`window.__latence = new Promise((fin) => { setTimeout(() => fin(-1), 4000); const ecoute = (ev) => { window.removeEventListener("keydown", ecoute, true); const racine = () => document.querySelector('[data-essai="presentation"]'); const avant = racine().dataset.rang; const voir = () => { if (racine().dataset.rang !== avant) requestAnimationFrame(() => fin(Math.round(performance.now() - ev.timeStamp))); else requestAnimationFrame(voir); }; requestAnimationFrame(voir); }; window.addEventListener("keydown", ecoute, true); }); true`);
const mesurer = async (touche) => {
  await armer();
  await toucher(touche);
  return e.evaluate("window.__latence");
};
const menu = async (libelle) => {
  await ouvrirExporter();
  await e.click(parTexte('[role^="menuitem"]', libelle));
};

try {
  // Revue 10 contre 09 : T_CAT, puis T_Risques (TableauRisques en 09)
  await e.goto(page);
  await sansVisite();
  await exiger("accueil", `!!document.querySelector(".ac-chemin input")`);
  await e.click(`document.querySelector(".ac-chemin input")`);
  await e.fill(dossier);
  await e.click(essai("ouvrir-chemin"));
  await exiger("dossier ouvert", `document.querySelectorAll('[data-essai="classeurs"] .ec-option').length === 2`);
  await monter(NOMS["10"], "T_CAT", NOMS["09"]);
  await exiger("revue ouverte, grille aux cellules repérées", `document.querySelectorAll('.rv-vue [data-cle][data-colonne]').length > 20`, 20000);
  await ajouterTableau("T_Risques", "TableauRisques");
  // Onglet T_CAT affiché avant la présentation (un clic donné pendant la transition de l'ajout se perd : redonné) ; la présentation finit sur T_Risques et doit le rendre.
  for (let i = 0; i < 4 && !(await e.evaluate(`${parTexte('[role="tab"]', "T_CAT")}?.getAttribute("aria-selected") === "true"`)); i++) { await e.click(parTexte('[role="tab"]', "T_CAT")); await sleep(600); }
  await transition();

  // Lancement : aucun commentaire encore, d'où « significatifs » par défaut ; la page de synthèse du jeu d'essai est vide, d'où ni bascule ni pas de synthèse
  const ongletAvant = await e.evaluate(`document.querySelector('[role="tab"][aria-selected="true"]')?.textContent.replace(/\\d+/g, "")`);
  await e.click(essai("presenter"));
  await exiger("présentation lancée sur l'ouverture", `!!${essai("ouverture-presentation")}`);
  const choixDefaut = await e.evaluate(`document.querySelector('[data-essai="ouverture-presentation"] [role="radio"][aria-checked="true"]')?.textContent`);
  constater("ouverture : titre, versions, bilan par tableau, jauge ; sans commentaire, « significatifs » par défaut", choixDefaut?.startsWith("Significatifs") && (await e.evaluate(`${essai("ouverture-presentation")}.textContent`)).includes("écarts à présenter") && (await e.evaluate(`document.querySelectorAll('[data-essai="bilan-presentation"] tbody tr').length`)) === 2, `choix : ${choixDefaut} ; ${await e.evaluate(`[...document.querySelectorAll('[data-essai="bilan-presentation"] tbody tr')].map((t) => t.textContent).join(" | ")`)}`);
  const sansBascule = await e.evaluate(`!document.querySelector('[data-essai="ouverture-presentation"] [role="switch"]')`);
  await e.click(parTexte('[data-essai="ouverture-presentation"] [role="radio"]', "Tous"));
  await exiger("choix « tous »", `${essai("ouverture-presentation")}.textContent.includes("écarts à présenter")`);
  await e.evaluate(`document.activeElement.blur(); document.querySelector('[data-essai="presentation"]').focus()`);
  await deux("presentation-ouverture", 1200);

  // Trois pas en avant, commentés en séance (C) ; un en arrière
  const commenter = async (phrase) => {
    await toucher("c");
    await exiger("saisie en séance ouverte", `!!${essai("saisie-seance")}`);
    await sleep(300);
    await e.send("Input.insertText", { text: phrase });
    await toucher("Enter", CTRL);
    await exiger("décision enregistrée dans la carte", `${essai("commentaire-pas")}?.textContent.includes(${texte(phrase.slice(0, 20))})`);
  };
  const latences = [];
  latences.push(await mesurer("ArrowRight"));
  const p1 = await constaterPas("pas 1 : halo sur la cellule, carte aux bonnes valeurs", 1);
  const lecturePas1 = await e.evaluate(`document.querySelector('[data-essai="carte"] .pr-lecture')?.textContent`);
  constater("lecture d'un écart sans sens favorable : « Neutre »", lecturePas1 === "Neutre", lecturePas1 ?? "absente");
  constater("page de synthèse vide hors du déroulé : aucune bascule, l'ouverture mène au premier écart", sansBascule && !(await e.evaluate(`!!${essai("pas-synthese")}`)) && p1?.rang === 1 && !!p1?.colonne, `bascule absente : ${sansBascule} ; pas 1 : ${p1?.cle} · ${p1?.colonne}`);
  await commenter("Hausse de l'engagé validée en comité de pilotage du 4 novembre.");
  const justifieParTexte = await e.evaluate(`({ coche: ${essai("accepter-pas")}?.className.includes("favorable"), accepte: ${essai("accepter-pas")}?.getAttribute("aria-pressed"), pastille: ${essai("carte")}.querySelector(".pr-meta")?.textContent })`);
  constater("saisie en séance : le texte justifie l'écart (coche verte, non « accepté »)", justifieParTexte.coche && justifieParTexte.accepte !== "true", JSON.stringify(justifieParTexte));
  await deux("presentation-pas-nombre");
  latences.push(await mesurer("ArrowRight"));
  await constaterPas("pas 2 (→)", 2);
  await commenter("Rebasage du budget : écart attendu, sans effet sur la marge.");
  // Ctrl+S pendant la présentation : l'état enregistre (ici sans droit d'écriture : replis proposés sous la présentation), la présentation ne l'avale pas ; l'encart d'incident reste sous la présentation, un message le dit.
  await toucher("s", CTRL);
  const replis = !!(await e.until(`!!${essai("replis")}`, 6000));
  const dit = await e.until(`${parTexte(".message", "vous attendent sur l'écran de revue")}?.textContent`, 4000);
  const couvert = await e.evaluate(`(() => { const r = ${essai("incident")}.getBoundingClientRect(); return !!document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('[data-essai="presentation"]'); })()`);
  constater("Ctrl+S agit pendant la présentation ; l'encart d'incident ne couvre pas la carte, un message le dit", replis && !!dit && couvert && (await e.evaluate(`!!${essai("presentation")}`)), `replis proposés : ${replis} ; encart sous la présentation : ${couvert} ; message : ${dit}`);
  await e.evaluate(`document.querySelector('[data-essai="presentation"]').focus()`);
  latences.push(await mesurer(" "));
  await constaterPas("pas 3 (Espace)", 3);
  // Drapeau et coche en haut de la carte, lisibles à 5 mètres ; S marque à suivre, A accepte dans l'état
  const avantAS = await e.evaluate(`({ suivi: ${essai("suivre-pas")}.getAttribute("aria-pressed"), accepte: ${essai("accepter-pas")}.getAttribute("aria-pressed"), taille: Math.round(${essai("suivre-pas")}.querySelector("svg").getBoundingClientRect().width), titre: Math.round(parseFloat(getComputedStyle(${essai("carte")}.querySelector(".pr-titre")).fontSize)) })`);
  await toucher("s");
  await toucher("a");
  const apresAS = await e.until(`(() => { const s = ${essai("suivre-pas")}.getAttribute("aria-pressed"), a = ${essai("accepter-pas")}.getAttribute("aria-pressed"); return s === "true" && a === "true" ? { suivi: s, accepte: a, coche: ${essai("accepter-pas")}.className.includes("favorable"), meta: ${essai("carte")}.querySelector(".pr-meta")?.textContent } : null; })()`, 4000);
  await deux("presentation-etat-pas", 500);
  constater("drapeau et coche en haut de la carte, grands (icône ≥ 28 px) ; S marque à suivre, A accepte dans l'état", avantAS.suivi === "false" && avantAS.accepte === "false" && avantAS.taille >= 28 && !!apresAS?.coche, `avant : ${JSON.stringify(avantAS)} ; après S puis A : ${JSON.stringify(apresAS)}`);
  await toucher("s");
  await toucher("a");
  await exiger("S et A défont drapeau et acceptation", `${essai("suivre-pas")}.getAttribute("aria-pressed") === "false" && ${essai("accepter-pas")}.getAttribute("aria-pressed") === "false"`);
  latences.push(await mesurer("ArrowLeft"));
  const retour = await constaterPas("pas 2 retrouvé (←), commentaire en grand", 2);
  constater("commentaire saisi en séance affiché au retour", retour?.commentaire?.includes("Rebasage du budget"), retour?.commentaire ?? "");
  await toucher("Home");
  await exiger("Début : ouverture", `!!${essai("ouverture-presentation")}`);
  await toucher("End");
  const fin = await lirePas();
  constater("Fin : dernier pas", fin?.rang === Number(await e.evaluate(`document.querySelector('[data-essai="rang"]')?.textContent.match(/\\/ (\\d+)/)?.[1]`)), `rang ${fin?.rang}`);

  // Réactivité : chaque geste rejoué trois fois, médiane par geste (poste partagé avec d'autres intervenants : un passage isolé peut être retardé par une tâche étrangère)
  const series = { "ouverture → premier écart": [], "→": [], "←": [] };
  for (let i = 0; i < 3; i++) {
    await toucher("Home");
    await sleep(1200);
    series["ouverture → premier écart"].push(await mesurer("ArrowRight"));
    await sleep(1200);
    series["→"].push(await mesurer("ArrowRight"));
    await sleep(1200);
    series["←"].push(await mesurer("ArrowLeft"));
    await sleep(1200);
  }

  // Aller à un pas par la liste (G), un pas de chaque type d'écart
  for (const [recherche, nom] of [["R-003 · Statut", "categorie"], ["R-005 · Probabilité", "taux"], ["R-009 · Échéance", "date"], ["ATL-1.2.3 · Commentaire", "texte-long"], ["R-003 · Actif", "booleen"], ["ATL-3.2.3 · Ligne ajoutée", "ligne-ajoutee"], ["ATL-2.2.3 · Ligne supprimée", "ligne-supprimee"]]) {
    await allerA(recherche);
    await constaterPas(`G : « ${recherche} » atteint, halo et carte`);
    if (nom === "categorie") await commenter("Risque clos : levée validée par le client.");
    await deux(`presentation-pas-${nom}`, 300);
  }
  await toucher("g");
  await exiger("liste ouverte", `!!${essai("liste-pas")}`);
  await deux("presentation-liste", 500);
  await toucher("Escape");
  await exiger("Échap ferme la liste sans quitter", `!${essai("liste-pas")} && !!${essai("presentation")}`);

  // Saisie, écran noir, pointeur, plein écran
  await toucher("c");
  await exiger("saisie ouverte", `!!${essai("saisie-seance")}`);
  await deux("presentation-saisie", 500);
  await toucher("Escape");
  await exiger("Échap ferme la saisie sans quitter", `!${essai("saisie-seance")} && !!${essai("presentation")}`);
  await toucher("b");
  await exiger("B : écran noir", `!!${essai("ecran-noir")}`);
  await sleep(300);
  constater("écran noir : tout l'écran noir", await e.evaluate(`(() => { const r = ${essai("ecran-noir")}.getBoundingClientRect(); return r.width === innerWidth && r.height === innerHeight && getComputedStyle(${essai("ecran-noir")}).backgroundColor === "rgb(0, 0, 0)"; })()`));
  await capture("presentation-noir");
  await toucher("b");
  await exiger("B : retour", `!${essai("ecran-noir")}`);
  await e.mouse("mouseMoved", 700, 400);
  await toucher("l", 0, "appui");
  await sleep(150);
  for (let i = 1; i <= 6; i++) { await e.mouse("mouseMoved", 700 + i * 40, 400 + i * 15); await sleep(40); }
  await sleep(900);
  const pointeur = await e.evaluate(`(() => { const r = ${essai("halo")}.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, l: r.width }; })()`);
  constater("L maintenue : le halo suit la souris", Math.abs(pointeur.x - 940) < 4 && Math.abs(pointeur.y - 490) < 4 && Math.round(pointeur.l) === 168, JSON.stringify(pointeur));
  await deux("presentation-pointeur", 100);
  await toucher("l", 0, "relache");
  await toucher("f");
  await sleep(600);
  const plein = await e.evaluate(`!!document.fullscreenElement || [...document.querySelectorAll(".message")].map((m) => m.textContent).join(" | ")`);
  constater("F : plein écran demandé (API Fullscreen), ou refus dit à l'écran", plein === true || String(plein).includes("Plein écran refusé"), String(plein));
  if (plein === true) { await toucher("f"); await sleep(400); }

  // Mouvement : cinq captures pendant un passage de pas, halo en déplacement
  // Passage d'un tableau à l'autre (← depuis le premier pas de T_Risques vers le dernier de T_CAT) : un relevé dans la page note la position du halo à chaque image, les captures (JPEG, plus rapides) l'illustrent.
  await allerA("R-003 · Statut");
  await sleep(1200);
  await e.evaluate(`window.__releve = []; (() => { const t0 = performance.now(); const noter = () => { const h = document.querySelector('[data-essai="halo"]'); if (!h) return; const r = h.getBoundingClientRect(); window.__releve.push([Math.round(performance.now() - t0), Math.round(r.left), Math.round(r.top), Math.round(r.width)]); if (performance.now() - t0 < 2600) requestAnimationFrame(noter); }; requestAnimationFrame(noter); })()`);
  await armer();
  await toucher("ArrowLeft");
  const t0 = Date.now();
  for (const [i, attente] of [0, 60, 140, 260, 900].entries()) {
    await sleep(Math.max(0, attente - (Date.now() - t0)));
    const { data } = await e.send("Page.captureScreenshot", { format: "jpeg", quality: 70, optimizeForSpeed: true });
    await writeFile(`${captures}\\mouvement-pas-${i + 1}-${Date.now() - t0}ms.jpg`, Buffer.from(data, "base64"));
  }
  const releve = await e.evaluate("window.__releve");
  const positions = new Set(releve.map(([, x, y]) => `${x},${y}`)).size;
  const echantillon = releve.filter((_, i) => i % Math.max(1, Math.floor(releve.length / 8)) === 0).map(([t, x, y, l]) => `${t} ms (${x}, ${y}, ${l})`).join(" ; ");
  constater("passage d'un pas à l'autre : le halo glisse par des positions intermédiaires, sans saut", positions >= 10, `${releve.length} images, ${positions} positions : ${echantillon}`);
  series["← vers l'autre tableau"] = [await e.evaluate("window.__latence")];
  const mediane = (v) => [...v].sort((x, y) => x - y)[Math.floor(v.length / 2)];
  const medianes = Object.entries(series).map(([geste, v]) => [geste, mediane(v), v]);
  constater("pas suivant ou précédent : réponse en moins de 100 ms (frappe → première image du nouveau pas), médiane par geste", medianes.every(([, m]) => m < 100), `${medianes.map(([geste, m, v]) => `${geste} : ${m} ms (${v.join(", ")})`).join(" ; ")} ; premiers passages du scénario : ${latences.join(", ")} ms`);
  await capture("mouvement-pas-fin");

  // Sortie, relance : choix retenu, puis « commentés » : trois pas
  await toucher("Escape");
  await exiger("Échap quitte la présentation", `!${essai("presentation")}`);
  await sleep(500);
  constater("sortie : onglet et vue d'avant la présentation rendus", (await e.evaluate(`document.querySelector('[role="tab"][aria-selected="true"]')?.textContent.replace(/\\d+/g, "")`)) === ongletAvant && (await e.evaluate(`!!document.querySelector('.rv-vue [data-cle][data-colonne]')`)), `avant : ${ongletAvant} ; après : ${await e.evaluate(`document.querySelector('[role="tab"][aria-selected="true"]')?.textContent`)}`);
  // Commentaire d'une ligne commune, posé dans la grille (clic droit, « Commenter la ligne ») : il devient un pas de la présentation
  const celluleLigne = `document.querySelector('.rv-vue [data-cle="atl-2.1"][data-colonne="Lot"]')`;
  const pointLigne = await e.center(celluleLigne);
  await e.mouse("mouseMoved", pointLigne.x, pointLigne.y);
  await e.mouse("mousePressed", pointLigne.x, pointLigne.y, { button: "right", buttons: 2 });
  await e.mouse("mouseReleased", pointLigne.x, pointLigne.y, { button: "right" });
  await exiger("menu de la cellule : « Commenter la ligne »", `!!${parTexte('[role^="menuitem"]', "Commenter la ligne")}`);
  await e.click(parTexte('[role^="menuitem"]', "Commenter la ligne"));
  await exiger("carte de la ligne en saisie", `!!document.querySelector('[data-essai="mini-carte"] textarea')`);
  await e.click(`document.querySelector('[data-essai="mini-carte"] textarea')`);
  await e.send("Input.insertText", { text: "Terrassements : reprise des fouilles actée avec le géotechnicien." });
  await toucher("Enter", CTRL);
  await sleep(800);
  await toucher("Escape");
  await sleep(500);
  await e.click(essai("presenter"));
  await exiger("présentation relancée", `!!${essai("ouverture-presentation")}`);
  constater("choix « tous » retenu d'une présentation à l'autre", (await e.evaluate(`${parTexte('[data-essai="ouverture-presentation"] [role="radio"]', "Tous")}.getAttribute("aria-checked")`)) === "true");
  await e.click(parTexte('[data-essai="ouverture-presentation"] [role="radio"]', "Commentés"));
  await e.evaluate(`document.activeElement.blur(); document.querySelector('[data-essai="presentation"]').focus()`);
  await sleep(400);
  const commentes = [];
  for (let i = 0; i < 5; i++) {
    await toucher("ArrowRight");
    const p = await lirePas();
    commentes.push(p && `${p.rang}:${p.cle}·${p.colonne || "ligne"}`);
    if (p?.cle === "atl-2.1") {
      const [ok, detail] = conforme(p);
      const titre = await e.evaluate(`${essai("carte")}.querySelector(".pr-colonne")?.textContent`);
      constater("commentaire d'une ligne commune : un pas, la ligne éclairée en entier, le commentaire en grand", ok && titre === "Ligne" && p.commentaire?.includes("Terrassements"), `${detail} ; titre « ${titre} » ; ${p.commentaire}`);
      await deux("presentation-pas-ligne-commune", 300);
    }
  }
  constater("« commentés » : les écarts et la ligne commentés, dans l'ordre du tableau, tableau après tableau", commentes[3] === commentes[4] && commentes.slice(0, 4).every(Boolean) && commentes[0].startsWith("1:") && commentes[0].includes(p1.cle) && commentes[2] === "3:atl-2.1·ligne" && commentes[3].startsWith("4:r-003"), commentes.join(" | "));
  // Mouvement réduit : Motion lit la préférence du système au montage, la présentation est donc relancée une fois la préférence posée
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await toucher("Escape");
  await exiger("présentation quittée avant le mouvement réduit", `!${essai("presentation")}`);
  await sleep(600);
  await e.click(essai("presenter"));
  await exiger("présentation relancée en mouvement réduit", `!!${essai("ouverture-presentation")}`);
  await e.evaluate(`document.activeElement.blur(); document.querySelector('[data-essai="presentation"]').focus()`);
  await toucher("End");
  await sleep(1500);
  // Image par image pendant 900 ms : tant que la cellule n'est pas rendue (changement de tableau), le halo attend ; dès qu'elle l'est, il est dessus, sans position intermédiaire.
  await e.evaluate(`window.__reduit = new Promise((fin) => { const t0 = performance.now(); const images = []; const noter = () => { const p = ${LIRE_PAS}; images.push(p && !p.absente ? p.haloEcart : -1); if (performance.now() - t0 < 900) requestAnimationFrame(noter); else fin(images); }; requestAnimationFrame(noter); }); true`);
  await toucher("ArrowLeft");
  await sleep(80);
  await capture("reduit-pas");
  const images = await e.evaluate("window.__reduit");
  const glissement = images.filter((ecart) => ecart > 3).length;
  // L'image où la cellule paraît, le halo est encore à l'ancienne place (il la mesure à l'image suivante) : une image de retard, pas un glissement.
  constater("mouvement réduit : le halo saute sur la cellule dès qu'elle est rendue (aucune position intermédiaire)", glissement <= 1 && images.at(-1) <= 2, `${images.length} images ; écart halo / cellule : ${[...new Set(images)].join(", ")} px (-1 : cellule pas encore rendue) ; ${glissement} image(s) hors de la cellule`);
  await send("Emulation.setEmulatedMedia", { features: [] });
  await toucher("Escape");
  await exiger("présentation quittée", `!${essai("presentation")}`);

  // Mode épuré : la présentation en part, éclaire la bonne cellule, et le rend tel quel
  await sleep(500);
  await toucher("E", CTRL | MAJ);
  await exiger("mode épuré", `document.querySelector(".rv")?.dataset.epure === "true"`);
  await deux("revue-epure", 700);
  await e.mouse("mouseMoved", 800, 2);
  await sleep(500);
  await e.click(essai("presenter"));
  await exiger("présentation lancée depuis le mode épuré", `!!${essai("ouverture-presentation")}`);
  await e.evaluate(`document.querySelector('[data-essai="presentation"]').focus()`);
  await toucher("ArrowRight");
  const pe = await lirePas();
  await deux("presentation-epure", 100);
  await toucher("Escape");
  await exiger("présentation quittée", `!${essai("presentation")}`);
  await sleep(600);
  const epureRendu = await e.evaluate(`document.querySelector(".rv")?.dataset.epure === "true"`);
  const [haloEpure, detailEpure] = conforme(pe);
  constater("mode épuré : halo sur la bonne cellule, mode rendu à la sortie", haloEpure && epureRendu, `${detailEpure} ; épuré après la sortie : ${epureRendu}`);
  await toucher("E", CTRL | MAJ);
  await exiger("mode épuré quitté", `document.querySelector(".rv")?.dataset.epure === "false"`);

  // Habillage clair, vue Synthèse (sans grille) : ouverture, page de synthèse, liste des pas, menu des exports
  // La barre revient du mode épuré en ressort : un clic donné pendant son retour est redonné.
  await sleep(600);
  for (let i = 0; i < 4 && (await e.evaluate(GRILLE)); i++) { await e.click(parTexte('.rv-barre [role="radio"]', "Synthèse")); await e.until(`!${GRILLE}`, 2000); }
  await exiger("vue Synthèse, grille démontée", `!${GRILLE}`);
  await e.evaluate(`document.documentElement.dataset.habillage = "clair"`);
  await sleep(500);
  // Page de synthèse garnie (composition « Synthèse des écarts ») : elle entre dans le déroulé, après l'ouverture
  await e.click(`document.querySelector('[data-composition="ecarts"]')`);
  await exiger("composition posée sur la page de synthèse", `document.querySelectorAll('.rv-vue [data-widget]').length > 0`);
  await sleep(800);
  await e.click(essai("presenter"));
  await exiger("présentation en clair", `!!${essai("ouverture-presentation")}`);
  await sleep(1200);
  await capture("clair-presentation-ouverture");
  const bascule = await e.evaluate(`document.querySelector('[data-essai="ouverture-presentation"] [role="switch"]')?.getAttribute("aria-checked")`);
  await e.evaluate(`document.querySelector('[data-essai="presentation"]').focus()`);
  await toucher("ArrowRight");
  const widgets = await e.until(`document.querySelectorAll('[data-essai="pas-synthese"] [data-widget]').length`, 4000);
  constater("page de synthèse garnie : bascule offerte et cochée, page montrée après l'ouverture avec ses widgets", bascule === "true" && widgets > 0, `bascule : ${bascule} ; ${widgets} widgets dans le pas`);
  await sleep(900);
  await capture("clair-presentation-synthese");
  // Page de synthèse → premier écart : le contenu est masqué pendant que la carte change de taille, puis paraît en fondu
  await toucher("ArrowRight");
  await sleep(90);
  const pendant = await e.evaluate(`({ opacite: Number(getComputedStyle(document.querySelector(".pr-carte-contenu")).opacity), synthese: !!${essai("pas-synthese")}, vueDetachee: getComputedStyle(document.querySelector(".vue-ecran")).viewTransitionName })`);
  await capture("mouvement-synthese-ecart-1");
  await sleep(160);
  await capture("mouvement-synthese-ecart-2");
  await sleep(600);
  await capture("mouvement-synthese-ecart-3");
  const apres = await e.evaluate(`Number(getComputedStyle(document.querySelector(".pr-carte-contenu")).opacity)`);
  constater("page de synthèse → écart : contenu masqué pendant le changement de taille, puis en fondu (aucune superposition)", pendant.opacite < 0.2 && !pendant.synthese && pendant.vueDetachee === "none" && apres === 1, `opacité à 90 ms : ${pendant.opacite}, ancien contenu présent : ${pendant.synthese}, vue de la revue détachée en transition de vue : ${pendant.vueDetachee} ; à 850 ms : ${apres}`);
  // Écran de 2 560 px : la scène suit la largeur (ouverture, page de synthèse, carte)
  await send("Emulation.setDeviceMetricsOverride", { width: 2560, height: 1440, deviceScaleFactor: 1, mobile: false });
  await sleep(500);
  const largeurs = {};
  for (const [touche, nom, selecteur] of [["Home", "ouverture", ".pr-ouverture"], ["ArrowRight", "synthese", ".pr-synthese"], ["ArrowRight", "pas", ".pr-carte"]]) {
    await toucher(touche);
    await sleep(1400);
    largeurs[nom] = await e.evaluate(`Math.round(document.querySelector(${texte(selecteur)}).getBoundingClientRect().width / innerWidth * 100)`);
    await capture(`2560-clair-presentation-${nom}`);
  }
  await e.evaluate(`document.documentElement.dataset.habillage = "sombre"`);
  await sleep(600);
  await capture("2560-sombre-presentation-pas");
  await e.evaluate(`document.documentElement.dataset.habillage = "clair"`);
  constater("présentation à 2 560 px : la scène suit l'écran", largeurs.ouverture >= 60 && largeurs.synthese >= 90 && largeurs.pas >= 70, `part de la largeur : ouverture ${largeurs.ouverture} %, page de synthèse ${largeurs.synthese} %, carte ${largeurs.pas} %`);
  await send("Emulation.clearDeviceMetricsOverride", {});
  await sleep(500);
  await toucher("g");
  await exiger("liste en clair", `!!${essai("liste-pas")}`);
  await sleep(600);
  await capture("clair-presentation-liste");
  const intitulePage = await e.evaluate(`[...document.querySelectorAll('[data-essai="liste-pas"] .pr-liste-texte b')].map((b) => b.textContent).find((t) => t.includes("synthèse"))`);
  constater("liste des pas : la page se nomme « Page de synthèse · <nom> »", intitulePage === "Page de synthèse · Synthèse", intitulePage ?? "absente");
  await toucher("Escape");
  await toucher("b");
  await sleep(400);
  await capture("clair-presentation-noir");
  await toucher("b");
  await toucher("Escape");
  await exiger("présentation quittée", `!${essai("presentation")}`);
  await ouvrirExporter();
  await sleep(500);
  await capture("clair-menu-exports");
  await toucher("Escape");
  await toucher("Escape");
  await e.evaluate(`document.documentElement.dataset.habillage = "sombre"`);
  await sleep(300);
  await e.click(parTexte('.rv-barre [role="radio"]', "Tableau"));
  await exiger("vue Tableau", GRILLE);

  // Exports
  await e.downloads(telechargements);
  await e.send("Browser.grantPermissions", { permissions: ["clipboardReadWrite", "clipboardSanitizedWrite"] });
  await ouvrirExporter();
  await deux("menu-exports", 500);
  // État passager de la page vivante pendant que « ⋯ › Exporter » est ouvert : ce que la page figée ne doit pas emporter.
  const vivant = await e.evaluate(`({ corps: document.body.getAttribute("style"), html: [...document.documentElement.attributes].map((a) => a.name + "=" + a.value).join(" ") })`);
  await toucher("Escape");
  await toucher("Escape");
  await sleep(300);
  const exports = [];
  await menu("Page figée");
  const figee = await fichierRecu((n) => n.endsWith(".html"));
  exports.push(`page figée : ${figee} (${figee && Math.round((await stat(`${telechargements}\\${figee}`)).size / 1024)} Ko) ; ${await message("téléchargé")}`);
  await menu("Classeur des écarts");
  const classeur = await fichierRecu((n) => n.endsWith("écarts.xlsx"));
  let verification = {};
  try { verification = JSON.parse(execFileSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", `${projet}\\essais\\verifier-excel.ps1`, "-Classeur", `${telechargements}\\${classeur}`], { encoding: "utf8" })); } catch (erreur) { verification = { erreur: `${erreur.status} ${erreur.stdout ?? ""} ${erreur.stderr ?? ""}` }; }
  constater("classeur des écarts : sain dans Excel (verifier-excel.ps1)", verification.repare === false && !verification.erreur, `${classeur} ; ${JSON.stringify({ repare: verification.repare, erreur: verification.erreur, tableaux: verification.tableaux?.map((t) => `${t.nom} ${t.plage}`) })}`);
  await menu("Compte rendu (.md)");
  const md = await fichierRecu((n) => n.endsWith(".md"));
  const contenu = md ? await readFile(`${telechargements}\\${md}`, "utf8") : "";
  exports.push(`compte rendu : ${md}, ${contenu.length} caractères, décision de séance ${contenu.includes("Rebasage du budget") ? "présente" : "ABSENTE"}`);
  await menu("Compte rendu des écarts justifiés");
  const mdJustifies = await fichierRecu((n) => n.endsWith("justifiés.md"));
  const justifies = mdJustifies ? await readFile(`${telechargements}/${mdJustifies}`, "utf8") : "";
  constater("compte rendu des écarts justifiés : seuls les justifiés", !!mdJustifies && justifies.includes("Rebasage du budget") && justifies.length < contenu.length && !justifies.includes("À justifier"), `${mdJustifies}, ${justifies.length} caractères contre ${contenu.length}`);
  await menu("Copier le compte rendu");
  exports.push(`compte rendu copié : ${await message("Compte rendu copié")}`);
  // Grille défilée : l'image montre ce que l'écran montre, en-têtes et colonnes figées compris.
  await e.evaluate(`(() => { const d = [...document.querySelector(".rv-vue").querySelectorAll("*")].filter((x) => x.scrollHeight > x.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(x).overflow)).sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0]; d.scrollTop = 260; d.scrollLeft = 240; })()`);
  await sleep(600);
  await capture("image-ecran");
  await menu("Image de la vue (.png)");
  const png = await fichierRecu((n) => n.endsWith(".png"));
  const octets = png ? await readFile(`${telechargements}\\${png}`) : Buffer.alloc(0);
  const dimensions = octets.length > 24 ? { l: octets.readUInt32BE(16), h: octets.readUInt32BE(20) } : null;
  const vue = await e.evaluate(`(() => { const v = document.querySelector(".rv-vue"); const d = [...v.querySelectorAll("*")].filter((x) => (x.scrollHeight > x.clientHeight + 1 || x.scrollWidth > x.clientWidth + 1) && /auto|scroll/.test(getComputedStyle(x).overflow)).sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0] ?? v; return { l: d.clientWidth, h: d.clientHeight, haut: d.scrollTop, gauche: d.scrollLeft }; })()`);
  constater("image : PNG non vide, à l'échelle 2 de la vue", !!dimensions && octets.length > 20000 && dimensions.l === vue.l * 2 && dimensions.h === vue.h * 2, `${png}, ${Math.round(octets.length / 1024)} Ko, ${dimensions?.l} × ${dimensions?.h} px ; vue ${vue.l} × ${vue.h}, défilée de ${vue.haut} px`);
  await menu("Copier l'image");
  exports.push(`image copiée : ${await message("Image")}`);
  await menu("Revue seule");
  const json = await fichierRecu((n) => n.endsWith(".revue.json"));
  exports.push(`revue seule : ${json}`);
  const typo = await e.evaluate(`(() => { const m = [...document.querySelectorAll(".message")].map((x) => x.textContent).filter((t) => /téléchargé|Plein écran|vous attendent/.test(t)); return { guillemets: m.some((t) => /«\\u00a0[^»]+\\u00a0»/.test(t)), espaces: m.every((t) => !/ [:;?!]|« | »/.test(t)), nombre: m.length }; })()`);
  constater("typographie : insécable avant « : » et dans les guillemets des messages de la présentation et des exports", typo.guillemets && typo.espaces && typo.nombre > 0, JSON.stringify(typo));
  constater("chaque export produit son fichier et le dit", !!(figee && classeur && md && png && json), exports.join(" ; "));
  await deux("exports-messages", 300);

  const revueJson = JSON.parse(await readFile(`${telechargements}\\${json}`, "utf8"));
  revueJson.comparaisons.find((c) => c.tableau === "T_CAT").affichage.regles = { "Code WBS": { op: "commence", texte: "ATL-3" } };
  revueJson.comparaisons.find((c) => c.tableau === "T_Risques").affichage.filtres = { Statut: ["Clos"] };
  revueJson.enregistree = new Date().toISOString();
  await writeFile(`${dossier}\\${NOMS["10"].replace(/\.xlsx$/, ".revue.json")}`, JSON.stringify(revueJson));
  // La revue n'est pas enregistrée : la page demande de confirmer le départ (beforeunload), Page.navigate attend la réponse.
  const navigation = e.send("Page.navigate", { url: page });
  await sleep(800);
  await e.send("Page.handleJavaScriptDialog", { accept: true }).catch((erreur) => constater("départ de la page : confirmation attendue", false, erreur.message));
  await navigation;
  await exiger("accueil", `!!document.querySelector(".ac-chemin input")`);
  await e.click(`document.querySelector(".ac-chemin input")`);
  await e.fill(dossier);
  await e.click(essai("ouvrir-chemin"));
  await exiger("dossier ouvert", `!!${option('[data-essai="classeurs"]', NOMS["10"])}`);
  await e.click(option('[data-essai="classeurs"]', NOMS["10"]));
  await exiger("revue du « .revue.json » proposée", `!!${essai("ouvrir-revue")}`, 60000);
  await e.click(essai("ouvrir-revue"));
  await exiger("revue rouverte, grille", GRILLE, 30000);
  await sleep(1200);
  await e.click(essai("presenter"));
  await exiger("présentation lancée sur la revue filtrée", `!!${essai("ouverture-presentation")}`);
  const resume = await e.evaluate(`${essai("filtres-grille-presentation")}.textContent`);
  // Page de synthèse garnie plus haut : retirée du déroulé, le parcours ne lit que des pas d'écart.
  const interrupteur = `${essai("ouverture-presentation")}.querySelector('[role="switch"]')`;
  if (await e.evaluate(`${interrupteur}?.getAttribute("aria-checked") === "true"`)) await e.click(interrupteur);
  await exiger("pages de synthèse hors du déroulé", `${interrupteur}?.getAttribute("aria-checked") !== "true"`);
  constater("ouverture : filtres de la grille résumés par tableau", resume.includes("T_CAT · Code WBS : Commence par « ATL-3 »") && resume.includes("T_Risques · Statut : 1 valeur"), resume);
  const ouverture = () => e.evaluate(`(() => { const o = ${essai("ouverture-presentation")}; const depart = ${essai("depart-presentation")}.textContent; return { puces: [...o.querySelectorAll(".pr-puce")].map((b) => (b.getAttribute("aria-pressed") === "true" ? "[x] " : "") + b.textContent), radios: [...o.querySelectorAll('[role="radio"][aria-checked="true"]')].map((r) => r.textContent), depart, n: Number(depart.match(/^\\d+/)?.[0] ?? 0) }; })()`);
  const focusRacine = () => e.evaluate(`document.activeElement.blur(); document.querySelector('[data-essai="presentation"]').focus(); true`);
  const choisirDans = async (selecteur, contenu) => { await e.click(parTexte(`[data-essai="ouverture-presentation"] ${selecteur}`, contenu)); await sleep(500); await focusRacine(); };
  // Pas du déroulé, de l'ouverture à la fin, lus par leur identifiant (comparaison|clé|colonne) ; retour à l'ouverture.
  const parcourir = async () => {
    const ids = [];
    await toucher("Home");
    await exiger("ouverture", `!!${essai("ouverture-presentation")}`);
    for (;;) {
      const avant = await e.evaluate(`${essai("presentation")}.dataset.rang`);
      await toucher("ArrowRight");
      const id = await e.until(`${essai("presentation")}.dataset.rang !== ${texte(avant)} && ${essai("presentation")}.dataset.pas`, 1500);
      if (!id) break;
      ids.push(id);
    }
    await toucher("Home");
    await exiger("retour à l'ouverture", `!!${essai("ouverture-presentation")}`);
    // L'ouverture naît de la carte (élément partagé) : un clic ou un survol donné pendant ce passage manque sa cible.
    await sleep(1200);
    return ids.map((id) => id.split("|").slice(1).join(" · ").replace(/ · $/, " · ligne"));
  };
  await choisirDans('[role="radio"]', "Tous");
  const filtre = await parcourir();
  const horsFiltre = filtre.filter((p) => !p.startsWith("atl-3") && !["r-003", "r-005", "r-008", "r-010", "r-032"].includes(p.split(" · ")[0]));
  const depart = await ouverture();
  constater("filtres de la grille repris : seules les lignes ATL-3… de T_CAT et Clos de T_Risques sont présentées, compte affiché juste", !horsFiltre.length && filtre.some((p) => p.startsWith("atl-3")) && ["r-003", "r-005", "r-008", "r-010", "r-032"].every((c) => filtre.some((p) => p.startsWith(`${c} ·`))) && depart.n === filtre.length, `${filtre.length} pas, ${depart.depart} ; hors filtre : ${horsFiltre.join(", ") || "aucun"} ; T_Risques : ${filtre.filter((p) => p.startsWith("r-")).join(", ")}`);
  await deux("presentation-l15-ouverture-filtree", 600);
  // Lignes : « Ajoutées » seule ; infobulle de « Modifiées »
  await choisirDans(".pr-puce", "Ajoutées");
  const ajoutees = await parcourir();
  const apresAjoutees = await ouverture();
  constater("lignes « Ajoutées » : les lignes ajoutées des lignes filtrées, compte affiché juste", JSON.stringify(ajoutees) === JSON.stringify(["atl-3.2.3 · ligne", "r-032 · ligne"]) && apresAjoutees.n === 2, `${ajoutees.join(", ")} ; ${apresAjoutees.depart} ; ${apresAjoutees.puces.join(" | ")}`);
  const pointModifiees = await e.center(parTexte('[data-essai="ouverture-presentation"] .pr-puce', "Modifiées"));
  await e.mouse("mouseMoved", pointModifiees.x, pointModifiees.y - 80);
  await sleep(100);
  await e.mouse("mouseMoved", pointModifiees.x, pointModifiees.y);
  // L'infobulle de « Ajoutées », sous le pointeur après son clic, peut finir de sortir : on cherche la bonne parmi celles affichées.
  const bulle = await e.until(`[...document.querySelectorAll(".infobulle")].map((b) => b.textContent).find((t) => t === "Écarts de cellule et lignes commentées")`, 3000);
  constater("infobulle de « Modifiées » : « Écarts de cellule et lignes commentées »", !!bulle, bulle ?? `absente ; affichées : ${await e.evaluate(`[...document.querySelectorAll(".infobulle")].map((b) => b.textContent).join(" | ")`)}`);
  await choisirDans(".pr-puce", "Ajoutées");
  // Lignes « Modifiées », lecture « Défavorables », ordre « Par colonne » : compte, deux pas successifs dans la même colonne
  await choisirDans(".pr-puce", "Modifiées");
  await choisirDans(".pr-puce", "Défavorables");
  const defavorables = await parcourir();
  const apresLecture = await ouverture();
  constater("lignes « Modifiées » et lecture « Défavorables » : aucun pas de ligne ajoutée ou supprimée, compte affiché juste", defavorables.length > 0 && apresLecture.n === defavorables.length && defavorables.every((p) => !["atl-3.2.3 · ligne", "r-032 · ligne"].includes(p)), `${defavorables.length} pas ; ${apresLecture.depart} ; ${apresLecture.puces.join(" | ")}`);
  await choisirDans('[role="radio"]', "Par colonne");
  await deux("presentation-l15-ouverture-choix", 600);
  const parColonne = await parcourir();
  await toucher("ArrowRight");
  const c1 = await constaterPas("par colonne, pas 1 : halo et carte", 1);
  await deux("presentation-l15-colonne-pas-1", 300);
  await toucher("ArrowRight");
  const c2 = await constaterPas("par colonne, pas 2 : halo et carte", 2);
  await deux("presentation-l15-colonne-pas-2", 300);
  const rangs = (cle) => parColonne.filter((p) => p.endsWith(` · ${c1?.colonne}`)).map((p) => p.split(" · ")[0]).indexOf(cle);
  constater("ordre par colonne : deux pas successifs dans la même colonne, de haut en bas ; mêmes pas qu'en ordre par ligne", !!c1?.colonne && c1.colonne === c2?.colonne && c1.cle !== c2.cle && rangs(c1.cle) < rangs(c2.cle) && parColonne.length === defavorables.length && JSON.stringify([...parColonne].sort()) === JSON.stringify([...defavorables].sort()) && JSON.stringify(parColonne) !== JSON.stringify(defavorables), `pas 1 : ${c1?.cle} · ${c1?.colonne} ; pas 2 : ${c2?.cle} · ${c2?.colonne} ; déroulé : ${parColonne.slice(0, 6).join(", ")}…`);
  // Barre : le menu « Écarts présentés » porte Lignes, Lecture et Ordre de lecture
  await e.mouse("mouseMoved", 800, 900);
  await e.click(parTexte('[data-essai="commandes-presentation"] button', "Tous"));
  await exiger("menu de la barre ouvert", `!!document.querySelector('[role="menu"]')`);
  await sleep(400);
  const menuBarre = await e.evaluate(`[...document.querySelectorAll('[role="menu"] [role^="menuitem"], [role="menu"] .menu-titre')].map((m) => (m.getAttribute("aria-checked") === "true" ? "[x] " : "") + m.textContent.trim())`);
  await deux("presentation-l15-menu-barre", 200);
  constater("barre : menu « Écarts présentés » avec Lignes, Lecture (à cocher) et Ordre de lecture (l'un ou l'autre)", ["[x] Modifiées", "[x] Défavorables", "[x] Par colonne"].every((m) => menuBarre.some((x) => x.startsWith(m))) && menuBarre.some((x) => x === "Par ligne") && menuBarre.some((x) => x.startsWith("Ajoutées")), menuBarre.join(" | "));
  await e.click(parTexte('[role="menu"] [role^="menuitem"]', "Par ligne"));
  await sleep(500);
  const idApres = await e.evaluate(`${essai("presentation")}.dataset.pas`);
  constater("ordre changé en pleine séance depuis la barre : le pas courant reste affiché", idApres.split("|").slice(1).join(" · ") === `${c2?.cle} · ${c2?.colonne}`, idApres);
  await e.mouse("mouseMoved", 820, 900);
  await e.click(parTexte('[data-essai="commandes-presentation"] button', "Tous"));
  await exiger("menu de la barre rouvert", `!!document.querySelector('[role="menu"]')`);
  await e.click(parTexte('[role="menu"] [role^="menuitem"]', "Par colonne"));
  await exiger("menu refermé par le choix", `!document.querySelector('[role="menu"]')`);
  // Sortie et retour : choix retrouvés, gardés en préférences
  await focusRacine();
  await toucher("Escape");
  await exiger("présentation quittée", `!${essai("presentation")}`);
  await sleep(600);
  await e.click(essai("presenter"));
  await exiger("présentation relancée", `!!${essai("ouverture-presentation")}`);
  const retrouve = await ouverture();
  const preferences = await e.evaluate(`["lignes", "lectures", "ordre"].map((c) => localStorage.getItem("comparateur-excel.presentation." + c)).join(" ; ")`);
  constater("choix retrouvés après sortie et retour : Modifiées, Défavorables, Par colonne", retrouve.puces.filter((p) => p.startsWith("[x]")).map((p) => p.replace(/\d+$/, "")).join(",") === "[x] Modifiées,[x] Défavorables" && retrouve.radios.some((r) => r.startsWith("Par colonne")) && preferences === '"modifiees" ; "defavorable" ; "colonne"', `${retrouve.puces.join(" | ")} ; ${retrouve.radios.join(" | ")} ; préférences : ${preferences}`);
  await deux("presentation-l15-retour", 600);
  await focusRacine();
  await toucher("Escape");
  await exiger("présentation quittée", `!${essai("presentation")}`);

  // Page figée dans un Edge neuf, sans option d'accès aux fichiers
  const erreursAvant = e.errors.filter((m) => !bruit(m));
  await e.close();
  e = await launch({ port: PORT, profile: `${atelier}\\profil-figee`, width: 1600, height: 1000 });
  await e.goto(url(`${telechargements}\\${figee}`));
  await sansVisite();
  await exiger("page figée : écran de revue", `!!document.querySelector(".rv-barre") && document.querySelectorAll('.rv-vue [data-cle][data-colonne]').length > 20`, 20000);
  const lecture = await e.evaluate(`({ etat: ${essai("etat-enregistrement")}?.dataset.etat, enregistrer: !!${essai("enregistrer")}, onglets: document.querySelectorAll('[role="tab"]').length })`);
  constater("page figée : revue affichée en lecture seule, sans « Enregistrer »", lecture.etat === "figee" && !lecture.enregistrer && lecture.onglets === 2, JSON.stringify(lecture));
  // Le fichier exporté pendant que le menu « ⋯ » était ouvert : balise <html> et début du corps tels que chargés, rien d'autre que la racine vide et l'instantané.
  const texteFigee = await readFile(`${telechargements}/${figee}`, "utf8");
  const debutHtml = texteFigee.slice(texteFigee.indexOf("<html"), texteFigee.indexOf(">", texteFigee.indexOf("<html")) + 1);
  const debutCorps = texteFigee.slice(texteFigee.lastIndexOf("</head><body"), texteFigee.lastIndexOf("</head><body") + 90);
  const passager = await e.evaluate(`({ styleDuCorps: document.body.getAttribute("style"), inertes: document.querySelectorAll("[inert]").length })`);
  await e.click(parTexte('[role="tab"]', "T_Risques"));
  const clic = await e.until(`${parTexte('[role="tab"]', "T_Risques")}?.getAttribute("aria-selected") === "true"`, 4000);
  constater("page figée exportée depuis « ⋯ » : rien de l'état passager, un clic y agit", debutHtml === '<html lang="fr">' && debutCorps.startsWith('</head><body><div id="root"></div><script id="instantane" type="application/json">') && passager.styleDuCorps === null && passager.inertes === 0 && !!clic, `page vivante menu ouvert : ${JSON.stringify(vivant)} ; fichier : ${debutHtml} … ${debutCorps.slice(0, 82)}… ; page rouverte : ${JSON.stringify(passager)} ; clic sur l'onglet T_Risques : ${clic ? "sélectionné" : "sans effet"}`);
  await e.click(parTexte('[role="tab"]', "T_CAT"));
  await sleep(500);
  await deux("figee-revue");
  await e.click(essai("presenter"));
  await exiger("page figée : présentation lancée", `!!${essai("ouverture-presentation")}`);
  await e.evaluate(`document.querySelector('[data-essai="presentation"]').focus()`);
  await toucher("ArrowRight");
  if (await e.until(`!!${essai("pas-synthese")}`, 1000)) { await capture("figee-synthese"); await toucher("ArrowRight"); }
  const pf = await lirePas();
  await toucher("c");
  await sleep(400);
  constater("page figée : pas présenté avec sa décision, saisie absente", !!pf?.commentaire && !(await e.evaluate(`!!${essai("saisie-seance")}`)) && !(await e.evaluate(`!!document.querySelector('[aria-label="Saisir la décision"]')`)), `${pf?.cle} · ${pf?.colonne} : ${pf?.commentaire}`);
  await deux("figee-presentation", 300);
  constater("page figée : aucune erreur dans la page", e.errors.length === 0, e.errors.join(" | "));
  await e.close();

  // Page figée du volume (T_Volume, 5 000 lignes × 25 colonnes) : moins de 15 Mo
  e = await launch({ port: PORT, profile: `${atelier}\\profil-volume`, width: 1600, height: 1000, args: ["--allow-file-access-from-files"] });
  await e.goto(page);
  await sansVisite();
  await exiger("accueil", `!!document.querySelector(".ac-chemin input")`);
  await e.click(`document.querySelector(".ac-chemin input")`);
  await e.fill(volume);
  await e.click(essai("ouvrir-chemin"));
  await exiger("dossier du volume ouvert", `document.querySelectorAll('[data-essai="classeurs"] .ec-option').length === 2`);
  await monter("Volume B.xlsx", "T_Volume", "Volume A.xlsx", null, 120000);
  await exiger("revue du volume ouverte", `document.querySelectorAll('.rv-vue [data-cle][data-colonne]').length > 20`, 120000);
  await e.downloads(telechargements);
  await menu("Page figée");
  const figeeVolume = await fichierRecu((n) => n.startsWith("Volume") && n.endsWith(".html"), 120000);
  const poids = figeeVolume ? (await stat(`${telechargements}\\${figeeVolume}`)).size : null;
  constater("page figée du volume : moins de 15 Mo", poids !== null && poids < 15 * 1024 * 1024, `${figeeVolume} : ${poids && (poids / 1024 / 1024).toFixed(1)} Mo`);
  constater("aucune erreur dans les pages de l'application", [...erreursAvant, ...e.errors.filter((m) => !bruit(m))].length === 0, [...erreursAvant, ...e.errors.filter((m) => !bruit(m))].join(" | "));
} catch (erreur) {
  constater("scénario interrompu", false, erreur.message);
}

async function send(method, params) { return e.send(method, params); }
await e.close();
const echecs = constats.filter((c) => c.startsWith("ÉCHEC")).length;
console.log(`${constats.length - echecs} constats OK sur ${constats.length} ; captures : ${captures}`);
process.exitCode = echecs ? 1 : 0;
