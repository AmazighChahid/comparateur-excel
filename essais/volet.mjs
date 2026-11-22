import { copyFile, mkdir, readdir, readFile, rm, utimes, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { launch, sleep } from "./cdp.mjs";

const projet = fileURLToPath(new URL("..", import.meta.url)).replace(/\\$/, "");
const atelier = `${process.env.LOCALAPPDATA}\\Temp\\cmpxl-l8`;
const adresse = (fichier) => `file:///${`${atelier}\\dist\\${fichier}`.replace(/\\/g, "/").replace(/ /g, "%20")}`;
const dossier = `${atelier}\\essai\\Suivi ATLAS`;
const captures = `${atelier}\\captures`;
const NOMS = { "08": "Suivi coûts projet ATLAS - 2026-08.xlsx", "09": "Suivi coûts projet ATLAS - 2026-09.xlsx", "10": "Suivi coûts projet ATLAS - 2026-10.xlsx" };
const DATES = { "08": "2026-09-04T17:30:00", "09": "2026-10-05T17:30:00", "10": "2026-11-04T17:30:00" };
// Copie du classeur 10 : une version identique au principal, pour l'état « aucun écart ».
const JUMEAU = "Suivi coûts projet ATLAS - 2026-10 jumeau.xlsx";
const attendu = JSON.parse(await readFile(`${projet}\\essais\\jeu-essai\\attendu.json`, "utf8"));
const CODES = { Enter: [13, "Enter", "\r"], " ": [32, "Space", " "], Tab: [9, "Tab"], Escape: [27, "Escape"], ArrowDown: [40, "ArrowDown"], ArrowUp: [38, "ArrowUp"], ArrowLeft: [37, "ArrowLeft"], ArrowRight: [39, "ArrowRight"], j: [74, "KeyJ", "j"], k: [75, "KeyK", "k"], v: [86, "KeyV", "v"], c: [67, "KeyC", "c"], s: [83, "KeyS", "s"], a: [65, "KeyA", "a"], z: [90, "KeyZ"], y: [89, "KeyY"] };
const CTRL = 2, MAJ = 8;
const constats = [];

await rm(`${atelier}\\essai`, { recursive: true, force: true });
await mkdir(dossier, { recursive: true });
for (const [mois, nom] of Object.entries(NOMS)) {
  await copyFile(`${projet}\\essais\\jeu-essai\\${nom}`, `${dossier}\\${nom}`);
  await utimes(`${dossier}\\${nom}`, new Date(DATES[mois]), new Date(DATES[mois]));
}
await copyFile(`${projet}\\essais\\jeu-essai\\${NOMS["10"]}`, `${dossier}\\${JUMEAU}`);
await utimes(`${dossier}\\${JUMEAU}`, new Date("2026-08-01T12:00:00"), new Date("2026-08-01T12:00:00"));
for (const d of [captures, `${atelier}\\profil`, `${atelier}\\profil-figee`]) await rm(d, { recursive: true, force: true });
await mkdir(captures, { recursive: true });

// Pilote d'Edge : relancé pour la page figée (l'avertissement de fermeture d'un brouillon bloque la navigation).
const lancer = (profil) => launch({ port: 9348, profile: `${atelier}\\${profil}`, width: 1600, height: 1000, args: ["--allow-file-access-from-files"] });
let e = await lancer("profil");
const erreursPage = [];
const send = (...a) => e.send(...a), evaluate = (...a) => e.evaluate(...a), until = (...a) => e.until(...a), mouse = (...a) => e.mouse(...a), click = (...a) => e.click(...a), center = (...a) => e.center(...a), screenshot = (...a) => e.screenshot(...a);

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
/** Même écran en sombre puis en clair. */
const deux = async (nom) => {
  await sleep(700);
  await capture(`sombre-${nom}`);
  await evaluate(`document.documentElement.dataset.habillage = "clair"`);
  await sleep(450);
  await capture(`clair-${nom}`);
  await evaluate(`document.documentElement.dataset.habillage = "sombre"`);
  await sleep(150);
};
const texte = (s) => JSON.stringify(s);
const essai = (nom) => `document.querySelector('[data-essai="${nom}"]')`;
const parTexte = (selecteur, contenu) => `[...document.querySelectorAll('${selecteur}')].find((x) => x.textContent.includes(${texte(contenu)}))`;
const option = (conteneur, cle) => `[...document.querySelectorAll('${conteneur} .ec-option')].find((o) => o.dataset.cle === ${texte(cle)})`;
const toucher = async (nom, modifiers = 0) => {
  const [code, codeNom, caractere] = CODES[nom];
  const avecTexte = caractere && !(modifiers & CTRL);
  await send("Input.dispatchKeyEvent", { type: avecTexte ? "keyDown" : "rawKeyDown", key: nom, code: codeNom, windowsVirtualKeyCode: code, modifiers, ...(avecTexte ? { text: caractere } : {}) });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: nom, code: codeNom, windowsVirtualKeyCode: code, modifiers });
  await sleep(120);
};
const saisir = async (selecteur, valeur) => { await click(`document.querySelector(${texte(selecteur)})`); await e.fill(valeur); };
const choisirDansListe = async (declencheur, libelle) => {
  for (let i = 0; i < 3 && !(await until(`!!(${parTexte(".liste-options .option", libelle)})`, i ? 1500 : 1)); i++) await click(declencheur);
  await exiger(`liste ouverte pour « ${libelle} »`, `!!(${parTexte(".liste-options .option", libelle)})`);
  await click(parTexte(".liste-options .option", libelle));
  await until(`!document.querySelector(".liste-options")`, 2000);
};
/** Élément de menu (portail), par le début de son libellé. */
const menu = async (declencheur, ...chemin) => {
  await click(declencheur);
  for (const [i, libelle] of chemin.entries()) {
    const element = `[...document.querySelectorAll(".menu .menu-element")].reverse().find((x) => x.querySelector(".menu-libelle")?.textContent.startsWith(${texte(libelle)}))`;
    await exiger(`menu : « ${libelle} »`, `!!(${element})`, 3000);
    if (i < chemin.length - 1) { const p = await center(element); await mouse("mouseMoved", p.x, p.y); await sleep(250); continue; }
    const libelleComplet = await evaluate(`${element}.querySelector(".menu-libelle").textContent`);
    await click(element);
    await until(`!document.querySelector(".menu")`, 2000);
    await sleep(350);
    return libelleComplet;
  }
};
const transition = () => sleep(450);
const suivant = async (id) => { await click(essai("etape-suivante")); await exiger(`étape « ${id} »`, `!!${essai(`etape-${id}`)}`); await transition(); };
/** Trois captures pendant une transition (début, milieu, fin), comptées depuis le signal. */
const trois = async (nom, declencher, signal, milieu = 150) => {
  await declencher();
  const limite = Date.now() + 4000;
  while (!(await evaluate(signal))) { if (Date.now() > limite) throw new Error(`${nom} : le signal n'est jamais venu (${signal})`); await sleep(1); }
  const t0 = Date.now(), temps = [];
  for (const [suffixe, attente] of [["1-debut", 0], ["2-milieu", milieu], ["3-fin", 900]]) {
    await sleep(Math.max(0, attente - (Date.now() - t0)));
    temps.push(Date.now() - t0);
    const { data } = await send("Page.captureScreenshot", { format: "png", optimizeForSpeed: true });
    await writeFile(`${captures}\\${nom}-${suffixe}.png`, Buffer.from(data, "base64"));
  }
  console.log(`     ${nom} : captures à ${temps.join(", ")} ms du signal`);
};

