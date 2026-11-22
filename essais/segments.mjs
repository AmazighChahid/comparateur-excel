import { copyFile, mkdir, readdir, rm, utimes } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { launch, sleep } from "./cdp.mjs";

const projet = fileURLToPath(new URL("..", import.meta.url)).replace(/\\$/, "");
const atelier = `${process.env.LOCALAPPDATA}\\Temp\\cmpxl-l14`;
const PORT = 9471;
const url = (chemin) => `file:///${chemin.replace(/\\/g, "/").replace(/ /g, "%20")}`;
const page = url(`${atelier}\\dist\\index.html`);
const dossier = `${atelier}\\essai\\Suivi ATLAS`;
const captures = `${atelier}\\captures`;
const telechargements = `${atelier}\\telechargements`;
const NOMS = { "09": "Suivi coûts projet ATLAS - 2026-09.xlsx", "10": "Suivi coûts projet ATLAS - 2026-10.xlsx" };
const DATES = { "09": "2026-10-05T17:30:00", "10": "2026-11-04T17:30:00" };
const CODES = { Escape: [27, "Escape"], s: [83, "KeyS", "s"], z: [90, "KeyZ", "z"], y: [89, "KeyY", "y"] };
const CTRL = 2;
const constats = [];
// Sonde de l'accueil sur le dossier « Exemple » voisin de la page : absent dans cet atelier, refus attendu.
const bruit = (m) => m.includes("dist/Exemple/");

await rm(`${atelier}\\essai`, { recursive: true, force: true });
for (const d of [captures, telechargements, `${atelier}\\profil`]) await rm(d, { recursive: true, force: true });
for (const d of [dossier, captures, telechargements]) await mkdir(d, { recursive: true });
for (const [mois, nom] of Object.entries(NOMS)) {
  await copyFile(`${projet}\\essais\\jeu-essai\\${nom}`, `${dossier}\\${nom}`);
  await utimes(`${dossier}\\${nom}`, new Date(DATES[mois]), new Date(DATES[mois]));
}

const e = await launch({ port: PORT, profile: `${atelier}\\profil`, width: 1600, height: 1000, args: ["--allow-file-access-from-files"] });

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
const deux = async (nom, attente = 700) => {
  await sleep(attente);
  await capture(`sombre-${nom}`);
  await e.evaluate(`document.documentElement.dataset.habillage = "clair"`);
  await sleep(450);
  await capture(`clair-${nom}`);
  await e.evaluate(`document.documentElement.dataset.habillage = "sombre"`);
  await sleep(200);
};
const texte = (s) => JSON.stringify(s);
const essai = (nom) => `document.querySelector('[data-essai="${nom}"]')`;
const parTexte = (selecteur, contenu) => `[...document.querySelectorAll('${selecteur}')].find((x) => x.textContent.includes(${texte(contenu)}))`;
const toucher = async (nom, modifiers = 0) => {
  const [code, codeNom, car] = CODES[nom];
  const avecTexte = car && !(modifiers & CTRL);
  await e.send("Input.dispatchKeyEvent", { type: avecTexte ? "keyDown" : "rawKeyDown", key: nom, code: codeNom, windowsVirtualKeyCode: code, modifiers, ...(avecTexte ? { text: car } : {}) });
  await e.send("Input.dispatchKeyEvent", { type: "keyUp", key: nom, code: codeNom, windowsVirtualKeyCode: code, modifiers });
  await sleep(120);
};
/** Clic au centre de l'élément, amené à l'écran s'il n'y est pas ; `modifiers` : 2 = Ctrl. */
const cliquer = async (cible, modifiers = 0) => {
  // « nearest » amène aussi l'élément dans une liste qui défile à l'intérieur d'une carte.
  const r = await e.evaluate(`(() => { const x = ${cible}; if (!x) return null; x.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" }); const r = x.getBoundingClientRect(); return { cx: r.left + r.width / 2, cy: r.top + r.height / 2 }; })()`);
  if (!r) throw new Error("élément introuvable : " + cible);
  await e.mouse("mouseMoved", r.cx, r.cy, { modifiers });
  await e.mouse("mousePressed", r.cx, r.cy, { buttons: 1, modifiers });
  await e.mouse("mouseReleased", r.cx, r.cy, { modifiers });
  await sleep(250);
};
const clicDroit = async (cible) => {
  const r = await e.center(cible);
  await e.mouse("mouseMoved", r.x, r.y);
  await e.send("Input.dispatchMouseEvent", { type: "mousePressed", x: r.x, y: r.y, button: "right", buttons: 2, clickCount: 1 });
  await e.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: r.x, y: r.y, button: "right", buttons: 0, clickCount: 1 });
  await sleep(450);
};
const saisir = async (cible, valeur) => { await cliquer(cible); await e.fill(valeur); await sleep(400); };
const transition = () => sleep(450);
const eloigner = async () => { await e.mouse("mouseMoved", 800, 995); await sleep(300); };
const fichierRecu = async (filtre, delai = 20000) => {
  const fin = Date.now() + delai;
  while (Date.now() < fin) {
    const nom = (await readdir(telechargements)).find((n) => filtre(n) && !n.endsWith(".crdownload"));
    if (nom) { await sleep(300); return nom; }
    await sleep(150);
  }
  return null;
};