// Lectures du volet
const VOLET = `document.querySelector('[data-essai="volet"]')`;
const affiches = () => evaluate(`Number(document.querySelector('[data-essai="affiches"] b')?.textContent ?? -1)`);
const CARTE = `document.querySelector('[data-essai="carte-filtrer"]')`;
/** Ouvre la carte « Filtrer » si elle ne l'est pas ; rend vrai si elle l'était déjà. */
const ouvrirCarte = async () => {
  if (await evaluate(`!!${CARTE}`)) return true;
  await click(essai("menu-filtres"));
  await exiger("carte « Filtrer » ouverte", `!!${CARTE}`);
  await sleep(250);
  return false;
};
const fermerCarte = async () => {
  if (!(await evaluate(`!!${CARTE}`))) return;
  await click(essai("menu-filtres"));
  await until(`!${CARTE}`, 2000);
  await sleep(200);
};
/** Compte d'une puce de la carte (statut ou lecture), carte ouverte le temps de lire. */
const lirePuce = async (nom) => {
  const deja = await ouvrirCarte();
  const n = await evaluate(`Number(document.querySelector('[data-essai="${nom}"] em')?.textContent ?? -1)`);
  if (!deja) await fermerCarte();
  return n;
};
const puce = (statut) => lirePuce(`puce-${statut}`);
/** Choix d'un choix segmenté de la carte (regroupement, tri), par son libellé exact. */
const choixCarte = async (libelle) => {
  const deja = await ouvrirCarte();
  await click(`[...${CARTE}.querySelectorAll('[role="radio"]')].find((b) => b.textContent.trim() === ${texte(libelle)})`);
  await sleep(400);
  if (!deja) await fermerCarte();
};
const jaugeLue = () => evaluate(`(() => { const j = document.querySelector('[data-essai="jauge"]'); return { justifies: Number(j.dataset.justifies), total: Number(j.dataset.total) }; })()`);
const items = `[...document.querySelectorAll('[data-essai="ecart-volet"]')].sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)`;
const item = (rang) => `${items}[${rang}]`;
const itemDe = (cle, colonne) => `document.querySelector('[data-essai="ecart-volet"][data-cle=' + ${texte(JSON.stringify(cle))} + '][data-colonne=' + ${texte(JSON.stringify(colonne ?? ""))} + ']')`;
const ancre = (rang) => evaluate(`(() => { const x = ${item(rang)}; return { cle: x.dataset.cle, colonne: x.dataset.colonne, statut: x.dataset.statut }; })()`);
const celluleVisee = () => evaluate(`window.derniereVisee ?? null`);
const actif = () => evaluate(`(() => { const a = document.activeElement; const el = a?.closest('[data-essai="ecart-volet"]'); return { balise: a?.tagName ?? "", cle: el?.dataset.cle ?? null, colonne: el?.dataset.colonne ?? null }; })()`);
const effacerVisee = () => evaluate(`(window.derniereVisee = null, document.querySelectorAll(".gp-visee").forEach((c) => c.classList.remove("gp-visee")))`);
const flou = () => evaluate("document.activeElement?.blur()");
// Actions de la session, retrouvées dans l'arbre React : elles jouent la grille (visée) et la page figée (instantané), que ce lot ne pilote pas.
const ACTIONS = `(() => { const r = document.getElementById("root"); const k = Object.keys(r).find((x) => x.startsWith("__reactContainer$")); const pile = [r[k]]; while (pile.length) { const f = pile.pop(); if (!f) continue; const v = f.memoizedProps?.value; if (v && typeof v.viser === "function" && typeof v.instantane === "function") return v; pile.push(f.child, f.sibling); } throw new Error("actions introuvables"); })()`;

try {
  await e.goto(adresse("index.html"));
  await evaluate(`localStorage.setItem("comparateur-excel.aide.visite", "true"), true`);
  await exiger("accueil", `!!document.querySelector(".ac-chemin input")`);
  await saisir(".ac-chemin input", dossier);
  await click(essai("ouvrir-chemin"));
  await exiger("dossier ouvert", `document.querySelectorAll('[data-essai="classeurs"] .ec-option').length === 4`);
  await click(option('[data-essai="classeurs"]', NOMS["10"]));
  await exiger("classeur 10 lu", `!!${essai("nouvelle-revue")}`);
  await click(essai("nouvelle-revue"));
  await exiger("montage", `!!${essai("etape-tableau")}`);
  await transition();
  await click(option('[data-essai="tableaux-principal"]', "T_CAT"));
  await suivant("version");
  await click(option('[data-essai="classeurs-compares"]', NOMS["09"]));
  await exiger("T_CAT repris dans 09", `${essai("tableau-repris")}?.textContent.includes("T_CAT")`);
  await suivant("colonnes");
  await choisirDansListe(`document.querySelector('[data-essai="correspondance"] [data-colonne="Pilote du lot"] .liste-declencheur')`, "Responsable");
  await suivant("pivot");
  await exiger("pivot proposé", `!!document.querySelector('[data-essai="candidats-pivot"] .ec-option.choisie')`);
  await click(essai("etape-suivante"));
  await exiger("revue ouverte : grille et rail du volet", `!!document.querySelector('[data-essai="grille"]') && !!document.querySelector('[data-essai="rail-volet"]')`, 15000);
  await transition();
  await menu(essai("versions"), "Ajouter une version comparée");
  await exiger("montage d'une version", `!!${essai("etape-version")}`);
  await transition();
  await click(option('[data-essai="classeurs-compares"]', NOMS["08"]));
  await exiger("T_CAT repris dans 08", `${essai("tableau-repris")}?.textContent.includes("T_CAT")`);
  await suivant("colonnes");
  await choisirDansListe(`document.querySelector('[data-essai="correspondance"] [data-colonne="Pilote du lot"] .liste-declencheur')`, "Responsable");
  await click(essai("etape-suivante"));
  await exiger("version 08 ajoutée", `${essai("versions")}?.dataset.versions.includes("Août 2026")`);
  await transition();
  await click(essai("deplier-volet"));
  await exiger("volet ouvert pour la version", `!!${essai("volet-version")}`);
  await menu(essai("volet-version"), "Septembre 2026");
  await exiger("volet face à septembre", `${essai("volet-version")}?.textContent.includes("Septembre 2026")`);
  await click(essai("replier-volet"));
  await exiger("volet refermé", `${VOLET}.dataset.replie === "true"`);
  await sleep(600);
  await evaluate(`window.actionsSession = ${ACTIONS}, true`);
  await evaluate(`new MutationObserver(() => { const c = document.querySelector('[data-essai="grille"] .gp-visee') ?? document.querySelector(".te-pulsation")?.closest("[data-cle]"); if (c) window.derniereVisee = { cle: c.dataset.cle, colonne: c.dataset.colonne ?? "" }; }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["class"] }), true`);
  await mouse("mouseMoved", 900, 22);
  await sleep(600);
  // Au repos : rail de 40 px seul ; ouverture par-dessus le tableau (trois captures), puis ancrage à côté
  await deux("volet-repos");
  const rail = await evaluate(`(() => { const t = document.createElement("span"); t.style.color = "var(--avertissement-encre)"; document.body.append(t); const orange = getComputedStyle(t).color; t.remove(); const n = ${essai("rail-a-justifier")}, l = document.querySelector(".vl-rail-libelle"); return { nombre: n.textContent, libelle: l?.textContent ?? "", lisible: !!l && l.getBoundingClientRect().height > 30 && getComputedStyle(l).opacity === "1", orange: getComputedStyle(n).color === orange, anneau: !!document.querySelector(".vl-rail .anneau") }; })()`);
  constater("rail : il nomme ce qu'il compte (nombre et « à justifier » lisibles sans infobulle), ton neutre, sans second anneau", rail.libelle === "à justifier" && rail.lisible && !rail.orange && !rail.anneau && Number(rail.nombre) > 0, JSON.stringify(rail));
  const grilleRepos = await evaluate(`Math.round(document.querySelector('[data-essai="grille"]').getBoundingClientRect().left)`);
  constater("au repos : volet fermé en rail de 40 px, nombre à justifier, rien d'autre", (await evaluate(`${VOLET}.dataset.replie === "true" && Math.round(${VOLET}.getBoundingClientRect().width) === 40 && !!${essai("rail-a-justifier")} && getComputedStyle(document.querySelector(".vl-rapides")).opacity === "0"`)), `grille à ${grilleRepos} px`);
  await trois("transition-ouverture-flottant", () => click(essai("deplier-volet")), `${VOLET}.dataset.replie === "false"`, 140);
  await sleep(400);
  const grilleFlottant = await evaluate(`Math.round(document.querySelector('[data-essai="grille"]').getBoundingClientRect().left)`);
  constater("ouvert par-dessus le tableau : la grille ne bouge pas, le volet porte une ombre", grilleFlottant === grilleRepos && (await evaluate(`document.querySelector(".vl-panneau").classList.contains("flottant") && getComputedStyle(document.querySelector(".vl-panneau")).boxShadow !== "none"`)), `grille ${grilleRepos} → ${grilleFlottant} px`);
  await deux("volet-flottant");
  await trois("transition-ancrage", () => click(essai("ancrer-volet")), `${VOLET}.dataset.ancre === "true"`, 140);
  await sleep(500);
  const grilleAncre = await evaluate(`Math.round(document.querySelector('[data-essai="grille"]').getBoundingClientRect().left)`);
  constater("punaise : le volet s'ancre à côté du tableau, qui lui fait la place ; préférence volet.ancre retenue", grilleAncre >= grilleRepos + 300 && (await evaluate(`localStorage.getItem("comparateur-excel.volet.ancre")`)) === "true", `grille ${grilleRepos} → ${grilleAncre} px`);
  await deux("volet-ancre");
  const deplis = [];
  for (let i = 0; i < 3; i++) {
    await click(essai("replier-volet"));
    await exiger("volet refermé avant la réouverture", `!!${essai("rail-volet")}`);
    await sleep(400);
    await click(essai("deplier-volet"));
    await exiger("volet rouvert, écarts listés", `!!document.querySelector('[data-essai="ecart-volet"]')`);
    await click(`${item(0)}.querySelector(".vl-tete")`);
    deplis.push(!!(await until(`!!${item(0)}.querySelector('[data-essai="detail-ecart"]')`, 2000)));
    await toucher("Escape");
    await until(`!${essai("detail-ecart")}`, 2000);
  }
  constater("ancré tout juste ouvert : un clic sur le premier écart le déplie à chaque fois (trois essais)", deplis.every(Boolean), deplis.join(", "));
  await sleep(400);
  const t0 = attendu.comparaisons[0].tableaux[0];

  const bilanMots = await evaluate(`({ justifies: document.querySelector(".vl-justifies").textContent, bilan: ${essai("bilan-volet")}.textContent })`);
  constater("en-tête : « 0/254 justifiés » sans espace, bilan en mots", /^\d+\/\d+ justifiés$/.test(bilanMots.justifies) && /\d+ ajoutées/.test(bilanMots.bilan) && /\d+ supprimées/.test(bilanMots.bilan) && /\d+ cellules/.test(bilanMots.bilan), JSON.stringify(bilanMots));
  // Contenu : bilan, jauge, puces ; regroupement par colonne, toutes les têtes repliées, comptes lus sur les têtes
  const bilanLu = await evaluate(`(() => { const b = ${essai("bilan-volet")}; return { ajoutees: Number(b.dataset.ajoutees), supprimees: Number(b.dataset.supprimees), cellules: Number(b.dataset.cellules) }; })()`);
  constater("contenu : bilan de l'en-tête conforme à attendu.json (T_CAT 10 / 09)", bilanLu.ajoutees === t0.lignes.ajoutees.length && bilanLu.supprimees === t0.lignes.supprimees.length && bilanLu.cellules === t0.nombreCellules, JSON.stringify(bilanLu));
  const masques = await evaluate(`Number(${essai("affiches")}.dataset.masques)`);
  const jauge0 = await jaugeLue();
  const aJustifier0 = await puce("aJustifier");
  constater("contenu : jauge sur les écarts significatifs et les lignes ajoutées ou supprimées, écarts sous la précision masqués", jauge0.justifies === 0 && jauge0.total === t0.nombreCellules - masques + t0.lignes.ajoutees.length + t0.lignes.supprimees.length && aJustifier0 === jauge0.total, `${jauge0.justifies} / ${jauge0.total} ; à justifier ${aJustifier0} ; sous la précision ${masques}`);
  await choixCarte("Colonne");
  for (let i = 0; i < 40; i++) {
    const ouverte = `document.querySelector('[data-essai="tete-groupe"][aria-expanded="true"]')`;
    if (!(await evaluate(`!!${ouverte}`))) break;
    await click(ouverte);
    await sleep(80);
  }
  await sleep(500);
  const tetes = await evaluate(`[...document.querySelectorAll('[data-essai="tete-groupe"]')].sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top).map((t) => [t.querySelector(".vl-groupe-libelle").textContent, Number(t.querySelector("em").textContent)])`);
  const parNom = Object.fromEntries(tetes);
  const cellules = tetes.filter(([nom]) => !["Lignes ajoutées", "Lignes supprimées", "Avertissements"].includes(nom)).reduce((somme, [, n]) => somme + n, 0);
  constater("contenu et regroupement : têtes repliées avec leur compte ; cellules, lignes ajoutées et supprimées conformes", cellules === t0.nombreCellules - masques && parNom["Lignes ajoutées"] === t0.lignes.ajoutees.length && parNom["Lignes supprimées"] === t0.lignes.supprimees.length, tetes.map(([n, c]) => `${n} ${c}`).join(", "));
  await deux("volet-groupes-replies");
  await click(`document.querySelector('[data-essai="tete-groupe"]')`);
  await sleep(500);
  constater("regroupement : une tête dépliée montre ses écarts", (await evaluate(`document.querySelectorAll('[data-essai="ecart-volet"]').length`)) === tetes[0][1], `${tetes[0][0]} : ${tetes[0][1]}`);
  const tetesOuvertes = `document.querySelectorAll('[data-essai="tete-groupe"][aria-expanded="true"]').length`;
  const tetesFermees = `document.querySelectorAll('[data-essai="tete-groupe"][aria-expanded="false"]').length`;
  await click(essai("tout-replier"));
  await sleep(500);
  const repliees = await evaluate(`({ ouvertes: ${tetesOuvertes}, fermees: ${tetesFermees}, ecarts: document.querySelectorAll('[data-essai="ecart-volet"]').length, bouton: ${essai("tout-replier")}.dataset.replie, retenu: JSON.parse(JSON.parse(localStorage.getItem("comparateur-excel.revue.volet.replies") ?? '"[]"')).length })`);
  await click(essai("tout-replier"));
  await sleep(500);
  const depliees = await evaluate(`({ fermees: ${tetesFermees}, ecarts: document.querySelectorAll('[data-essai="ecart-volet"]').length, bouton: ${essai("tout-replier")}.dataset.replie })`);
  constater("« Tout replier » puis « Tout déplier » (une icône qui bascule) ; état retenu", repliees.ouvertes === 0 && repliees.fermees > 3 && repliees.ecarts === 0 && repliees.bouton === "true" && repliees.retenu === repliees.fermees && depliees.fermees === 0 && depliees.ecarts > 0 && depliees.bouton === "false", `${JSON.stringify(repliees)} → ${JSON.stringify(depliees)}`);
  const premiereTete = `document.querySelector('[data-essai="tete-groupe"]')`;
  await click(premiereTete);
  await sleep(300);
  const parClic = await evaluate(`${premiereTete}.getAttribute("aria-expanded")`);
  await toucher("ArrowRight");
  await sleep(300);
  const parDroite = await evaluate(`${premiereTete}.getAttribute("aria-expanded")`);
  await toucher("ArrowLeft");
  await sleep(300);
  const parGauche = await evaluate(`${premiereTete}.getAttribute("aria-expanded")`);
  await toucher("ArrowLeft", MAJ);
  await sleep(400);
  const majGauche = await evaluate(tetesOuvertes);
  await toucher("ArrowRight", MAJ);
  await sleep(400);
  const majDroite = await evaluate(tetesFermees);
  constater("un groupe se replie d'un clic sur sa tête, au clavier par ← et → ; Maj+← et Maj+→ pour tous", parClic === "false" && parDroite === "true" && parGauche === "false" && majGauche === 0 && majDroite === 0, `clic ${parClic}, → ${parDroite}, ← ${parGauche}, Maj+← : ${majGauche} ouverte(s), Maj+→ : ${majDroite} fermée(s)`);
  // Défilement jusqu'au milieu du deuxième groupe : sa tête passe sous le haut de la liste et s'y colle.
  await evaluate(`(() => { const z = document.querySelector('[data-essai="liste-volet"]'); const t = document.querySelector('[data-essai="tete-groupe"]:not(.premiere)'); z.scrollTop = t.getBoundingClientRect().top - z.getBoundingClientRect().top + z.scrollTop + 150; return true; })()`);
  await sleep(600);
  const marques = await evaluate(`(() => { const t = document.querySelectorAll('[data-essai="tete-groupe"]'); const autre = [...t].find((x) => !x.classList.contains("premiere")); const collee = document.querySelector('[data-essai="tete-collee"]'); const el = document.querySelector('.vl-zone.groupee [data-essai="ecart-volet"]'); return { collee: collee?.querySelector(".vl-groupe-libelle")?.textContent ?? null, graisse: Number(getComputedStyle((collee ?? t[0]).querySelector(".vl-groupe-libelle")).fontWeight), reste: !!(collee ?? t[0]).querySelector(".vl-groupe-reste"), separation: autre ? getComputedStyle(autre, "::before").content !== "none" && parseFloat(getComputedStyle(autre).marginTop) >= 8 : false, retrait: el ? parseFloat(getComputedStyle(el).marginLeft) : 0 }; })()`);
  constater("têtes de groupe marquées : bandeau collé en haut au défilement, libellé en graisse, comptes, séparation, écarts en retrait", !!marques.collee && marques.graisse >= 600 && marques.reste && marques.separation && marques.retrait >= 8, JSON.stringify(marques));
  await deux("volet-groupes-colles");
  await evaluate(`document.querySelector('[data-essai="liste-volet"]').scrollTop = 0`);
  await choixCarte("Statut");
  constater("regroupement par statut : une tête « À justifier »", (await evaluate(`document.querySelector('[data-essai="tete-groupe"] .vl-groupe-libelle')?.textContent`)) === "À justifier");
  await choixCarte("Sans groupe");

  // Aller à la valeur et dépli d'un écart (trois captures), historique sur les trois versions
  const premier = await ancre(0);
  await effacerVisee();
  await trois("transition-depli-ecart", () => click(`${item(0)}.querySelector(".vl-tete")`), `!!${essai("detail-ecart")}`, 120);
  await sleep(600);
  const vise = await celluleVisee();
  constater("aller à la valeur : clic sur l'écart, cellule de la grille mise en lumière (data-cle, data-colonne)", vise?.cle === premier.cle && vise?.colonne === premier.colonne, `${premier.cle} · ${premier.colonne} → ${JSON.stringify(vise)}`);
  constater("aller à la valeur : l'écart visé est marqué dans le volet", await evaluate(`${itemDe(premier.cle, premier.colonne)}.classList.contains("vise")`));
  const etapes = await evaluate(`[...document.querySelectorAll('[data-essai="historique"] .vl-etapes li')].map((l) => l.querySelector(".vl-etape-libelle").textContent + " = " + l.querySelector(".vl-etape-valeur").textContent)`);
  constater("historique : valeurs de la cellule dans les trois versions, de la plus ancienne à la principale", etapes.length === 3 && etapes[0].startsWith("Août 2026") && etapes[1].startsWith("Septembre 2026") && etapes[2].startsWith("Octobre 2026"), etapes.join(" ; "));
  await deux("volet-ecart-deplie");
  const etats = await evaluate(`({ accepter: !!${essai("detail-ecart")}.querySelector('[data-essai="accepter"]'), suivre: !!${essai("detail-ecart")}.querySelector('[data-essai="suivre"]'), sansJugement: ${VOLET}.textContent.includes("sans jugement") })`);

  // Justification : cause, commentaire, statut posé ; jauge, pastille ; Ctrl+Z et Ctrl+Y
  // Texte d'abord (un premier commentaire passe à « justifié », règle de l'état), puis la cause : le champ quitté pose le texte.
  await click(`document.querySelector('[data-essai="saisie-commentaire"] textarea')`);
  await send("Input.insertText", { text: "Hausse de l'engagé : avenant n°2 signé en comité." });
  await choisirDansListe(`document.querySelector('[data-essai="detail-ecart"] .liste-declencheur')`, "Prix");
  await click(`${itemDe(premier.cle, premier.colonne)}.querySelector(".vl-tete")`);
  await exiger("commentaire posé, écart replié", `!${essai("detail-ecart")}`);
  await sleep(150);
  await capture("sombre-coche-tracee");
  const jauge1 = await jaugeLue();
  const statut1 = await evaluate(`${itemDe(premier.cle, premier.colonne)}.dataset.statut`);
  constater("justification : commentaire et cause posés, l'écart passe à « Justifié », la jauge avance", statut1 === "justifie" && jauge1.justifies === 1 && (await puce("aJustifier")) === aJustifier0 - 1 && (await puce("justifie")) === 1, `statut ${statut1}, jauge ${jauge1.justifies} / ${jauge1.total}`);
  constater("justification : cause et extrait du commentaire sur la ligne de l'écart", await evaluate(`${itemDe(premier.cle, premier.colonne)}.querySelector(".vl-plus")?.textContent.includes("Prix") && ${itemDe(premier.cle, premier.colonne)}.querySelector(".vl-extrait").textContent.startsWith("Hausse de l'engagé")`));
  await flou();
  await toucher("z", CTRL);
  await toucher("z", CTRL);
  const annule = await until(`${itemDe(premier.cle, premier.colonne)}.dataset.statut === "aJustifier" && ${essai("jauge")}.dataset.justifies === "0"`, 3000);
  await toucher("y", CTRL);
  await toucher("y", CTRL);
  const retabli = await until(`${itemDe(premier.cle, premier.colonne)}.dataset.statut === "justifie" && ${essai("jauge")}.dataset.justifies === "1" && !!${itemDe(premier.cle, premier.colonne)}.querySelector(".vl-cause")`, 3000);
  constater("justification : Ctrl+Z (deux pas : texte, cause) la défait, jauge à 0 ; Ctrl+Y la rétablit", !!annule && !!retabli);
  const pointJustifie = await evaluate(`!!${itemDe(premier.cle, premier.colonne)}.querySelector('[data-essai="statut"].favorable')`);
  constater("modèle de statut : coche « Accepter » et drapeau « à suivre » au détail, point de statut justifié en vert ; plus de « sans jugement »", etats.accepter && etats.suivre && !etats.sansJugement && pointJustifie, JSON.stringify({ ...etats, pointJustifie }));

  // Nom des lignes : jamais la clé normalisée (liste parcourue de haut en bas)
  const paires = await evaluate(`(async () => { const z = document.querySelector('[data-essai="liste-volet"]'); const vus = new Map(); for (let y = 0; y <= z.scrollHeight; y += 400) { z.scrollTop = y; await new Promise((r) => setTimeout(r, 60)); for (const x of document.querySelectorAll('[data-essai="ecart-volet"]')) vus.set(x.dataset.cle + "|" + x.dataset.colonne, [x.dataset.cle, x.querySelector(".vl-nom").textContent]); } z.scrollTop = 0; return [...vus.values()]; })()`);
  const enCle = paires.filter(([cle, nom]) => cle !== "" && nom === cle);
  constater("nom de ligne jamais en clé normalisée : texte du pivot sur chaque élément", paires.length >= 255 && enCle.length === 0 && paires.every(([, nom]) => /^ATL-|^Rapprochement$/.test(nom)), `${paires.length} éléments lus ; en clé : ${enCle.length} ; exemple ${paires[0].join(" → ")}`);
  await sleep(300);

  // Clavier : J, ↓, Entrée, Échap, C, Ctrl+Entrée, S, Espace, Échap, K, sans souris
  await flou();
  await effacerVisee();
  await toucher("j");
  await sleep(500);
  const apresJ = await actif();
  const second = await ancre(1);
  const viseJ = await celluleVisee();
  constater("clavier : J va à l'écart suivant, focus dans le volet, la grille suit", apresJ.cle === second.cle && apresJ.colonne === second.colonne && viseJ?.cle === second.cle && viseJ?.colonne === second.colonne, `${JSON.stringify(apresJ)} ; grille ${JSON.stringify(viseJ)}`);
  await toucher("ArrowDown");
  const troisieme = await ancre(2);
  const apresBas = await actif();
  constater("clavier : ↓ passe au suivant", apresBas.cle === troisieme.cle && apresBas.colonne === troisieme.colonne, JSON.stringify(apresBas));
  await toucher("Enter");
  const deplieApresEntree = await until(`!!${itemDe(troisieme.cle, troisieme.colonne)}.querySelector('[data-essai="detail-ecart"]')`, 2000);
  constater("clavier : Entrée déplie l'écart", !!deplieApresEntree, await evaluate(`JSON.stringify({ actif: document.activeElement?.className, deplies: [...document.querySelectorAll('[data-essai="detail-ecart"]')].map((d) => d.closest('[data-essai="ecart-volet"]').dataset.colonne) })`));
  await toucher("Escape");
  constater("clavier : Échap le replie", !!(await until(`!${essai("detail-ecart")}`, 2000)));
  await toucher("c");
  constater("clavier : C ouvre le commentaire, curseur dans le champ", !!(await until(`document.activeElement?.tagName === "TEXTAREA" && !!document.activeElement.closest('[data-essai="detail-ecart"]')`, 2000)));
  await send("Input.insertText", { text: "Dépense conforme au planning de paiement." });
  await toucher("Enter", CTRL);
  constater("clavier : Ctrl+Entrée valide, l'écart passe à « Justifié »", !!(await until(`${itemDe(troisieme.cle, troisieme.colonne)}.dataset.statut === "justifie" && !${essai("detail-ecart")}`, 2000)));
  // Modèle de statut du 19/11 : S pose et retire le drapeau « à suivre », A la coche « Accepter » ; la justification par le texte ne bouge pas.
  const etatClavier = () => evaluate(`(() => { const x = ${itemDe(troisieme.cle, troisieme.colonne)}; return [x.dataset.statut, x.dataset.suivi ?? "", !!x.querySelector('[data-essai="suivi"]')].join("|"); })()`);
  await toucher("s");
  const apresS = await etatClavier();
  await toucher("s");
  const apresS2 = await etatClavier();
  await toucher("a");
  const apresA = await etatClavier();
  await toucher("a");
  constater("clavier : S pose puis retire le drapeau « à suivre », A bascule la coche ; un écart justifié par son texte le reste", apresS === "justifie|true|true" && apresS2 === "justifie||false" && apresA === "justifie||false", `${apresS}, ${apresS2}, ${apresA}`);
  await toucher(" ");
  constater("clavier : Espace sélectionne l'écart, la barre des actions groupées paraît", !!(await until(`${essai("lot")}?.textContent.includes("1")`, 2000)));
  await toucher("Escape");
  constater("clavier : Échap vide la sélection", !!(await until(`!${essai("lot")}`, 2000)));
  await toucher("k");
  const apresK = await actif();
  constater("clavier : K revient à l'écart précédent", apresK.cle === second.cle && apresK.colonne === second.colonne, JSON.stringify(apresK));

  // Filtres : statut, lecture, colonne, cause, texte libre ; pastilles, tout effacer, sans résultat
  await flou();
  const total = await affiches();
  await ouvrirCarte();
  await click(essai("puce-aJustifier"));
  await sleep(500);
  constater("filtre statut « À justifier » : éléments affichés = compte de la puce", (await affiches()) === (await puce("aJustifier")), `${await affiches()}`);
  const compteDefav = await lirePuce("lecture-defavorable");
  await click(essai("lecture-defavorable"));
  await sleep(500);
  await capture("sombre-carte-filtrer");
  await evaluate(`document.documentElement.dataset.habillage = "clair"`);
  await sleep(400);
  await capture("clair-carte-filtrer");
  await evaluate(`document.documentElement.dataset.habillage = "sombre"`);
  await fermerCarte();
  constater("filtre lecture « Défavorables » : éléments affichés = compte de la puce", (await affiches()) === compteDefav, `${await affiches()} / ${compteDefav}`);
  constater("filtres actifs en pastilles retirables", (await evaluate(`document.querySelectorAll(".vl-pastille").length`)) === 2);
  await deux("volet-filtres");
  await click(essai("effacer-filtres"));
  await sleep(500);
  constater("« Tout effacer » rend la liste entière", (await affiches()) === total, `${await affiches()} / ${total}`);
  await ouvrirCarte();
  await menu(essai("menu-colonne"), "CAT");
  await fermerCarte();
  const colonnesVues = await evaluate(`[...new Set(${items}.map((x) => x.dataset.colonne))]`);
  constater("filtre colonne « CAT » : seuls les écarts de CAT", colonnesVues.length === 1 && colonnesVues[0] === "CAT" && (await affiches()) > 0, `${await affiches()} écarts`);
  await click(`document.querySelector(".vl-pastille")`);
  await sleep(400);
  await ouvrirCarte();
  await menu(essai("menu-cause"), "Prix");
  await fermerCarte();
  constater("filtre cause « Prix » : l'écart justifié par le prix", (await affiches()) === 1 && (await evaluate(`${items}[0].dataset.cle === ${texte(premier.cle)}`)), `${await affiches()}`);
  await click(`document.querySelector(".vl-pastille")`);
  await sleep(300);
  await click(essai("ouvrir-recherche"));
  await exiger("recherche déployée", `!!document.querySelector(".vl-recherche input")`);
  await saisir(".vl-recherche input", "ATL-3.1.1");
  await sleep(500);
  const noms = await evaluate(`${items}.map((x) => x.querySelector(".vl-nom").textContent)`);
  const pastilleTexte = await evaluate(`[...document.querySelectorAll(".vl-pastille")].map((p) => p.textContent).find((t) => t.includes("ATL-3.1.1")) ?? ""`);
  constater("typographie : insécables dans les guillemets (pastille de recherche) et avant « : » (libellé du rail)", pastilleTexte === "«\u00a0ATL-3.1.1\u00a0»" && (await evaluate(`[...document.querySelectorAll("[aria-label]")].filter((x) => x.closest('[data-essai="volet"]')).every((x) => !/ [:;?!]|« | »/.test(x.getAttribute("aria-label")))`)), JSON.stringify(pastilleTexte));
  constater("recherche libre « ATL-3.1.1 » : lignes trouvées et comptées", noms.length > 0 && noms.every((n) => n === "ATL-3.1.1") && (await affiches()) === noms.length, `${noms.length} écarts`);
  const revueSession = await evaluate(`(() => { const r = actionsSession.instantane().revue; const c = r.comparaisons.find((x) => x.tableau === "T_CAT"); const v = r.versions.find((x) => x.libelle === "Septembre 2026"); return { comparaison: c.id, version: v.id }; })()`);
  await evaluate(`actionsSession.commenter({ comparaison: ${texte(revueSession.comparaison)}, cle: "atl-2.1", colonne: null, version: ${texte(revueSession.version)}, avant: null, apres: null, ecart: null, texte: "Lot terrassements replanifié en comité", cause: null }), true`);
  await saisir(".vl-recherche input", "replanifié en comité");
  await sleep(500);
  const ligneCommentee = await evaluate(`(() => { const x = ${itemDe("atl-2.1", null)}; return x ? { sorte: x.className.includes("ligne"), repere: !!x.querySelector(".vl-ligne-etat .icone"), texte: x.textContent } : null; })()`);
  await effacerVisee();
  await click(`${itemDe("atl-2.1", null)}.querySelector(".vl-tete")`);
  await sleep(700);
  const ligneVisee = await celluleVisee();
  constater("commentaire posé sur une ligne commune : listé avec son repère, un clic vise la ligne", !!ligneCommentee?.sorte && ligneCommentee.repere && ligneCommentee.texte.includes("ATL-2.1") && ligneCommentee.texte.includes("replanifié") && ligneVisee?.cle === "atl-2.1", `${JSON.stringify(ligneCommentee)} ; grille ${JSON.stringify(ligneVisee)}`);
  await saisir(".vl-recherche input", "introuvable zzz");
  await exiger("filtres sans résultat : proposition d'effacer", `!!${essai("volet-sans-resultat")}`);
  await deux("volet-sans-resultat");
  await click(`${essai("volet-sans-resultat")}.querySelector("button")`);
  await exiger("filtres effacés depuis l'état vide", `!!document.querySelector('[data-essai="ecart-volet"]')`);

  // Tri : plus grand écart d'abord (valeur, puis %)
  for (const [libelle, champ] of [["Plus grand écart", "delta"], ["Plus grand %", "relatif"]]) {
    await choixCarte(libelle);
    const valeurs = await evaluate(`${items}.map((x) => x.dataset.${champ}).filter((v) => v !== "").map((v) => Math.abs(Number(v)))`);
    constater(`tri « ${libelle} » : grandeurs décroissantes`, valeurs.length > 5 && valeurs.every((v, i) => i === 0 || v <= valeurs[i - 1]), valeurs.slice(0, 6).map((v) => v.toFixed(3)).join(" ≥ "));
  }
  await capture("sombre-volet-tri");
  await choixCarte("Ordre du tableau");

  // Seuil de matérialité : aperçu, application, écarts atténués puis masqués ; Ctrl+Z
  await ouvrirCarte();
  await exiger("seuil dans la carte « Filtrer »", `!!${essai("seuil")}`);
  await saisir('[data-essai="seuil"] .vl-seuil-champs .champ:first-child input', "10");
  await sleep(300);
  const dessous = await evaluate(`Number(${essai("seuil-apercu")}.dataset.dessous)`);
  const jaugeAvant = await jaugeLue();
  await click(essai("appliquer-seuil"));
  await sleep(600);
  const jaugeSeuil = await jaugeLue();
  constater("seuil de 10 en valeur sur les colonnes de nombres : l'aperçu dit combien passent dessous, la jauge en tient compte", dessous > 0 && jaugeSeuil.total === jaugeAvant.total - dessous, `${dessous} sous le seuil ; total ${jaugeAvant.total} → ${jaugeSeuil.total}`);
  let attenues = 0;
  for (let i = 0; i < 30 && !attenues; i++) attenues = await evaluate(`(() => { document.querySelector('[data-essai="liste-volet"]').scrollTop += 500; return document.querySelectorAll('[data-essai="ecart-volet"].faible').length; })()`) || (await sleep(150), await evaluate(`document.querySelectorAll('[data-essai="ecart-volet"].faible').length`));
  constater("seuil : écarts non significatifs atténués", attenues > 0, `${attenues} à l'écran`);
  const libellesBascules = await evaluate(`[...document.querySelectorAll('[data-essai="seuil"] .bascule')].map((b) => b.querySelector(".bascule-texte > span")?.textContent ?? b.textContent)`);
  const nombreDans = (debut) => Number((libellesBascules.find((l) => l.startsWith(debut)) ?? "").match(/\((\d+)\)/)?.[1] ?? -1);
  constater("bascules du seuil : nombre d'écarts concernés dans chaque libellé (non significatifs, sous la précision)", nombreDans("Masquer les écarts non significatifs") === dessous && nombreDans("Montrer les écarts sous la précision") === masques, libellesBascules.join(" | "));
  await capture("sombre-volet-seuil-attenues");
  await evaluate(`document.querySelector('[data-essai="liste-volet"]').scrollTop = 0`);
  await deux("volet-seuil");
  const bascule = `[...document.querySelectorAll('[data-essai="seuil"] .bascule')].find((b) => b.textContent.includes("non significatifs")).querySelector("button")`;
  const avantMasque = await affiches();
  await click(bascule);
  await sleep(400);
  constater("seuil : écarts non significatifs masquables", (await affiches()) === avantMasque - dessous, `${avantMasque} → ${await affiches()}`);
  await click(bascule);
  await flou();
  await toucher("z", CTRL);
  constater("seuil : Ctrl+Z le retire", !!(await until(`${essai("jauge")}.dataset.total === "${jaugeAvant.total}"`, 3000)));
  await fermerCarte();

  // Actions groupées : case, Maj+clic ; statut, puis commentaire commun ; Ctrl+Z
  const aSuivre0 = await puce("aSuivre");
  await click(`${item(4)}.querySelector(".vl-case")`);
  const p7 = await center(`${item(7)}.querySelector(".vl-tete")`);
  await mouse("mouseMoved", p7.x, p7.y);
  await mouse("mousePressed", p7.x, p7.y, { buttons: 1, modifiers: MAJ });
  await mouse("mouseReleased", p7.x, p7.y, { modifiers: MAJ });
  await exiger("quatre écarts sélectionnés", `${essai("lot")}?.textContent.includes("4")`);
  await deux("volet-selection");
  await menu(essai("lot-statut"), "Marquer à suivre");
  constater("actions groupées : drapeau « à suivre » posé sur les quatre", (await puce("aSuivre")) === aSuivre0 + 4, `${aSuivre0} → ${await puce("aSuivre")}`);
  await flou();
  await toucher("z", CTRL);
  await sleep(500);
  constater("actions groupées : un seul Ctrl+Z défait le lot", (await puce("aSuivre")) === aSuivre0);
  const justifies0 = (await jaugeLue()).justifies;
  await click(essai("lot-commenter"));
  await exiger("fenêtre du commentaire commun", `document.activeElement?.tagName === "TEXTAREA"`);
  await send("Input.insertText", { text: "Écarts de cadencement, sans effet sur le CAT." });
  await click(essai("lot-valider"));
  await sleep(600);
  constater("actions groupées : même commentaire posé, les quatre passent à « Justifié »", (await jaugeLue()).justifies === justifies0 + 4 && (await evaluate(`${items}.slice(4, 8).every((x) => x.querySelector(".vl-extrait")?.textContent.startsWith("Écarts de cadencement"))`)), `${justifies0} → ${(await jaugeLue()).justifies}`);
  await click(`document.querySelector('[data-essai="lot"] button[aria-label="Vider la sélection"]')`);
  await exiger("sélection vidée", `!${essai("lot")}`);
  // « Annuler » du lot : offert tant que le lot est le dernier pas ; une autre modification le retire
  const messageDuLot = `[...document.querySelectorAll(".message")].find((m) => m.textContent.includes("Commentaire posé sur 4 écarts") && m.querySelector(".message-action"))`;
  const offert = await evaluate(`!!${messageDuLot}`);
  await click(`${item(0)}.querySelector(".vl-tete")`);
  await toucher("Escape");
  await toucher("s");
  const retire = await until(`!${messageDuLot}`, 2000);
  constater("actions groupées : « Annuler » offert après le lot, retiré dès une autre modification (Ctrl+Z reste)", offert && !!retire);
  await flou();
  await toucher("z", CTRL);
  await sleep(300);

  // Raccourcis du volet en vue Tableau seulement : J en vue Synthèse ne bascule pas vers le tableau
  await click(parTexte('[role="radio"]', "Synthèse"));
  await exiger("vue Synthèse", `!document.querySelector('[data-essai="grille"]')`);
  await transition();
  await flou();
  await toucher("j");
  await sleep(500);
  constater("J sans effet en vue Synthèse", await evaluate(`!document.querySelector('[data-essai="grille"]') && ${parTexte('[role="radio"]', "Synthèse")}.getAttribute("aria-checked") === "true"`));
  await click(parTexte('[role="radio"]', "Tableau"));
  await exiger("vue Tableau", `!!document.querySelector('[data-essai="grille"]')`);
  await transition();

  // Écart visé depuis la grille : placé et surligné dans le volet
  const cibleLoin = t0.lignes.supprimees[t0.lignes.supprimees.length - 1].cle.join("¦").toLowerCase();
  await evaluate(`actionsSession.viser({ cle: ${texte(cibleLoin)}, colonne: null }), true`);
  const place = await until(`(() => { const x = ${itemDe(cibleLoin, null)}; if (!x) return false; const r = x.getBoundingClientRect(), z = document.querySelector('[data-essai="liste-volet"]').getBoundingClientRect(); return x.classList.contains("vise") && x.classList.contains("courant") && !!x.querySelector(".vl-pulsation") && r.top >= z.top && r.bottom <= z.bottom; })()`, 4000);
  constater("visée depuis la grille : la ligne supprimée se place dans le volet, visée et surlignée", !!place, cibleLoin);
  await sleep(200);
  await capture("sombre-vise-depuis-grille");

  // Repli : rail (jauge, à justifier, filtres rapides), dépli continu (trois captures), filtre rapide, largeur à la souris, préférences retenues
  const aJustifierRail = await puce("aJustifier");
  await click(essai("replier-volet"));
  await exiger("volet replié en rail", `!!${essai("rail-volet")}`);
  await sleep(500);
  constater("repli : rail avec le nombre d'écarts à justifier", Number(await evaluate(`${essai("rail-a-justifier")}.textContent`)) === aJustifierRail && !!(await until(`Math.round(${VOLET}.getBoundingClientRect().width) === 40`, 2000)), `${await evaluate(`${essai("rail-a-justifier")}.textContent`)} à justifier`);
  constater("fermeture retenue", (await evaluate(`localStorage.getItem("comparateur-excel.revue.volet.ouvert")`)) === "false");
  await deux("volet-replie");
  const pr = await center(essai("rail-volet"));
  await mouse("mouseMoved", pr.x, pr.y + 120);
  await sleep(400);
  constater("survol du rail : les filtres rapides paraissent", (await evaluate(`getComputedStyle(document.querySelector(".vl-rapides")).opacity`)) === "1");
  await capture("sombre-rail-survol");
  await trois("transition-depli-volet", () => click(essai("deplier-volet")), `${VOLET}.dataset.replie === "false"`, 140);
  await click(essai("replier-volet"));
  await exiger("replié de nouveau", `!!${essai("rail-volet")}`);
  await sleep(500);
  await click(essai("rapide-defavorable"));
  await exiger("filtre rapide : volet déplié", `${VOLET}.dataset.replie === "false"`);
  await sleep(600);
  constater("filtre rapide « Défavorables » depuis le rail : volet déplié, filtre posé", (await evaluate(`[...document.querySelectorAll(".vl-pastille")].map((p) => p.textContent).join()`)) === "Défavorables" && (await affiches()) > 0, `${await affiches()}`);
  await click(`document.querySelector(".vl-pastille")`);
  await click(essai("replier-volet"));
  await exiger("replié pour le filtre « À justifier »", `!!${essai("rail-volet")}`);
  await sleep(400);
  const nombreRail = Number(await evaluate(`${essai("rail-a-justifier")}.textContent`));
  await click(essai("rapide-aJustifier"));
  await exiger("filtre rapide « À justifier » : volet déplié", `${VOLET}.dataset.replie === "false"`);
  await sleep(600);
  constater("rail = filtre « À justifier » : le nombre du rail est le nombre d'éléments listés, et celui de la puce", (await affiches()) === nombreRail && (await puce("aJustifier")) === nombreRail, `rail ${nombreRail}, liste ${await affiches()}, puce ${await puce("aJustifier")}`);
  await click(`document.querySelector(".vl-pastille")`);
  const largeur0 = await evaluate(`${VOLET}.getBoundingClientRect().width`);
  const poignee = await center(`document.querySelector('[data-essai="volet"] .separateur')`);
  await mouse("mouseMoved", poignee.x, poignee.y);
  await mouse("mousePressed", poignee.x, poignee.y, { buttons: 1 });
  for (let dx = 10; dx <= 80; dx += 10) await mouse("mouseMoved", poignee.x + dx, poignee.y, { buttons: 1 });
  await mouse("mouseReleased", poignee.x + 80, poignee.y);
  await sleep(500);
  const largeur1 = await evaluate(`${VOLET}.getBoundingClientRect().width`);
  constater("largeur réglable à la souris et retenue", Math.abs(largeur1 - largeur0 - 80) <= 2 && Number(await evaluate(`localStorage.getItem("comparateur-excel.revue.volet.largeur")`)) === Math.round(largeur1), `${largeur0} → ${largeur1}`);

  // Version changée depuis le volet ; version identique : état vide
  await menu(essai("volet-version"), "Août 2026");
  constater("version comparée changée depuis le volet", !!(await until(`${essai("volet-version")}?.textContent.includes("Août 2026") && ${essai("bilan-volet")}.dataset.cellules === "${attendu.comparaisons[1].tableaux[0].nombreCellules}"`, 3000)));
  await menu(essai("versions"), "Ajouter une version comparée");
  await exiger("montage de la version jumelle", `!!${essai("etape-version")}`);
  await transition();
  await click(option('[data-essai="classeurs-compares"]', JUMEAU));
  await exiger("T_CAT repris dans le jumeau", `${essai("tableau-repris")}?.textContent.includes("T_CAT")`);
  await suivant("colonnes");
  await click(essai("etape-suivante"));
  await exiger("version jumelle ajoutée", `${essai("versions")}?.dataset.versions.split("|").length >= 3`);
  await transition();
  await menu(essai("volet-version"), "Octobre 2026");
  await exiger("état vide : aucun écart", `!!${essai("volet-vide")}`);
  constater("version identique : état vide « Les deux versions sont identiques sur ce tableau »", await evaluate(`${essai("volet-vide")}.textContent.includes("Les deux versions sont identiques sur ce tableau")`));
  await deux("volet-vide");
  await menu(essai("volet-version"), "Septembre 2026");

  // Mouvement réduit : dépli d'un écart en fondu, sans glissement
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await sleep(300);
  await trois("reduit-depli-ecart", () => click(`${item(1)}.querySelector(".vl-tete")`), `!!${essai("detail-ecart")}`, 60);
  constater("mouvement réduit : détail sans glissement", (await evaluate(`getComputedStyle(${essai("detail-ecart")}).transform`)) === "none", await evaluate(`getComputedStyle(${essai("detail-ecart")}).transform`));
  await send("Emulation.setEmulatedMedia", { features: [] });

  // Par-dessus le tableau : viser un écart retire le volet, la grille atteint la cellule ; V l'ouvre, Échap le ferme ; un clic dans le tableau aussi
  await click(essai("ancrer-volet"));
  await exiger("volet détaché, par-dessus le tableau", `${VOLET}.dataset.ancre === "false"`);
  await sleep(500);
  const viseFlottant = await ancre(2);
  await effacerVisee();
  await click(`${item(2)}.querySelector(".vl-tete")`);
  const retireDuTableau = await until(`${VOLET}.dataset.replie === "true"`, 2000);
  await sleep(700);
  const atteinte = await celluleVisee();
  constater("par-dessus : un clic sur un écart retire le volet, la grille atteint la cellule", !!retireDuTableau && atteinte?.cle === viseFlottant.cle && atteinte?.colonne === viseFlottant.colonne, `${viseFlottant.cle} · ${viseFlottant.colonne} → ${JSON.stringify(atteinte)}`);
  // Focus dans le tableau, sur une cellule active, avant V
  const pc = await center(`[...document.querySelectorAll('[data-essai="grille"] [role="gridcell"]')][40]`);
  await e.clickAt(pc.x, pc.y);
  await sleep(400);
  const avantV = await evaluate(`({ role: document.activeElement?.getAttribute("role"), active: document.activeElement?.getAttribute("aria-activedescendant") })`);
  await toucher("v");
  await exiger("V ouvre le volet", `${VOLET}.dataset.replie === "false"`);
  const focusDedans = await until(`!!document.activeElement?.closest('[data-essai="volet"]')`, 2000);
  await sleep(300);
  // Échap replie d'abord l'écart encore déplié, puis ferme le volet.
  await toucher("Escape");
  if (await evaluate(`!!${essai("detail-ecart")}`)) await toucher("Escape");
  const fermeParEchap = await until(`${VOLET}.dataset.replie === "true"`, 2000);
  await sleep(200);
  const apresEchap = await evaluate(`({ role: document.activeElement?.getAttribute("role"), active: document.activeElement?.getAttribute("aria-activedescendant") })`);
  await toucher("ArrowDown");
  await sleep(300);
  const apresFleche = await evaluate(`document.activeElement?.getAttribute("aria-activedescendant")`);
  constater("Échap rend le focus au tableau, cellule active gardée ; ↓ la reprend aussitôt", avantV.role === "grid" && apresEchap.role === "grid" && apresEchap.active === avantV.active && !!apresFleche && apresFleche !== avantV.active, `avant V ${JSON.stringify(avantV)} ; après Échap ${JSON.stringify(apresEchap)} ; après ↓ ${apresFleche}`);
  constater("V ouvre le volet (focus dans la liste), Échap le referme", !!focusDedans && !!fermeParEchap, await evaluate(`JSON.stringify({ actif: (document.activeElement?.className ?? "") + " " + (document.activeElement?.closest("[data-essai]")?.dataset.essai ?? ""), portails: [...document.querySelectorAll("[data-floating-ui-portal] > *")].map((x) => x.className).join(",") })`));
  await sleep(500);
  await click(essai("deplier-volet"));
  await exiger("volet rouvert", `${VOLET}.dataset.replie === "false"`);
  await sleep(500);
  const pg = await evaluate(`(() => { const r = document.querySelector('[data-essai="grille"]').getBoundingClientRect(); return { x: r.right - 200, y: r.top + 300 }; })()`);
  await e.clickAt(pg.x, pg.y);
  constater("par-dessus : un clic dans le tableau referme le volet ; ouverture retenue", !!(await until(`${VOLET}.dataset.replie === "true"`, 2000)) && (await evaluate(`localStorage.getItem("comparateur-excel.revue.volet.ouvert")`)) === "false");

  // Page figée : fabriquée par le produit (« ⋯ › Exporter › Page figée », exports\page-figee.ts), rouverte dans un Edge neuf, en lecture seule
  const telechargements = `${atelier}\\telechargements`;
  await rm(telechargements, { recursive: true, force: true });
  await mkdir(telechargements, { recursive: true });
  await e.downloads(telechargements);
  await menu(essai("menu-plus"), "Exporter", "Page figée");
  let figee = null;
  for (let i = 0; i < 150 && !figee; i++) {
    figee = (await readdir(telechargements)).find((n) => n.endsWith(".html")) ?? null;
    if (!figee) await sleep(150);
  }
  if (!figee) throw new Error(`page figée non téléchargée dans ${telechargements}`);
  await sleep(300);
  erreursPage.push(...e.errors);
  await e.close();
  e = await lancer("profil-figee");
  const pageFigee = `file:///${`${telechargements}\\${figee}`.replace(/\\/g, "/").replace(/ /g, "%20")}`;
  await e.goto(pageFigee);
  // Profil neuf : visite guidée marquée vue, puis page rechargée, pour voir le volet sans le voile de la visite.
  await evaluate(`localStorage.setItem("comparateur-excel.aide.visite", "true"), true`);
  await e.goto(pageFigee);
  await exiger("page figée ouverte, rail du volet", `!!${essai("rail-volet")}`, 15000);
  await click(essai("deplier-volet"));
  await exiger("page figée : volet ouvert", `!!document.querySelector('[data-essai="ecart-volet"]')`);
  await sleep(600);
  const justifie = `[...document.querySelectorAll('[data-essai="ecart-volet"]')].find((x) => x.dataset.statut === "justifie")`;
  const pj = await center(`${justifie}.querySelector(".vl-tete")`);
  await mouse("mouseMoved", pj.x, pj.y);
  await sleep(200);
  await click(`${justifie}.querySelector('[data-essai="deplier-ecart"]')`);
  await exiger("page figée : écart déplié", `!!${essai("detail-ecart")}`);
  constater("lecture seule : ni case, ni saisie, ni réglage du seuil ; tout reste lisible et dépliable", await evaluate(`!document.querySelector(".vl-case") && !${essai("saisie-commentaire")} && !${essai("detail-ecart")}.querySelector("textarea") && ${essai("detail-ecart")}.textContent.includes("Hausse de l'engagé")`));
  await deux("volet-page-figee");
} catch (erreur) {
  constater("scénario mené jusqu'au bout", false, erreur.message);
}
const erreurs = [...erreursPage, ...e.errors].filter((m) => !m.includes("/dist/Exemple/"));
constater("aucune erreur dans la page", erreurs.length === 0, erreurs.join(" | "));
await e.close();
console.log(`${constats.filter((c) => c.startsWith("OK")).length} constats OK sur ${constats.length} ; captures : ${captures}`);