/** Seconde connexion DevTools : l'avertissement de fermeture (brouillon non enregistré) s'accepte d'ici. */
let veille = null;
const brancherVeille = async () => {
  const cibles = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
  veille = new WebSocket(cibles.find((c) => c.type === "page" && c.url.startsWith("file:")).webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { veille.onopen = resolve; veille.onerror = reject; });
  veille.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.method === "Page.javascriptDialogOpening") veille.send(JSON.stringify({ id: 100000, method: "Page.handleJavaScriptDialog", params: { accept: true } }));
  };
  veille.send(JSON.stringify({ id: 1, method: "Page.enable" }));
};

/* ─────────── Lectures de la grille ─────────── */
const entete = (colonne) => `document.querySelector('.rv-vue [data-entete=${texte(colonne)}]')`;
/** Textes d'une colonne sur toutes les lignes affichées (la grille est parcourue de haut en bas, elle est virtualisée ; les lignes qui s'effacent, data-r = -1, sont écartées), avec le nombre de lignes affichées. */
const lireColonne = async (colonne) => { await sleep(500); return e.evaluate(`(async () => {
  const d = document.querySelector('.rv-vue .te-defilement'), vus = new Map();
  for (let h = 0; ; h += 300) {
    d.scrollTop = h;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    for (const c of d.querySelectorAll('.te-l[data-r]:not([data-r="-1"]) > .te-c[data-colonne=' + ${texte(JSON.stringify(colonne))} + ']')) if (c.dataset.cle) vus.set(c.dataset.cle, c.textContent.trim());
    if (h > d.scrollHeight) break;
  }
  d.scrollTop = 0;
  return { lignes: Number(d.getAttribute("aria-rowcount")), textes: [...vus.values()] };
})()`); };
const pastilles = () => e.evaluate(`[...document.querySelectorAll('[data-essai="filtres-lignes"] .gr-filtre-actif[data-colonne]')].map((p) => p.textContent.trim())`);
const lignesAffichees = () => e.evaluate(`Number(document.querySelector('.rv-vue .te-defilement').getAttribute("aria-rowcount"))`);
const nombreFr = (t) => Number(t.replace(/[^\d,−-]/g, "").replace(",", ".").replace("−", "-"));

/** Ouvre la fenêtre de filtre de la colonne par le bouton de son en-tête. */
const ouvrirFiltre = async (colonne) => {
  await e.evaluate(`${entete(colonne)}.scrollIntoView({ block: "nearest", inline: "center", behavior: "instant" })`);
  await e.mouse("mouseMoved", 10, 10);
  const r = await e.center(entete(colonne));
  await e.mouse("mouseMoved", r.x, r.y);
  await sleep(250);
  await cliquer(`${entete(colonne)}.querySelector('.te-entete-bouton')`);
  await exiger(`fenêtre de filtre de « ${colonne} »`, `!!${essai("filtre-colonne")} && document.querySelector('.te-filtre-titre')?.textContent === ${texte(colonne)}`);
  await sleep(350);
};
const fermerFiltre = async () => { await toucher("Escape"); await e.until(`!${essai("filtre-colonne")}`, 3000); await sleep(300); };
const facon = async (libelle) => { await cliquer(`${parTexte('[data-essai="filtre-colonne"] [role="radio"]', libelle)}`); await sleep(500); };

try {
  /* ─────────── Revue 10 contre 09, T_CAT ─────────── */
  await e.goto(page);
  await e.evaluate(`localStorage.setItem("comparateur-excel.aide.visite", "true"); localStorage.setItem("comparateur-excel.aide.astuces", JSON.stringify("clicDroit,versions,glisser")); true`);
  await e.goto(page);
  await exiger("accueil", `!!document.querySelector(".ac-chemin input")`, 15000);
  await saisir(`document.querySelector(".ac-chemin input")`, dossier);
  await e.click(essai("ouvrir-chemin"));
  // Montage sur un seul écran : référence (le classeur le plus récent, 10), T_CAT, puis le classeur comparé ; le tableau du même nom et le pivot sont repris.
  await exiger("dossier ouvert", `!!document.querySelector('[data-essai="nouvelle-revue"]:not(:disabled)')`, 15000);
  await e.click(essai("nouvelle-revue"));
  await exiger("montage ouvert", `!!${essai("cote-reference")}`, 15000);
  await transition();
  await exiger("tableaux de la référence", `!!document.querySelector('[data-essai="tableaux-principal"] [data-cle="T_CAT"]')`, 60000);
  await e.click(`document.querySelector('[data-essai="tableaux-principal"] [data-cle="T_CAT"]')`);
  const comparee = `document.querySelector('[data-essai="cote-comparee"] .liste-declencheur')`;
  await exiger("côté comparé", `!!${comparee}`, 15000);
  if (!(await e.evaluate(`${comparee}.textContent.includes(${texte(NOMS["09"])})`))) {
    await e.click(comparee);
    await exiger("liste des classeurs comparés", `!!${parTexte(".liste-options .option", NOMS["09"])}`);
    await e.click(parTexte(".liste-options .option", NOMS["09"]));
  }
  await exiger("T_CAT repris en face", `document.querySelector('[data-essai="tableaux-compares"] [data-cle="T_CAT"]')?.getAttribute("aria-checked") === "true"`, 60000);
  await exiger("revue prête à ouvrir", `!!document.querySelector('[data-essai="etape-suivante"]:not(:disabled)')`, 60000);
  await e.click(essai("etape-suivante"));
  await exiger("écran de revue", `!!${essai("grille")} && !!document.querySelector('.rv-vue .te-l')`, 30000);
  await sleep(1200);
  const total = await lignesAffichees();
  const DATE = "Date de fin prévue", NOMBRE = "CAT", TEXTE = "Lot", STATUT = "Statut";

  /* ─────────── Filtre de dates (fonction 38) ─────────── */
  await ouvrirFiltre(DATE);
  const arbre = await e.evaluate(`({ type: document.querySelector('.te-filtre-type')?.textContent, annees: [...document.querySelectorAll('.te-filtre-arbre [aria-level="1"] > .te-noeud')].map((n) => n.dataset.noeud), ouverte: document.querySelector('.te-filtre-arbre [aria-level="1"][aria-expanded="true"] > .te-noeud')?.dataset.noeud ?? null, mois: [...document.querySelectorAll('.te-filtre-arbre [aria-level="2"] > .te-noeud')].map((n) => n.dataset.noeud + "=" + n.querySelector('.te-filtre-nombre').textContent) })`);
  constater("date : type affiché, arbre année › mois, année du jour dépliée, nombre de lignes par nœud", arbre.type === "Date" && arbre.annees.length > 0 && arbre.ouverte === String(new Date().getFullYear()) && arbre.mois.length > 0, JSON.stringify(arbre));
  await deux("filtre-dates-valeurs");
  // Un mois décoché dans l'arbre retire les textes de ses jours.
  const moisCoche = arbre.mois[0].split("=")[0];
  await cliquer(`document.querySelector('.te-filtre-arbre [data-noeud="${moisCoche}"] input')`);
  await sleep(500);
  const apresArbre = await e.evaluate(`({ resume: ${essai("resume-filtre")}.textContent, etat: [...document.querySelectorAll('.te-filtre-arbre [aria-level="1"] > .te-noeud input')].map((i) => i.indeterminate ? "partiel" : i.checked) })`);
  constater("arbre : décocher un mois retire les textes de ses jours, l'année passe à trois états", /valeurs? sur/.test(apresArbre.resume) && apresArbre.etat.includes("partiel"), JSON.stringify(apresArbre));
  await cliquer(`document.querySelector('.te-filtre-arbre [data-noeud="${moisCoche}"] input')`);
  await sleep(400);
  await facon("Filtres de dates");
  const periodes = await e.evaluate(`[...document.querySelectorAll('[data-periode]')].map((b) => ({ p: b.dataset.periode, t: b.textContent, a: b.getAttribute("aria-label") }))`);
  const mois0 = periodes.find((x) => x.p === "mois0"), semaine0 = periodes.find((x) => x.p === "semaine0");
  constater("filtres de dates : 15 boutons (jour à année × précédent, en cours, suivant), étendue réelle, libellé au lecteur d'écran", periodes.length === 15 && mois0?.t === "nov. 2026" && mois0?.a === "Ce mois : nov. 2026" && semaine0?.t === "16-22 nov." && periodes.find((x) => x.p === "trimestre0")?.t === "T4 2026", periodes.map((x) => `${x.t} [${x.a}]`).join(" ; "));
  const survol = await e.center(`document.querySelector('[data-periode="semaine0"]')`);
  await e.mouse("mouseMoved", survol.x, survol.y);
  const bulle = await e.until(`document.querySelector('.infobulle')?.textContent`, 3000);
  constater("infobulle d'un bouton de période : son libellé", bulle === "Cette semaine", bulle);
  await deux("filtre-dates-periodes", 300);
  await cliquer(`document.querySelector('[data-periode="mois0"]')`);
  await sleep(600);
  constater("« Ce mois » posé à la volée : résumé au pied, bouton enfoncé", (await e.evaluate(`${essai("resume-filtre")}.textContent`)) === "Ce mois" && (await e.evaluate(`document.querySelector('[data-periode="mois0"]').getAttribute("aria-pressed")`)) === "true");
  await fermerFiltre();
  const ceMois = await lireColonne(DATE);
  // L'arbre ne porte aucun jour de novembre 2026 : « Ce mois » ne laisse aucune ligne.
  const novembre = arbre.mois.some((m) => m.startsWith("2026-11"));
  constater("grille : « Ce mois » sans ligne (aucune fin prévue en novembre 2026 dans l'arbre), en-tête « filtré », pastille", !novembre && ceMois.lignes === 0 && JSON.stringify(await pastilles()) === JSON.stringify([`${DATE} : Ce mois`]) && (await e.evaluate(`${entete(DATE)}.classList.contains("te-entete-active")`)), `${ceMois.lignes} lignes sur ${total} ; pastilles ${JSON.stringify(await pastilles())}`);
  await ouvrirFiltre(DATE);
  constater("la fenêtre rouverte lit la règle : filtres de dates, « Ce mois » enfoncé", (await e.evaluate(`document.querySelector('[data-periode="mois0"]')?.getAttribute("aria-pressed")`)) === "true");
  await cliquer(`document.querySelector('[data-periode="mois1"]')`);
  await sleep(400);
  await fermerFiltre();
  const decembre = await lireColonne(DATE), attendusDecembre = Number(arbre.mois.find((m) => m.startsWith("2026-12"))?.split("=")[1] ?? 0);
  constater("« Le mois prochain » : fins prévues de décembre 2026 seules, autant que l'arbre en compte au plus (groupes repliés à part)", decembre.lignes > 0 && decembre.lignes <= attendusDecembre && decembre.textes.every((t) => /\/12\/2026$/.test(t)) && JSON.stringify(await pastilles()) === JSON.stringify([`${DATE} : Le mois prochain`]), `${decembre.lignes} lignes (arbre : ${attendusDecembre}) : ${decembre.textes.join(", ")}`);
  const pied = await e.evaluate(`${essai("lignes-reduites")}?.textContent ?? null`);
  constater("compte des lignes du pied", !!pied?.startsWith(`${decembre.lignes} lignes sur`), pied);
  await deux("grille-mois-prochain");
  await cliquer(`document.querySelector('.gr-filtre-actif[data-colonne=${texte(DATE)}]')`);
  await sleep(600);
  constater("pastille retirée d'un clic : la règle part", (await pastilles()).length === 0 && (await lignesAffichees()) === total);

  /* ─────────── Filtre numérique, puis textuel ─────────── */
  const montants = (await lireColonne(NOMBRE)).textes.map(nombreFr).filter((n) => Number.isFinite(n)).sort((x, y) => x - y);
  const seuil = Math.round(montants[Math.floor(montants.length / 2)]);
  await ouvrirFiltre(NOMBRE);
  await facon("Filtres numériques");
  await cliquer(parTexte('[data-essai="filtre-colonne"] .te-ops [role="radio"]', "Supérieur à"));
  await saisir(`document.querySelector('[data-essai="filtre-colonne"] .te-champs input')`, String(seuil));
  const resumeNombre = await e.evaluate(`${essai("resume-filtre")}.textContent`);
  constater("« Supérieur à » appliqué dès la saisie", resumeNombre.replace(/\s/g, " ") === `Supérieur à ${seuil.toLocaleString("fr-FR")}`.replace(/\s/g, " "), resumeNombre);
  await deux("filtre-nombre", 300);
  await fermerFiltre();
  const superieurs = await lireColonne(NOMBRE);
  constater(`grille : ${NOMBRE} > ${seuil} sur chaque ligne affichée`, superieurs.lignes > 0 && superieurs.lignes < total && superieurs.textes.every((t) => nombreFr(t) > seuil), `${superieurs.lignes} lignes : ${superieurs.textes.join(", ")}`);
  const lots = (await lireColonne(TEXTE)).textes;
  const mot = lots.map((t) => t.split(/\s+/).find((m) => m.length >= 4)).find(Boolean) ?? lots[0];
  await ouvrirFiltre(TEXTE);
  await facon("Filtres textuels");
  await saisir(`document.querySelector('[data-essai="filtre-colonne"] .te-filtre-corps input')`, mot);
  constater("« Contient » appliqué dès la saisie", (await e.evaluate(`${essai("resume-filtre")}.textContent`)) === `Contient « ${mot} »`);
  await deux("filtre-texte", 300);
  await fermerFiltre();
  const contient = await lireColonne(TEXTE), cat = await lireColonne(NOMBRE);
  const sansAccents = (t) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  constater(`grille : « ${mot} » dans ${TEXTE} et ${NOMBRE} > ${seuil}, deux pastilles`, contient.lignes > 0 && contient.textes.every((t) => sansAccents(t).includes(sansAccents(mot))) && cat.textes.every((t) => nombreFr(t) > seuil) && (await pastilles()).length === 2, `${contient.lignes} lignes ; ${JSON.stringify(await pastilles())}`);
  await cliquer(essai("tout-effacer"));
  await sleep(600);
  constater("« Tout effacer » retire aussi les règles", (await pastilles()).length === 0 && (await lignesAffichees()) === total);

  /* ─────────── Segments (fonction 39) ─────────── */
  await cliquer(essai("outil-segment"));
  await exiger("carte « Segment »", `!!${essai("carte-segments")}`);
  await sleep(400);
  const carte = await e.evaluate(`[...document.querySelectorAll('.gr-segment-colonne')].map((l) => l.dataset.colonne + ":" + (l.querySelector('.gr-segment-type')?.textContent ?? ""))`);
  constater("carte « Segment » : colonnes à cocher avec leur type", carte.length >= 10 && carte.includes(`${DATE}:Date`) && carte.includes(`${STATUT}:Catégorie`), carte.join(" | "));
  await cliquer(`document.querySelector('.gr-segment-colonne[data-colonne=${texte(STATUT)}] input')`);
  await exiger("segment Statut au bandeau", `!!document.querySelector('[data-essai="segment"][data-colonne=${texte(STATUT)}]')`);
  await deux("carte-segments", 500);
  await toucher("Escape");
  await sleep(400);
  constater("compte des segments sur le bouton", (await e.evaluate(`${essai("outil-segment")}.textContent`)) === "Segment · 1");
  await eloigner();
  await e.evaluate("document.activeElement?.blur()");
  await toucher("z", CTRL);
  const annule = await e.until(`!${essai("bandeau-segments")}`, 3000);
  await toucher("y", CTRL);
  const retabli = await e.until(`!!document.querySelector('[data-essai="segment"][data-colonne=${texte(STATUT)}]')`, 3000);
  constater("segment gardé dans l'affichage de la revue : Ctrl+Z le retire, Ctrl+Y le rend", !!annule && !!retabli);
  // Par l'en-tête : menu du clic droit.
  // Un clic droit donné pendant le rendu en transition qui suit Ctrl+Y peut se perdre : il est redonné.
  await sleep(600);
  for (let k = 0; k < 3 && !(await e.evaluate(`!!${parTexte(".menu-element", "Ajouter un segment")}`)); k++) { await clicDroit(entete(DATE)); await e.until(`!!${parTexte(".menu-element", "Ajouter un segment")}`, 1500); }
  await exiger("menu de l'en-tête avec « Ajouter un segment »", `!!${parTexte(".menu-element", "Ajouter un segment")}`, 3000);
  await cliquer(parTexte(".menu-element", "Ajouter un segment"));
  await exiger("segment de dates au bandeau", `!!document.querySelector('[data-essai="segment"][data-colonne=${texte(DATE)}]')`);
  await sleep(700);
  const bandeau = await e.evaluate(`({ ordre: [...document.querySelectorAll('[data-essai="segment"]')].map((s) => s.dataset.colonne), niveau: document.querySelector('[data-essai="segment"][data-colonne=${texte(DATE)}] [role="radio"][aria-checked="true"]')?.textContent, tuiles: [...document.querySelectorAll('[data-essai="segment"][data-colonne=${texte(DATE)}] .sg-tuile')].map((t) => t.querySelector('.sg-tuile-texte').textContent) })`);
  constater("segment ajouté par l'en-tête : bandeau dans l'ordre d'ajout, dates regroupées par mois", JSON.stringify(bandeau.ordre) === JSON.stringify([STATUT, DATE]) && bandeau.niveau === "Mois" && bandeau.tuiles.some((t) => /^\S+ \d{4}$/.test(t)), JSON.stringify(bandeau));
  await ouvrirFiltre(NOMBRE);
  const lien = await e.evaluate(`${essai("ajouter-segment")}?.textContent ?? null`);
  await fermerFiltre();
  await ouvrirFiltre(STATUT);
  const sansLien = await e.evaluate(`!${essai("ajouter-segment")}`);
  const ordreStatut = await e.evaluate(`[...document.querySelectorAll('[data-essai="filtre-colonne"] .te-filtre-liste .te-filtre-texte')].map((x) => x.textContent)`);
  await fermerFiltre();
  constater("lien « Ajouter un segment » au pied du filtre d'une colonne sans segment, absent sinon", lien === `Ajouter un segment pour « ${NOMBRE} »` && sansLien, `${lien} ; valeurs de Statut : ${ordreStatut.join(", ")}`);

  const tuiles = (colonne) => e.evaluate(`[...document.querySelectorAll('[data-essai="segment"][data-colonne=${texte(colonne)}] .sg-tuile')].map((t) => ({ cle: t.dataset.cle, libelle: t.querySelector('.sg-tuile-texte').textContent, n: Number(t.querySelector('.sg-tuile-nombre').textContent.replace(/\\s/g, "")), presse: t.getAttribute("aria-pressed"), sans: t.classList.contains("sans") }))`);
  const tuile = (colonne, cle) => `document.querySelector('[data-essai="segment"][data-colonne=${texte(colonne)}] .sg-tuile[data-cle=${texte(cle)}]')`;
  const statuts = await tuiles(STATUT);
  constater("sans filtre, toutes les tuiles sont retenues", statuts.length >= 2 && statuts.every((t) => t.presse === "true"), statuts.map((t) => `${t.libelle} (${t.n})`).join(", "));
  // Les deux statuts les moins fréquents : sous le premier, des mois n'ont plus de ligne.
  const [t1, t2] = statuts.filter((t) => t.n > 0).sort((x, y) => x.n - y.n);
  await cliquer(tuile(STATUT, t1.cle));
  await sleep(600);
  let etat = await tuiles(STATUT);
  const valeursStatut = (await lireColonne(STATUT)).textes;
  constater(`clic sur « ${t1.libelle} » : cette valeur seule, grille et pastille suivent`, etat.filter((t) => t.presse === "true").map((t) => t.cle).join() === t1.cle && valeursStatut.every((v) => v === t1.cle) && JSON.stringify(await pastilles()) === JSON.stringify([`${STATUT} : ${t1.libelle}`]), `${JSON.stringify(await pastilles())} ; ${valeursStatut.join(", ")}`);
  const dates = await tuiles(DATE);
  constater("tuiles de dates comptées sous le filtre de Statut, tuile sans ligne grisée", dates.reduce((s, t) => s + t.n, 0) === t1.n && dates.every((t) => t.sans === (t.n === 0)) && dates.some((t) => t.sans), dates.map((t) => `${t.libelle}=${t.n}${t.sans ? " (grisée)" : ""}`).join(", "));
  await cliquer(tuile(STATUT, t2.cle), CTRL);
  await sleep(600);
  etat = await tuiles(STATUT);
  const deuxValeurs = (await lireColonne(STATUT)).textes;
  constater(`Ctrl+clic sur « ${t2.libelle} » : ajoutée`, etat.filter((t) => t.presse === "true").map((t) => t.cle).sort().join() === [t1.cle, t2.cle].sort().join() && deuxValeurs.every((v) => v === t1.cle || v === t2.cle) && deuxValeurs.includes(t2.cle), deuxValeurs.join(", "));
  await deux("segments-clic");
  await cliquer(tuile(STATUT, t2.cle), CTRL);
  await sleep(400);
  await cliquer(tuile(STATUT, t1.cle));
  await sleep(600);
  etat = await tuiles(STATUT);
  constater("Ctrl+clic retire ; clic sur la seule retenue : filtre effacé", etat.every((t) => t.presse === "true") && (await pastilles()).length === 0);

  // Règle posée dans l'en-tête, lue dans le segment, puis remplacée par un clic dans le segment.
  await ouvrirFiltre(DATE);
  await facon("Filtres de dates");
  await cliquer(`document.querySelector('[data-periode="annee0"]')`);
  await sleep(400);
  await fermerFiltre();
  const annee = await tuiles(DATE), an = String(new Date().getFullYear());
  constater("règle « Cette année » lue dans le segment : tuiles des mois de l'année retenues", annee.filter((t) => t.presse === "true").every((t) => t.libelle.endsWith(an)) && annee.filter((t) => t.libelle.endsWith(an)).every((t) => t.presse === "true") && annee.some((t) => t.presse === "false"), annee.map((t) => `${t.libelle}:${t.presse}`).join(", "));
  await deux("segments-regle");
  const prise = annee.find((t) => t.presse === "true" && t.n > 0);
  await cliquer(tuile(DATE, prise.cle));
  await sleep(600);
  const apresRegle = await pastilles();
  await ouvrirFiltre(DATE);
  const fenetre = await e.evaluate(`({ mode: document.querySelector('[data-essai="filtre-colonne"] [role="radiogroup"][aria-label="Façon de filtrer"] [aria-checked="true"]')?.textContent, resume: ${essai("resume-filtre")}.textContent })`);
  await fermerFiltre();
  constater(`clic sur « ${prise.libelle} » : la règle cède la place à des textes, l'en-tête les lit en valeurs`, apresRegle.length === 1 && !apresRegle[0].includes("Cette année") && fenetre.mode === "Valeurs" && /valeurs? sur/.test(fenetre.resume), `${JSON.stringify(apresRegle)} ; ${JSON.stringify(fenetre)}`);
  await cliquer(parTexte(`[data-essai="segment"][data-colonne=${texte(DATE)}] [role="radio"]`, "Année"));
  await sleep(600);
  const parAnnee = await tuiles(DATE);
  constater("regroupement par année", parAnnee.length > 0 && parAnnee.some((t) => /^\d{4}$/.test(t.libelle)) && parAnnee.every((t) => /^\d{4}$/.test(t.libelle) || !/\d{4}$/.test(t.libelle)), parAnnee.map((t) => `${t.libelle}:${t.presse}`).join(", "));
  await cliquer(`document.querySelector('[data-essai="segment"][data-colonne=${texte(DATE)}] [data-essai="effacer-segment"]')`);
  await sleep(400);

  /* ─────────── Repli ─────────── */
  await cliquer(essai("replier-segments"));
  await exiger("bandeau replié", `!!${essai("segments-replies")}`);
  await sleep(500);
  const ligne = await e.evaluate(`${essai("segments-replies")}.textContent`);
  constater("replié : une ligne, nom de chaque segment et sa sélection", ligne.includes(`${STATUT} : tout`) && ligne.includes(`${DATE} : tout`), ligne);
  await deux("segments-replies");
  await cliquer(essai("segments-replies"));
  constater("un clic sur la ligne déplie le bandeau", !!(await e.until(`!${essai("segments-replies")} && !!document.querySelector('[data-essai="segment"]')`, 3000)));
  await cliquer(essai("replier-segments"));
  await exiger("bandeau replié de nouveau", `!!${essai("segments-replies")}`);
  await cliquer(essai("outil-segment"));
  constater("bouton « Segment » : il déplie le bandeau replié", !!(await e.until(`!${essai("segments-replies")}`, 3000)));
  await toucher("Escape");
  await exiger("carte « Segment » refermée", `!${essai("carte-segments")}`, 3000);
  await sleep(300);

  /* ─────────── Revue enregistrée puis rouverte ─────────── */
  await cliquer(tuile(STATUT, t1.cle));
  await sleep(300);
  await cliquer(tuile(STATUT, t2.cle), CTRL);
  await sleep(300);
  await cliquer(parTexte(`[data-essai="segment"][data-colonne=${texte(DATE)}] [role="radio"]`, "Année"));
  await sleep(300);
  await ouvrirFiltre(NOMBRE);
  await facon("Filtres numériques");
  await cliquer(parTexte('[data-essai="filtre-colonne"] .te-ops [role="radio"]', "Supérieur à"));
  await saisir(`document.querySelector('[data-essai="filtre-colonne"] .te-champs input')`, String(seuil));
  await fermerFiltre();
  await cliquer(essai("replier-segments"));
  await sleep(600);
  const avant = { pastilles: await pastilles(), lignes: await lignesAffichees(), replie: await e.evaluate(`${essai("segments-replies")}?.textContent ?? null`) };
  await e.evaluate("document.activeElement?.blur()");
  await toucher("s", CTRL);
  await exiger("replis sans droit d'écriture", `!!${essai("replis")}`, 8000);
  await e.downloads(telechargements);
  await cliquer(essai("telecharger-classeur"));
  const recu = await fichierRecu((n) => n === NOMS["10"]);
  constater("classeur 10 complété téléchargé", !!recu, recu ?? "rien reçu");
  await copyFile(`${telechargements}\\${NOMS["10"]}`, `${dossier}\\${NOMS["10"]}`);
  await utimes(`${dossier}\\${NOMS["10"]}`, new Date(DATES["10"]), new Date(DATES["10"]));
  await brancherVeille();
  void e.send("Page.reload", { ignoreCache: true });
  await sleep(2500);
  await exiger("revue proposée à l'accueil", `!!document.querySelector('[data-essai="carte-revue"][data-classeur=${texte(NOMS["10"])}] [data-essai="ouvrir-revue"]')`, 30000);
  await e.click(`document.querySelector('[data-essai="carte-revue"][data-classeur=${texte(NOMS["10"])}] [data-essai="ouvrir-revue"]')`);
  await exiger("revue rouverte", `!!${essai("grille")} && !!document.querySelector('.rv-vue .te-l')`, 30000);
  await sleep(1500);
  const apres = { pastilles: await pastilles(), lignes: await lignesAffichees(), replie: await e.evaluate(`${essai("segments-replies")}?.textContent ?? null`) };
  constater("revue rouverte : filtres (textes et règle), segments, bandeau replié", JSON.stringify(apres) === JSON.stringify(avant) && avant.pastilles.length === 2 && avant.replie !== null, `avant ${JSON.stringify(avant)} ; après ${JSON.stringify(apres)}`);
  await deux("rouverte-replie");
  await cliquer(essai("segments-replies"));
  await sleep(700);
  const rouverts = await e.evaluate(`({ ordre: [...document.querySelectorAll('[data-essai="segment"]')].map((s) => s.dataset.colonne), niveau: document.querySelector('[data-essai="segment"][data-colonne=${texte(DATE)}] [role="radio"][aria-checked="true"]')?.textContent })`);
  const retenuesRouvertes = (await tuiles(STATUT)).filter((t) => t.presse === "true").map((t) => t.cle).sort();
  const statutsRouverts = [...new Set((await lireColonne(STATUT)).textes)].sort();
  constater("segments rouverts : ordre d'ajout, regroupement des dates gardé, tuiles retenues et grille d'avant", JSON.stringify(rouverts.ordre) === JSON.stringify([STATUT, DATE]) && rouverts.niveau === "Année" && JSON.stringify(retenuesRouvertes) === JSON.stringify([t1.cle, t2.cle].sort()) && statutsRouverts.every((x) => x === t1.cle || x === t2.cle) && (await lignesAffichees()) === avant.lignes, `${JSON.stringify(rouverts)} ; retenues ${retenuesRouvertes.join(", ")} ; statuts de la grille ${statutsRouverts.join(", ")}`);
  await deux("rouverte-bandeau");
} catch (erreur) {
  console.log(String(erreur));
} finally {
  const erreurs = e.errors.filter((m) => !bruit(m));
  if (erreurs.length) console.log("Erreurs de la page :", erreurs.join(" | "));
  veille?.close();
  await e.close();
}
const echecs = constats.filter((c) => c.startsWith("ÉCHEC")).length;
console.log(`\n${constats.length} constats, ${echecs} échec(s)`);
process.exit(echecs ? 1 : 0);
