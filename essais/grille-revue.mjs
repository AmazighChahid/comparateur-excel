// Lancement : node essais\grille-revue.mjs, après construire.ps1 -Atelier cmpxl-l7a -SansControle ; copie du jeu d'essai et captures dans l'atelier.
import { copyFile, mkdir, readdir, readFile, rm, utimes, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { launch, sleep } from "./cdp.mjs";

const PORT = 9347;
const projet = fileURLToPath(new URL("..", import.meta.url)).replace(/\\$/, "");
const atelier = `${process.env.LOCALAPPDATA}\\Temp\\cmpxl-l7a`;
const page = `file:///${`${atelier}\\dist\\index.html`.replace(/\\/g, "/").replace(/ /g, "%20")}`;
const essai = `${atelier}\\essai-revue`;
const captures = `${atelier}\\captures-revue`;
const dossierVue = `${atelier}\\essai-vue`, telechargements = `${atelier}\\telechargements-revue`;
const url = (chemin) => `file:///${chemin.replace(/\\/g, "/").replace(/ /g, "%20")}`;
const NOMS = { "08": "Suivi coûts projet ATLAS - 2026-08.xlsx", "09": "Suivi coûts projet ATLAS - 2026-09.xlsx", "10": "Suivi coûts projet ATLAS - 2026-10.xlsx" };
const DATES = { "08": "2026-09-04T17:30:00", "09": "2026-10-05T17:30:00", "10": "2026-11-04T17:30:00" };
const attendu = JSON.parse(await readFile(`${projet}\\essais\\jeu-essai\\attendu.json`, "utf8"));
const CODES = { " ": [32, "Space", " "], Enter: [13, "Enter", "\r"], Escape: [27, "Escape"], Tab: [9, "Tab"], F7: [118, "F7"], Home: [36, "Home"], ArrowDown: [40, "ArrowDown"], ArrowUp: [38, "ArrowUp"], ArrowLeft: [37, "ArrowLeft"], ArrowRight: [39, "ArrowRight"], c: [67, "KeyC", "c"], f: [70, "KeyF"], z: [90, "KeyZ"], y: [89, "KeyY"], s: [83, "KeyS"], k: [75, "KeyK"] };
const ALT = 1, CTRL = 2, MAJ = 8;
const constats = [], mesures = [];
let e, film;

const constater = (libelle, vrai, detail = "") => {
  constats.push(`${vrai ? "OK  " : "ÉCHEC"} ${libelle}${detail === "" ? "" : ` : ${detail}`}`);
  console.log(constats.at(-1));
};
const capture = (nom) => e.screenshot(`${captures}\\${nom}.png`);
const texte = (s) => JSON.stringify(s);
const toucher = async (nom, modifiers = 0) => {
  const [code, codeNom, car] = CODES[nom];
  const avecTexte = car && !(modifiers & (CTRL | ALT));
  await e.send("Input.dispatchKeyEvent", { type: avecTexte ? "keyDown" : "rawKeyDown", key: nom, code: codeNom, windowsVirtualKeyCode: code, modifiers, ...(avecTexte ? { text: car } : {}) });
  await e.send("Input.dispatchKeyEvent", { type: "keyUp", key: nom, code: codeNom, windowsVirtualKeyCode: code, modifiers });
  await sleep(80);
};
const exiger = async (libelle, expression, delai = 10000) => {
  const v = await e.until(`!!(${expression})`, delai);
  if (!v) {
    await capture(`echec-${constats.length}`);
    constater(libelle, false, `jamais vrai : ${expression}`);
    throw new Error(`Arrêt : ${libelle}`);
  }
};
const essaiDe = (nom) => `document.querySelector('[data-essai="${nom}"]')`;
const option = (conteneur, cle) => `[...document.querySelectorAll('${conteneur} .ec-option')].find((o) => o.dataset.cle === ${texte(cle)})`;
const parTexte = (selecteur, contenu) => `[...document.querySelectorAll('${selecteur}')].find((x) => x.textContent.includes(${texte(contenu)}))`;
const point = async (cible) => {
  const p = await e.evaluate(`(() => { const x = ${cible}; if (!x) return null; const r = x.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  if (!p) throw new Error("élément introuvable : " + cible);
  return p;
};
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
const saisir = async (selecteur, valeur) => {
  await e.click(`document.querySelector(${texte(selecteur)})`);
  await e.fill(valeur);
};
const choisirDansListe = async (declencheur, libelle) => {
  await e.click(declencheur);
  await exiger(`liste ouverte pour « ${libelle} »`, parTexte(".liste-options .option", libelle));
  await e.click(parTexte(".liste-options .option", libelle));
  await e.until(`!document.querySelector(".liste-options")`, 2000);
};
const transition = () => sleep(450);
const etape = (id) => essaiDe(`etape-${id}`);
// Sur le volume, le calcul des candidats au pivot occupe la page : un clic donné pendant ce temps est perdu, il se redonne.
const suivant = async (id) => { for (let k = 0; k < 3 && !(await e.evaluate(`!!${etape(id)}`)); k++) { await e.click(essaiDe("etape-suivante")); await e.until(`!!${etape(id)}`, 5000); } await exiger(`étape « ${id} »`, etape(id)); await transition(); };
const cellule = (cle, colonne) => `document.querySelector('.te-c[data-cle=${texte(cle)}][data-colonne=${texte(colonne)}]')`;
const cleDe = (c) => c.cle.map((x) => String(x).replace(/^(\d{4})-(\d{2})-(\d{2})$/, "$3/$2/$1")).join("¦").toLowerCase() + (c.occurrence > 1 ? `#${c.occurrence}` : "");
/** Fait défiler la grille jusqu'à ce que la cellule soit rendue, puis la centre. */
const amener = async (cle, colonne) => {
  const trouvee = await e.evaluate(`(async () => { const d = document.querySelector('.te-defilement'); for (let h = 0; h <= d.scrollHeight; h += 240) { d.scrollTop = h; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); const c = ${cellule(cle, colonne)}; if (c) { c.scrollIntoView({ block: "center", inline: "center", behavior: "instant" }); return true; } } return false; })()`);
  if (!trouvee) throw new Error(`cellule ${cle} · ${colonne} introuvable dans la grille`);
  await sleep(150);
};
const ongletTableau = async (nom) => { await e.click(parTexte('[role="tab"]', nom)); await exiger(`grille de ${nom}`, `document.querySelector('.te-l')`); await sleep(900); };
const carte = () => e.evaluate(`(() => { const c = ${essaiDe("mini-carte")}; if (!c) return null; const t = (n) => c.querySelector('[data-essai="' + n + '"]')?.innerText.replace(/\\s+/g, " ").trim() ?? null; return { version: c.querySelector('[data-essai="carte-avant"]')?.title.split(/\s:\s/)[0] ?? null, avant: t("carte-avant"), apres: t("carte-apres"), ecart: t("carte-ecart"), diff: t("carte-diff"), pastilles: c.querySelector(".gr-carte-pastilles")?.innerText ?? "", courbe: !!c.querySelector(".gr-carte-courbe svg"), saisie: !!c.querySelector("textarea"), deployee: !!c.dataset.deployee, titre: t("carte-titre"), largeur: Math.round((c.closest('.bulle') ?? c).getBoundingClientRect().width), defileX: c.scrollWidth > c.clientWidth + 1 }; })()`);
// Mini-carte au survol seulement Ctrl tenu (lisibilité, point 4) : Ctrl appuyé avant d'amener le pointeur, relâché en s'éloignant.
let ctrlTenu = false;
const ctrl = async (tenu) => {
  if (ctrlTenu === tenu) return;
  await e.send("Input.dispatchKeyEvent", { type: tenu ? "rawKeyDown" : "keyUp", key: "Control", code: "ControlLeft", windowsVirtualKeyCode: 17, modifiers: tenu ? CTRL : 0 });
  ctrlTenu = tenu;
  await sleep(120);
};
const survoler = async (cle, colonne, avecCtrl = true) => {
  await amener(cle, colonne);
  // Le défilement s'achève une image plus tard ; il ferme une carte de survol (voulu) : on le laisse finir avant de survoler.
  await sleep(400);
  const p = await point(cellule(cle, colonne));
  await ctrl(avecCtrl);
  await e.mouse("mouseMoved", p.x - 20, p.y, { modifiers: avecCtrl ? CTRL : 0 });
  await e.mouse("mouseMoved", p.x, p.y, { modifiers: avecCtrl ? CTRL : 0 });
  await sleep(700);
};
const eloigner = async () => { await ctrl(false); await e.mouse("mouseMoved", 800, 995); await sleep(400); };
// Outils de la grille dans la barre de la coque (allègement) : carte « Affichage » ouverte au besoin, bascule cliquée, carte refermée par Échap.
const carteAffichage = async () => {
  if (await e.evaluate(`!!${essaiDe("carte-affichage")}`)) return;
  await e.click(essaiDe("outil-affichage"));
  await exiger("carte « Affichage »", essaiDe("carte-affichage"));
  await sleep(250);
};
const fermerCartes = async () => {
  await toucher("Escape");
  await e.until(`!${essaiDe("carte-affichage")} && !${essaiDe("carte-annoter")}`, 2000);
};
const basculer = async (libelle) => {
  await carteAffichage();
  await cliquer(parTexte('[data-essai="carte-affichage"] .bascule-texte', libelle));
  await sleep(300);
  await fermerCartes();
};
const etatBascule = async (libelle) => {
  await carteAffichage();
  const etat = await e.evaluate(`document.getElementById(${parTexte('[data-essai="carte-affichage"] .bascule-texte', libelle)}.htmlFor).getAttribute("aria-checked")`);
  await fermerCartes();
  return etat;
};
const niveauPlan = async (n) => {
  await carteAffichage();
  await cliquer(`[...document.querySelectorAll('[data-essai="carte-affichage"] .gr-niveau')].find((b) => b.innerText === "${n}")`);
  await sleep(300);
  await fermerCartes();
  await sleep(500);
};
/** Lignes affichées dites par le pied (« 38 lignes sur 47 ») ; « toutes » quand rien ne les réduit. */
const lignesVues = () => e.evaluate(`document.querySelector('[data-essai="lignes-reduites"]')?.innerText ?? "toutes"`);
const versionAffichee = () => e.evaluate(`document.querySelector('[data-essai="versions"] span')?.innerText ?? ""`);
const menuVersions = async (libelle) => {
  await e.click(essaiDe("versions"));
  await exiger(`entrée « ${libelle} »`, `!!${parTexte('[role^="menuitem"]', libelle)}`);
  await e.click(parTexte('[role^="menuitem"]', libelle));
  await sleep(500);
};
const ouvrirVolet = async () => {
  if (await e.evaluate(`!!document.querySelector('[data-essai="ecart-volet"]')`)) return;
  await e.click(essaiDe("deplier-volet"));
  await exiger("volet ouvert", `!!document.querySelector('[data-essai="ecart-volet"]')`);
  await sleep(500);
};

// Film d'écran : une seconde connexion DevTools reçoit chaque image peinte, horodatée à réception.
const brancherFilm = async () => {
  const cibles = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
  const ws = new WebSocket(cibles.find((t) => t.type === "page").webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let images = [], numero = 0;
  ws.onmessage = (message) => {
    const msg = JSON.parse(message.data);
    if (msg.method !== "Page.screencastFrame") return;
    images.push({ t: Date.now(), data: msg.params.data });
    ws.send(JSON.stringify({ id: ++numero, method: "Page.screencastFrameAck", params: { sessionId: msg.params.sessionId } }));
  };
  const filmer = (methode) => ws.send(JSON.stringify({ id: ++numero, method: methode, params: methode === "Page.startScreencast" ? { format: "png", everyNthFrame: 1 } : {} }));
  const trois = async (nom, declencher, { milieu = 120, duree = 900 } = {}) => {
    images = [];
    filmer("Page.startScreencast");
    await sleep(200);
    const t0 = Date.now();
    await declencher();
    await sleep(duree);
    filmer("Page.stopScreencast");
    await sleep(100);
    const apres = images.filter((image) => image.t >= t0);
    if (apres.length < 3) throw new Error(`${nom} : ${apres.length} image(s) filmée(s) seulement`);
    const proche = apres.reduce((m, image) => (Math.abs(image.t - t0 - milieu) < Math.abs(m.t - t0 - milieu) ? image : m));
    const choix = [["1-debut", apres[0]], ["2-milieu", proche], ["3-fin", apres.at(-1)]];
    for (const [suffixe, image] of choix) await writeFile(`${captures}\\${nom}-${suffixe}.png`, Buffer.from(image.data, "base64"));
    console.log(`     ${nom} : ${apres.length} images, retenues à ${choix.map(([, image]) => image.t - t0).join(", ")} ms du geste`);
  };
  return { trois, fermer: () => ws.close() };
};

// Un profil neuf par session : Edge garde le précédent verrouillé un instant après sa fermeture.
let sessions = 0;
const demarrer = async (preferences = {}) => {
  const profil = `${atelier}\\profil-revue-${++sessions}`;
  await rm(profil, { recursive: true, force: true });
  e = await launch({ port: PORT, profile: profil, width: 1600, height: 1000, args: ["--allow-file-access-from-files"] });
  await e.send("Browser.grantPermissions", { permissions: ["clipboardReadWrite", "clipboardSanitizedWrite"] });
  await e.send("Emulation.setFocusEmulationEnabled", { enabled: true });
  film = await brancherFilm();
  await e.goto(page);
  const prefs = { "aide.visite": true, "aide.astuces": "clicDroit,versions,glisser", ...preferences };
  await e.evaluate(`${texte(Object.entries(prefs))}.forEach(([k, v]) => localStorage.setItem("comparateur-excel." + k, JSON.stringify(v))); true`);
  await e.goto(page);
};
const arreter = async () => {
  film.fermer();
  await e.close();
  if (e.errors.length) for (const erreur of e.errors) constater("Aucune erreur dans la page", false, erreur);
  else constater("Aucune erreur dans la page", true);
};
/** Ouvre le dossier par son chemin et monte une revue : premier tableau du classeur principal face au classeur comparé. */
const ouvrirDossier = async (dossier) => {
  await exiger("accueil", `document.querySelector(".ac-chemin input")`);
  await saisir(".ac-chemin input", dossier);
  await e.click(essaiDe("ouvrir-chemin"));
  await exiger("dossier ouvert", `document.querySelectorAll('[data-essai="classeurs"] .ec-option').length > 0`);
};
const ajouterTableau = async (principal, compare, retouche = null) => {
  await e.click(`document.querySelector('button[aria-label="Ajouter un tableau"]')`);
  await exiger("montage d'un tableau", etape("tableau"));
  await transition();
  await e.click(option('[data-essai="tableaux-principal"]', principal));
  await suivant("version");
  if (compare) await e.click(option('[data-essai="tableaux-compares"]', compare));
  await suivant("colonnes");
  if (retouche) await retouche();
  await suivant("pivot");
  await e.click(essaiDe("etape-suivante"));
  await exiger(`onglet ${principal}`, `${parTexte('[role="tab"]', principal)}?.getAttribute("aria-selected") === "true"`);
  await sleep(600);
};

/** Cellules marquées et lignes ajoutées ou supprimées de la grille, relevées en la parcourant (elle est virtualisée). */
const releve = () => e.evaluate(`(async () => { const d = document.querySelector('.te-defilement'), cellules = new Set(), ajoutees = new Set(), supprimees = new Set(); for (let h = 0; h <= d.scrollHeight; h += 200) { d.scrollTop = h; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); for (const c of document.querySelectorAll('.te-l:not([aria-hidden]) .te-c.gr-ecart')) cellules.add(c.dataset.cle + '|' + c.dataset.colonne); for (const l of document.querySelectorAll('.te-l[data-ton="ajoutee"] [data-numero]')) ajoutees.add(l.dataset.numero); for (const l of document.querySelectorAll('.te-l[data-ton="supprimee"] [data-numero]')) supprimees.add(l.dataset.numero); } d.scrollTop = 0; return { cellules: [...cellules], ajoutees: [...ajoutees], supprimees: [...supprimees] }; })()`);

/** Écran de revue au repos (rien de survolé ni de choisi) : place du tableau, marques visibles, fond d'une ligne de synthèse d'Excel (ATL-1, bleu clair dans le classeur). */
async function auRepos(nom) {
  await eloigner();
  await e.evaluate("document.activeElement?.blur(); true");
  await sleep(700);
  const m = await e.evaluate(`(() => { const d = document.querySelector('.gr .te-defilement').getBoundingClientRect(), c = document.querySelector('.gr .te-c[data-cle="atl-1"][data-colonne="Code WBS"]'); const fond = getComputedStyle(c).backgroundColor.match(/\\d+/g).slice(0, 3).map(Number); return { haut: Math.round(d.top), ligne1: Math.round(document.querySelector('.gr .te-rangee, .gr .te-bandeau, .gr .te-entetes').getBoundingClientRect().top), compte: !!document.querySelector('[data-essai="lignes-reduites"]'), largeur: Math.round((d.width / innerWidth) * 1000) / 10, coins: [...document.querySelectorAll('.gr .gr-coin')].filter((x) => getComputedStyle(x).display !== 'none').length, fonds: document.querySelectorAll('.gr .te-c.gr-ecart').length, fleches: [...document.querySelectorAll('.gr .gr-marque > .icone')].filter((i) => getComputedStyle(i).display !== 'none').length, barres: document.querySelectorAll('.gr-barre, .gr .te-etat, .an-entete').length, lettres: [...document.querySelectorAll('.gr .te-lettre')].filter((x) => x.textContent.trim()).length, marquesEntete: [...document.querySelectorAll('.gr .gr-entete > :not(.gr-total-zone):not(.gr-sans-pendant)')].length, planColonnes: !!document.querySelector('.gr .te-plan-case') && document.querySelector('.gr .te-plan-case').getBoundingClientRect().bottom <= document.querySelector('.gr .te-entetes').getBoundingClientRect().top + 1, outils: [...document.querySelectorAll('[data-emplacement="outils"] [data-essai="loupe"], [data-emplacement="outils"] [data-essai="outil-affichage"], [data-emplacement="outils"] [data-essai="outil-annoter"]')].length, fond: fond.join(","), clarte: Math.round((0.2126 * fond[0] + 0.7152 * fond[1] + 0.0722 * fond[2]) / 2.55) }; })()`);
  await capture(nom);
  return m;
}

/** Lignes rendues de toute la grille (clés), défilée de haut en bas. */
const lignesRendues = () => e.evaluate(`(async () => { const d = document.querySelector('.gr .te-defilement'), cles = new Set(); for (let h = 0; h <= d.scrollHeight; h += 200) { d.scrollTop = h; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); for (const c of document.querySelectorAll('.gr .te-l:not([aria-hidden]) .te-c[data-cle]')) cles.add(c.dataset.cle); } d.scrollTop = 0; return [...cles]; })()`);
/** Textes de toute la grille, défilée dans les deux sens : un texte sort-il de sa cellule ? Tronqué, il finit en points de suspension. */
const debords = () => e.evaluate(`(async () => { const d = document.querySelector('.gr .te-defilement'); let vus = 0, tronques = 0; const hors = []; for (let h = 0; h <= d.scrollHeight; h += 300) { d.scrollTop = h; for (let g = 0; g <= d.scrollWidth; g += 500) { d.scrollLeft = g; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); for (const c of document.querySelectorAll('.gr .te-c')) { const t = c.querySelector(':scope > .te-t'); if (!t || !t.textContent.trim()) continue; vus++; const rc = c.getBoundingClientRect(), rt = t.getBoundingClientRect(), s = getComputedStyle(t), coupe = t.scrollWidth > t.clientWidth + 1; if (coupe) tronques++; if (rt.right > rc.right + 0.5 || rt.left < rc.left - 0.5 || (coupe && (s.overflowX !== 'hidden' || s.textOverflow !== 'ellipsis'))) hors.push((c.dataset.cle ?? 'en-tête') + ' · ' + (c.dataset.colonne ?? t.textContent.slice(0, 20))); } } } d.scrollTop = 0; d.scrollLeft = 0; return { vus, tronques, hors: [...new Set(hors)] }; })()`);
/** Traits des cellules du corps : verticaux (quadrillage) et cellules sans aucun trait. */
const traits = () => e.evaluate(`(() => { const b = [...document.querySelectorAll('.gr .te-l .te-c > .te-bords')].map((x) => getComputedStyle(x)); const l = (s, c) => parseFloat(s['border' + c + 'Width']) > 0; return { cases: b.length, verticaux: b.filter((s) => l(s, 'Left') || l(s, 'Right')).length, sansTrait: b.filter((s) => !l(s, 'Left') && !l(s, 'Right') && !l(s, 'Top') && !l(s, 'Bottom')).length }; })()`);
/** Couleur d'un jeton du thème, lue dans la grille. */
const jeton = (nom) => e.evaluate(`(() => { const t = document.createElement('div'); t.style.background = 'var(${nom})'; document.querySelector('.gr').append(t); const c = getComputedStyle(t).backgroundColor; t.remove(); return c; })()`);
const fond = (cle, colonne) => e.evaluate(`getComputedStyle(${cellule(cle, colonne)}).backgroundColor`);
const filtrer = async (filtre) => {
  await carteAffichage();
  await cliquer(`document.querySelector('[data-essai="carte-affichage"] .gr-filtre[data-filtre="${filtre}"]')`);
  await sleep(300);
  await fermerCartes();
  await sleep(500);
};
const etatFiltre = async (filtre) => {
  await carteAffichage();
  const etat = await e.evaluate(`document.querySelector('[data-essai="carte-affichage"] .gr-filtre[data-filtre="${filtre}"]').getAttribute("aria-pressed")`);
  await fermerCartes();
  return etat;
};
const pastilles = () => e.evaluate(`[...document.querySelectorAll('[data-essai="filtres-lignes"] .gr-filtre-actif')].map((p) => p.dataset.filtre).join(" ")`);
/** Lignes vues face aux lignes voulues : chacune présente, aucune autre hors de leurs lignes de synthèse (clé préfixe). */
const conformes = (vues, voulues) => {
  const manquent = voulues.filter((c) => !vues.includes(c)), autres = vues.filter((c) => !voulues.includes(c) && !voulues.some((v) => v.startsWith(c + ".")));
  return { ok: !manquent.length && !autres.length, detail: `${vues.length} lignes, ${voulues.length} voulues${manquent.length ? ` ; manquent ${manquent.slice(0, 3).join(", ")}` : ""}${autres.length ? ` ; en trop ${autres.slice(0, 3).join(", ")}` : ""}` };
};

async function lisibilite() {
  await ongletTableau("T_CAT");
  await eloigner();
  // 1. Vue lisible : aucun trait vertical, un filet sous chaque ligne ; vue fidèle : les seules bordures du classeur, des cellules sans aucun trait.
  const traitsLisible = await traits();
  await basculer("Vue fidèle");
  const traitsFidele = await traits();
  // 2. Aucun texte ne sort de sa cellule, dans les deux vues, sur tout le tableau.
  const debordFidele = await debords();
  await basculer("Vue fidèle");
  const debordLisible = await debords();
  constater("Point 1 : vue lisible sans quadrillage (aucun trait vertical), vue fidèle sans quadrillage (seules les bordures du classeur)", traitsLisible.cases > 0 && traitsLisible.verticaux === 0 && traitsFidele.sansTrait > 0, `lisible ${JSON.stringify(traitsLisible)} ; fidèle ${JSON.stringify(traitsFidele)}`);
  constater("Point 2 : aucun texte ne dépasse sa cellule (mesuré sur tout T_CAT), points de suspension sur les textes coupés, dans les deux vues", debordLisible.hors.length === 0 && debordFidele.hors.length === 0 && debordLisible.tronques > 0, `lisible ${debordLisible.vus} textes, ${debordLisible.tronques} coupés, ${debordLisible.hors.length} hors ; fidèle ${debordFidele.vus}, ${debordFidele.tronques} coupés, ${debordFidele.hors.length} hors${[...debordLisible.hors, ...debordFidele.hors].slice(0, 3).map((x) => ` ; ${x}`).join("")}`);
  await capture("50-lisible-T_CAT");

  // 3. Texte entier d'une cellule longue (sans écart) : au survol après un court délai, étendu sur place jusqu'à 480 px ; Espace sur la cellule active.
  const longue = await e.evaluate(`(async () => { const d = document.querySelector('.gr .te-defilement'); for (let h = 0; h <= d.scrollHeight; h += 300) { d.scrollTop = h; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); const c = [...document.querySelectorAll('.gr .te-l:not([aria-hidden]) .te-c[data-cle]:not(.gr-ecart):not(.te-figee)')].find((x) => { const t = x.querySelector(':scope > .te-t'); return t && t.scrollWidth > t.clientWidth + 20; }); if (c) { d.scrollTop = 0; return { cle: c.dataset.cle, colonne: c.dataset.colonne, texte: c.querySelector('.te-t').textContent }; } } d.scrollTop = 0; return null; })()`);
  if (!longue) throw new Error("T_CAT : aucune cellule longue sans écart pour le texte entier");
  await survoler(longue.cle, longue.colonne, false);
  await e.until(`!!${essaiDe("texte-entier")}`, 2000);
  await sleep(300);
  const entier = await e.evaluate(`(() => { const x = ${essaiDe("texte-entier")}, c = ${cellule(longue.cle, longue.colonne)}; if (!x) return null; const r = x.getBoundingClientRect(), rc = c.getBoundingClientRect(); return { texte: x.textContent, largeur: Math.round(r.width), cellule: Math.round(rc.width), haut: Math.round(r.top - rc.top), lignes: Math.round(r.height / parseFloat(getComputedStyle(x).lineHeight || "16")) }; })()`);
  await capture("51-texte-entier-survol");
  const sansCarte = await e.evaluate(`!${essaiDe("mini-carte")}`);
  await eloigner();
  const retracte = await e.until(`!${essaiDe("texte-entier")}`, 2000);
  if (!retracte) mesures.push(`Texte entier resté ouvert : sous le pointeur ${await e.evaluate("(() => { const x = document.elementFromPoint(800, 995); return x ? x.tagName + '.' + x.className + ' ' + (x.closest('.te-c')?.dataset.cle ?? '') : 'rien'; })()")}, ouvert sur ${await e.evaluate(`${essaiDe("texte-entier")}?.textContent.slice(0, 30) ?? ""`)}`);
  await cliquer(cellule(longue.cle, longue.colonne));
  await eloigner();
  await e.until(`!${essaiDe("texte-entier")}`, 2000);
  await toucher(" ");
  const parEspace = await e.until(`${essaiDe("texte-entier")}?.textContent ?? null`, 2000);
  await toucher(" ");
  const ferme = await e.until(`!${essaiDe("texte-entier")}`, 2000);
  constater("Point 3 : texte entier d'une cellule longue au survol (étendu sur place, 480 px au plus, plusieurs lignes au besoin), rétracté en partant ; Espace sur la cellule active l'ouvre et le referme", !!entier && entier.texte === longue.texte && entier.largeur > entier.cellule && entier.largeur <= Math.max(entier.cellule, 480) + 1 && Math.abs(entier.haut) <= 1 && sansCarte && retracte && parEspace === longue.texte && ferme, `${longue.cle} · ${longue.colonne} : ${entier ? `${entier.cellule} → ${entier.largeur} px, ${entier.lignes} ligne(s), décalage ${entier.haut} px, texte ${entier.texte === longue.texte ? "entier" : "différent"}` : "rien"} ; sans carte ${sansCarte}, rétracté ${retracte} ; Espace ${parEspace === longue.texte ? "ouvert" : parEspace ? "autre texte" : "rien"}, refermé ${ferme}`);

  // 4. Mini-carte : absente au survol seul, présente Ctrl tenu, elle suit le pointeur ; relâcher Ctrl la ferme, sauf pointeur dans la carte.
  await toucher("Escape");
  await survoler("atl-1", "Engagé", false);
  await sleep(500);
  const seul = await e.evaluate(`!!${essaiDe("mini-carte")}`);
  await ctrl(true);
  const tenu = await e.until(`!!${essaiDe("mini-carte")}`, 2000);
  const premiere = await carte();
  await capture("52-carte-ctrl-tenu");
  const voisine = await point(cellule("atl-1.1", "Engagé"));
  await e.mouse("mouseMoved", voisine.x, voisine.y, { modifiers: CTRL });
  await sleep(500);
  const suivie = await carte();
  await ctrl(false);
  const relachee = await e.until(`!${essaiDe("mini-carte")}`, 2000);
  await ctrl(true);
  await e.mouse("mouseMoved", voisine.x - 4, voisine.y, { modifiers: CTRL });
  await e.until(`!!${essaiDe("mini-carte")}`, 2000);
  await sleep(400);
  const dans = await point(essaiDe("mini-carte"));
  await e.mouse("mouseMoved", dans.x, dans.y, { modifiers: CTRL });
  await sleep(200);
  await ctrl(false);
  await sleep(400);
  const gardee = await e.evaluate(`!!${essaiDe("mini-carte")}`);
  await toucher("Escape");
  await eloigner();
  constater("Point 4 : mini-carte absente au survol seul, présente Ctrl tenu, elle suit le pointeur, fermée au relâché de Ctrl, gardée si le pointeur est dans la carte", !seul && tenu && !!premiere && !!suivie?.apres?.includes("704,6") && relachee && gardee, JSON.stringify({ survolSeul: seul, ctrlTenu: tenu, suivie: suivie?.apres ?? null, fermeeAuRelache: relachee, gardeeDansLaCarte: gardee }));

  // 5. Fonds de couleur francs : défavorable au jeton du thème ; ligne ajoutée au sien ; légende-filtre et « Couleurs des écarts » les retirent.
  const rouge = await jeton("--ecart-defavorable-fond"), vert = await jeton("--ecart-ajoutee-fond");
  const defavorable = await e.evaluate(`(() => { const c = document.querySelector('.gr .te-l:not([aria-hidden]) .te-c.gr-ecart.defavorable:not(.faible)'); return c ? { cle: c.dataset.cle, colonne: c.dataset.colonne } : null; })()`);
  if (!defavorable) throw new Error("T_CAT : aucune cellule défavorable significative rendue");
  await amener(defavorable.cle, defavorable.colonne);
  const fondRouge = await fond(defavorable.cle, defavorable.colonne);
  await carteAffichage();
  const comptes = await e.evaluate(`Object.fromEntries([...document.querySelectorAll('[data-essai="legende-filtre"] [data-categorie]')].map((l) => [l.dataset.categorie, l.querySelector('.gr-legende-compte').textContent.trim()]))`);
  await cliquer(`document.querySelector('[data-essai="legende-filtre"] [data-categorie="defavorable"] .gr-legende-couleur')`);
  await sleep(400);
  await capture("53-legende-sans-defavorables");
  const sansRouge = await fond(defavorable.cle, defavorable.colonne);
  const autresGardees = await e.evaluate(`document.querySelectorAll('.gr .te-c.gr-ecart.favorable, .gr .te-c.gr-ecart.neutre').length`);
  await cliquer(`document.querySelector('[data-essai="legende-filtre"] [data-categorie="defavorable"] .gr-legende-couleur')`);
  await sleep(300);
  await fermerCartes();
  await basculer("Couleurs des écarts");
  await sleep(400);
  const sansCouleurs = await e.evaluate(`document.querySelectorAll('.gr .te-c.gr-ecart').length`);
  await basculer("Couleurs des écarts");
  await sleep(400);
  await amener("atl-3.2.3", "CAT");
  const ajoutee = await e.evaluate(`(() => { const c = ${cellule("atl-3.2.3", "CAT")}; return { fond: getComputedStyle(c).backgroundColor, filet: !!c.closest('.te-l').querySelector('.gr-ligne.ajoutee') }; })()`);
  await amener("atl-2.2.3", "CAT");
  const supprimee = await e.evaluate(`(() => { const c = ${cellule("atl-2.2.3", "CAT")}; return { fond: getComputedStyle(c).backgroundColor, barre: getComputedStyle(c.querySelector('.te-t')).textDecorationLine }; })()`);
  await capture("54-ligne-supprimee");
  constater("Point 5 : fonds francs (défavorable et ligne ajoutée aux jetons du thème, supprimée barrée) ; légende-filtre avec comptes, une catégorie se masque seule ; « Couleurs des écarts » retire tous les fonds", fondRouge === rouge && sansRouge !== rouge && autresGardees > 0 && sansCouleurs === 0 && ajoutee.fond === vert && ajoutee.filet && supprimee.barre === "line-through" && comptes.ajoutee === "3" && comptes.supprimee === "2", `${defavorable.cle} · ${defavorable.colonne} ${fondRouge} (jeton ${rouge}) → masqué ${sansRouge} ; couleurs coupées : ${sansCouleurs} fond ; ajoutée ${ajoutee.fond} ; supprimée ${supprimee.barre} ; comptes ${JSON.stringify(comptes)}`);

  // 6 et 7. Filtres de lignes face à attendu.json (T_CAT 10 / 09), groupes dépliés : lignes voulues, leurs synthèses et rien d'autre.
  await niveauPlan(3);
  const tcat = attendu.comparaisons[0].tableaux[0];
  const ajoutees = tcat.lignes.ajoutees.map(cleDe), supprimees = tcat.lignes.supprimees.map(cleDe);
  const modifiees = [...new Set(tcat.cellules.map(cleDe))].filter((c) => !ajoutees.includes(c));
  const toutes = await lignesVues();
  await filtrer("modifiees");
  const vuesModifiees = await lignesRendues(), piedModifiees = await lignesVues(), pastilleModifiees = await pastilles();
  await capture("55-filtre-modifiees-T_CAT");
  const m = conformes(vuesModifiees, modifiees);
  constater("Points 6 et 7 : « Modifiées » sur T_CAT = lignes modifiées d'attendu.json et leurs synthèses ; elle réduit les lignes (le pied le dit), pastille au-dessus du tableau", m.ok && toutes === "toutes" && /sur/.test(piedModifiees) && pastilleModifiees === "modifiees", `${m.detail} ; pied ${piedModifiees} ; pastilles ${pastilleModifiees}`);
  await filtrer("modifiees");
  await filtrer("ajoutees");
  const a = conformes(await lignesRendues(), ajoutees);
  await filtrer("supprimees");
  const union = conformes(await lignesRendues(), [...ajoutees, ...supprimees]), pastillesUnion = await pastilles();
  await capture("56-filtres-ajoutees-supprimees");
  await filtrer("ajoutees");
  const s = conformes(await lignesRendues(), supprimees);
  const filtresGardes = await e.evaluate(`document.querySelector('[data-essai="pied-grille"]')?.innerText.replace(/\\s+/g, " ") ?? ""`);
  await cliquer(`[...document.querySelectorAll('[data-essai="filtres-lignes"] button')].find((b) => b.textContent.trim() === "Effacer")`);
  await sleep(600);
  const efface = { barre: await e.evaluate(`!!${essaiDe("filtres-lignes")}`), lignes: await lignesVues() };
  constater("Point 6 : « Ajoutées », « Supprimées » et leur combinaison conformes à attendu.json (synthèses gardées) ; pastilles des filtres actifs, « Effacer » les retire", a.ok && s.ok && union.ok && pastillesUnion === "ajoutees supprimees" && !efface.barre && efface.lignes === "toutes", `ajoutées ${a.detail} ; supprimées ${s.detail} ; les deux ${union.detail} (${pastillesUnion}) ; pied ${filtresGardes}`);

  // 8. Plan comme dans Excel : marge des lignes à gauche, plan des colonnes au-dessus des en-têtes, boutons de niveau dans le coin, 16 px par niveau.
  await e.evaluate("document.querySelector('.gr .te-defilement').scrollTo(0, 0); true");
  await sleep(300);
  const plan = await e.evaluate(`(() => { const p = document.querySelector('.gr .te-plan-case'), h = document.querySelector('.gr .te-entetes'), coin = p?.closest('.te-rangee')?.querySelector('.te-coin'); return { colonnes: !!p && p.getBoundingClientRect().bottom <= h.getBoundingClientRect().top + 1, hauteur: p ? Math.round(p.getBoundingClientRect().height) : 0, niveauxColonnes: document.querySelectorAll('.gr .te-plan-niveau.colonnes').length, niveauxLignes: document.querySelectorAll('.gr .te-plan-niveau.lignes').length, traitsLignes: document.querySelectorAll('.gr .te-plan-trait.lignes, .gr .te-plan-bouton.lignes').length, coin: !!coin?.querySelector('.te-plan-niveau'), zoom: getComputedStyle(document.querySelector('.gr .te')).getPropertyValue('--te-zoom').trim() }; })()`);
  await capture("57-plan-T_CAT");
  constater("Point 8 : plan des colonnes visible au-dessus des en-têtes sur T_CAT, boutons de niveau dans le coin, marge du plan des lignes à gauche, 16 px par niveau", plan.colonnes && plan.niveauxColonnes > 0 && plan.niveauxLignes > 0 && plan.traitsLignes > 0 && Math.abs(plan.hauteur - plan.niveauxColonnes * 16 * (Number(plan.zoom) || 1)) <= 1, JSON.stringify(plan));
  await niveauPlan(3);
}

/** Clic donné 120 ms après le retour Synthèse → Tableau : retenu pendant la transition, rejoué une seule fois ; la carte de la cellule est épinglée et déployée. */
async function rejeuApresSynthese() {
  await ongletTableau("T_CAT");
  await eloigner();
  await e.evaluate("document.querySelector('.gr .te-defilement').scrollTo(0, 0); true");
  await sleep(300);
  const p = await point(cellule("atl-1", "Engagé"));
  const versVue = async (libelle) => { await cliquer(`[...document.querySelectorAll('.rv-barre [role="radio"]')].find((x) => x.textContent.trim() === ${texte(libelle)})`); };
  await versVue("Synthèse");
  await exiger("vue Synthèse", `document.querySelector('[data-essai="page"]')`);
  await sleep(800);
  await e.evaluate(`window.__appuis = []; for (const t of ["pointerdown", "click"]) document.addEventListener(t, (ev) => { const c = ev.target instanceof Element ? ev.target.closest('.te-c[data-cle]') : null; if (c) window.__appuis.push(t + (ev.isTrusted ? "" : "*") + " " + c.dataset.cle); }, true); true`);
  await versVue("Tableau");
  // « cliquer » attend 120 ms après le relâché : l'appui suivant tombe 120 ms après le retour.
  await e.mouse("mousePressed", p.x, p.y, { buttons: 1 });
  await e.mouse("mouseReleased", p.x, p.y);
  await sleep(1200);
  const lu = await carte(), appuis = await e.evaluate("window.__appuis");
  await capture("58-clic-apres-synthese");
  constater("Clic 120 ms après le retour Synthèse → Tableau : un seul appui rejoué sur la cellule, carte épinglée et déployée", !!lu?.deployee && appuis.filter((x) => x.startsWith("click")).length === 1, `${appuis.join(", ")} ; carte ${lu ? (lu.deployee ? "déployée" : "compacte") : "absente"}`);
  await toucher("Escape");
  await e.until(`!${essaiDe("mini-carte")}`, 2500);
  // Cellule déplacée pendant la bascule (grille défilée de deux lignes entre l'appui et le relâché) : le rejeu vise la cellule relevée au moment de l'appui, non sa voisine venue sous le pointeur.
  await e.evaluate("document.querySelector('.gr .te-defilement').scrollTo(0, 0); true");
  await sleep(300);
  const q = await point(cellule("atl-1.2", "Engagé"));
  await versVue("Synthèse");
  await exiger("vue Synthèse", `document.querySelector('[data-essai="page"]')`);
  await sleep(800);
  await e.evaluate("window.__appuis = []; true");
  await versVue("Tableau");
  await e.mouse("mousePressed", q.x, q.y, { buttons: 1 });
  await e.evaluate("document.querySelector('.gr .te-defilement').scrollTop += 64; true");
  const dessous = await e.evaluate(`(() => { const c = document.elementFromPoint(${q.x}, ${q.y})?.closest('.te-c[data-cle]'); return c ? c.dataset.cle + " · " + c.dataset.colonne : null; })()`);
  await e.mouse("mouseReleased", q.x, q.y);
  await sleep(1200);
  const deplacee = await carte(), appuisDeplaces = await e.evaluate("window.__appuis");
  await capture("58b-clic-cellule-deplacee");
  constater("Clic pendant la bascule, cellule déplacée avant le rejeu : l'appui rejoué vise la cellule relevée au moment du geste (ATL-1.2 · Engagé), sa carte s'épingle", !!deplacee?.deployee && /· ATL-1\.2(?![.\d])/.test(deplacee.titre ?? "") && appuisDeplaces.includes("click* atl-1.2"), `${appuisDeplaces.join(", ")} ; sous le pointeur au relâché ${dessous ?? "rien"} ; carte ${deplacee?.titre ?? "absente"}`);
  await toucher("Escape");
  await e.until(`!${essaiDe("mini-carte")}`, 2500);
}

async function sautAutreTableau() {
  await ongletTableau("T_CAT");
  await eloigner();
  await e.evaluate(`window.__introuvable = []; new MutationObserver(() => { const t = document.body.textContent; if (t.includes("Ligne introuvable")) window.__introuvable.push(t.slice(t.indexOf("Ligne introuvable"), t.indexOf("Ligne introuvable") + 80)); }).observe(document.body, { subtree: true, childList: true, characterData: true }); true`);
  await e.evaluate("document.activeElement?.blur(); true");
  await toucher("k", CTRL);
  await exiger("palette ouverte", `document.activeElement?.getAttribute("role") === "combobox"`);
  await e.send("Input.insertText", { text: "T_Risques" });
  const option = `[...document.querySelectorAll('[data-essai="palette-commandes"] [role="option"]')].find((o) => o.dataset.id?.startsWith("ecart:") && o.textContent.includes("T_Risques"))`;
  await exiger("écart de T_Risques dans la palette", option, 4000);
  const visee = await e.evaluate(`${option}.dataset.id`);
  await e.click(option);
  const atteinte = await e.until(`(() => { const o = [...document.querySelectorAll('[role="tab"]')].find((x) => x.getAttribute("aria-selected") === "true"), p = document.querySelector('.gr .te-pulsation')?.closest('.te-c'); return o?.textContent.includes("T_Risques") && p ? p.dataset.cle + " · " + p.dataset.colonne : null; })()`, 5000);
  await sleep(800);
  const introuvable = await e.evaluate("window.__introuvable");
  await capture("59-saut-autre-tableau");
  constater("Saut vers un écart d'un autre tableau (palette, depuis T_CAT) : la cible attend son tableau, cellule atteinte et pulsée, aucun « Ligne introuvable »", !!atteinte && introuvable.length === 0, `${visee} → ${atteinte ?? "non atteinte"}${introuvable.length ? ` ; ${introuvable[0]}` : ""}`);
  await ongletTableau("T_CAT");
}

/** Commentaires de ligne : « Justifier » au survol d'une ligne ajoutée, carte de la ligne (état, nom, saisie), repère coché, comptes des justifiées ; « Commenter la ligne » au clic droit d'une ligne commune ; carte d'une ligne supprimée Ctrl tenu ; commentaire retrouvé dans le volet. */
async function commentairesDeLigne() {
  await ongletTableau("T_CAT");
  await eloigner();
  const marge = (cle) => `document.querySelector('.gr [data-numero="${cle}"]')`;
  await amener("atl-3.2.3", "Lot");
  await survoler("atl-3.2.3", "Lot", false);
  const bouton = await e.evaluate(`(() => { const b = ${marge("atl-3.2.3")}?.querySelector('[data-essai="justifier-ligne"]'); return b ? { opacite: getComputedStyle(b).opacity, texte: b.textContent } : null; })()`);
  await capture("60-justifier-au-survol");
  await cliquer(`${marge("atl-3.2.3")}.querySelector('[data-essai="justifier-ligne"]')`);
  await e.until(`document.activeElement?.closest('[data-essai="mini-carte"]') && document.activeElement.tagName === "TEXTAREA"`, 3000);
  const carteLigne = await e.evaluate(`(() => { const c = ${essaiDe("mini-carte")}; return c ? { tete: c.querySelector('.gr-carte-tete')?.innerText.replace(/\\s+/g, " ").trim(), etat: c.querySelector('[data-essai="carte-etat"]')?.title ?? null, saisie: !!c.querySelector('textarea'), deployee: !!c.dataset.deployee } : null; })()`);
  await e.send("Input.insertText", { text: "Lot de maintenance ajouté par l'avenant 3" });
  await toucher("Enter", CTRL);
  await sleep(900);
  await capture("61-carte-ligne-justifiee");
  await toucher("Escape");
  await e.until(`!${essaiDe("mini-carte")}`, 2500);
  await eloigner();
  const repere = await e.evaluate(`(() => { const r = ${marge("atl-3.2.3")}?.querySelector('[data-essai="repere-ligne"]'); return r ? { justifiee: r.classList.contains('justifiee'), coche: !!r.querySelector('svg'), justifier: !!${marge("atl-3.2.3")}.querySelector('[data-essai="justifier-ligne"]') } : null; })()`);
  await carteAffichage();
  const comptes = await e.evaluate(`({ filtre: document.querySelector('[data-essai="carte-affichage"] .gr-filtre[data-filtre="ajoutees"] [data-essai="justifiees"]')?.innerText.trim() ?? null, legende: document.querySelector('[data-essai="legende-filtre"] [data-categorie="ajoutee"] [data-essai="justifiees"]')?.innerText.trim() ?? null })`);
  await capture("62-affichage-justifiees");
  await fermerCartes();
  constater("Ligne ajoutée : « Justifier » au survol de la ligne, carte de la ligne (état nommé par ses versions, nom, saisie) ; commentaire posé : repère coché dans la marge, « Justifier » retiré, 1 justifiée dans le filtre « Ajoutées » et la légende", bouton?.opacite === "1" && !!carteLigne?.deployee && carteLigne.saisie && /Ligne/.test(carteLigne.tete ?? "") && /Ajoutée dans Octobre 2026/.test(carteLigne.etat ?? "") && repere?.justifiee && repere.coche && !repere.justifier && comptes.filtre === "1" && comptes.legende === "1", JSON.stringify({ bouton, carte: carteLigne, repere, comptes }));

  // Ligne commune : « Commenter la ligne » au clic droit d'une cellule, repère dans la marge.
  await amener("atl-1.1", "Lot");
  await clicDroit(cellule("atl-1.1", "Lot"));
  const entrees = await e.evaluate(`[...document.querySelectorAll(".menu-element")].map((x) => x.innerText.trim().split("\\n")[0])`);
  await e.click(parTexte(".menu-element", "Commenter la ligne"));
  await e.until(`document.activeElement?.closest('[data-essai="mini-carte"]') && document.activeElement.tagName === "TEXTAREA"`, 3000);
  const etatCommune = await e.evaluate(`${essaiDe("mini-carte")}?.querySelector('[data-essai="carte-etat"]')?.title ?? null`);
  await e.send("Input.insertText", { text: "Lot suivi de près" });
  await toucher("Enter", CTRL);
  await sleep(700);
  await toucher("Escape");
  await e.until(`!${essaiDe("mini-carte")}`, 2500);
  const repereCommune = await e.evaluate(`!!${marge("atl-1.1")}?.querySelector('[data-essai="repere-ligne"]')`);
  constater("Ligne commune : « Commenter la ligne » au clic droit d'une cellule, carte de la ligne, repère dans la marge une fois commentée", entrees.includes("Commenter la ligne") && /présente dans/.test(etatCommune ?? "") && repereCommune, `menu ${entrees.slice(0, 6).join(" | ")} ; ${etatCommune} ; repère ${repereCommune}`);

  // Ligne supprimée, Ctrl tenu sur une de ses cellules : la carte de la ligne.
  await survoler("atl-2.2.3", "Lot");
  const supprimee = await e.evaluate(`(() => { const c = ${essaiDe("mini-carte")}; return c ? { tete: c.querySelector('.gr-carte-tete')?.innerText.replace(/\\s+/g, " ").trim(), etat: c.querySelector('[data-essai="carte-etat"]')?.title ?? null } : null; })()`);
  await capture("63-carte-ligne-supprimee-ctrl");
  await eloigner();
  constater("Ligne supprimée, Ctrl tenu : carte de la ligne, « Supprimée depuis Septembre 2026 »", /Ligne/.test(supprimee?.tete ?? "") && /Supprimée depuis Septembre 2026/.test(supprimee?.etat ?? ""), JSON.stringify(supprimee));

  // Volet : le commentaire de la ligne ajoutée y est repris, justifié ; celui de la ligne commune n'y figure pas (le volet ne liste que les écarts et les lignes ajoutées ou supprimées).
  await ouvrirVolet();
  // Liste du volet virtualisée : parcourue de haut en bas.
  const volet = await e.evaluate(`(async () => { const z = document.querySelector('.vl-zone'), vus = new Map(); for (let h = 0; h <= z.scrollHeight; h += 200) { z.scrollTop = h; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); for (const x of document.querySelectorAll('[data-essai="ecart-volet"]')) if (x.dataset.colonne === "") vus.set(x.dataset.cle, { statut: x.dataset.statut, texte: x.innerText.includes("avenant 3") }); } z.scrollTop = 0; return { ajoutee: vus.get("atl-3.2.3") ?? null, commune: vus.has("atl-1.1"), lignes: [...vus.keys()].join(" ") }; })()`);
  await capture("64-volet-commentaire-ligne");
  constater("Volet : le commentaire de la ligne ajoutée posé dans la grille y est repris, justifié", volet.ajoutee?.statut === "justifie" && volet.ajoutee.texte, JSON.stringify(volet));
  mesures.push(`Volet : commentaire d'une ligne commune ${volet.commune ? "repris" : "absent (le volet ne liste que les écarts et les lignes ajoutées ou supprimées)"}`);
  await toucher("Escape");
}

/** Historique replié de la carte épinglée : ouvert au besoin (versions ◀ ▶, passages modifiés, courbe). */
const historiqueOuvert = async () => {
  if (!(await e.evaluate(`${essaiDe("mini-carte")}?.querySelector('[data-essai="carte-historique"]')?.getAttribute("aria-expanded") === "false"`))) return;
  await cliquer(`${essaiDe("mini-carte")}.querySelector('[data-essai="carte-historique"]')`);
  await sleep(450);
};

async function carteCompacte() {
  await ongletTableau("T_Risques");
  await eloigner();
  const geometrie = () => e.evaluate(`(() => { const c = ${essaiDe("mini-carte")}; if (!c) return null; const b = c.closest('.bulle') ?? c, r = b.getBoundingClientRect(), t = (n) => c.querySelector('[data-essai="' + n + '"]')?.innerText.replace(/\\s+/g, " ").trim() ?? null; return { hauteur: Math.round(r.height), largeur: Math.round(r.width), defileX: c.scrollWidth > c.clientWidth + 1 || b.scrollWidth > b.clientWidth + 1, titre: t("carte-titre"), evolution: t("carte-evolution"), hauteurTitre: Math.round(c.querySelector('[data-essai="carte-titre"]').getBoundingClientRect().height), hauteurEvolution: Math.round(c.querySelector('[data-essai="carte-evolution"]').getBoundingClientRect().height), champ: !!c.querySelector('textarea'), historique: c.querySelector('[data-essai="carte-historique"]')?.getAttribute("aria-expanded") ?? null }; })()`);
  const marge = `document.querySelector('.gr [data-numero="r-011"]')`;
  await amener("r-011", "Libellé");
  await cliquer(`${marge}.querySelector('.gr-ligne')`);
  await exiger("carte de R-011", essaiDe("mini-carte"), 3000);
  await sleep(700);
  const r011 = await geometrie();
  await capture("70-sombre-carte-R-011");
  await e.evaluate(`document.documentElement.dataset.habillage = "clair"`);
  await sleep(400);
  await capture("71-clair-carte-R-011");
  await e.evaluate(`document.documentElement.dataset.habillage = "sombre"`);
  constater("Carte compacte de R-011 (ligne supprimée) : pivot et description en titre, « Ligne » dessous, évolution sur une ligne, champ d'une ligne, historique replié, 320 px sans barre horizontale, 200 px de haut au plus (334 avant)", !!r011 && /^R-011 · Variation du taux de change USD\s+Ligne$/.test(r011.titre ?? "") && /R-011.*—.*Ligne supprimée/.test(r011.evolution ?? "") && r011.hauteurTitre <= 28 && r011.hauteurEvolution <= 28 && r011.champ && r011.historique === "false" && r011.largeur <= 320 && !r011.defileX && r011.hauteur <= 200, JSON.stringify(r011));
  // Drapeau puis coche en haut de la carte ; le repère de la marge les suit.
  await cliquer(`${essaiDe("mini-carte")}.querySelector('[data-essai="carte-suivi"]')`);
  await sleep(400);
  const drapeau = await e.evaluate(`({ bouton: ${essaiDe("mini-carte")}.querySelector('[data-essai="carte-suivi"]').getAttribute("aria-pressed"), repere: ${marge}.querySelector('[data-essai="repere-ligne"]')?.className ?? "" })`);
  await cliquer(`${essaiDe("mini-carte")}.querySelector('[data-essai="carte-accepter"]')`);
  await sleep(400);
  const coche = await e.evaluate(`({ bouton: ${essaiDe("mini-carte")}.querySelector('[data-essai="carte-accepter"]').className, repere: ${marge}.querySelector('[data-essai="repere-ligne"]')?.className ?? "" })`);
  await capture("72-carte-R-011-drapeau-coche");
  await toucher("Escape");
  await e.until(`!${essaiDe("mini-carte")}`, 2500);
  constater("Drapeau « à suivre » et coche « Accepter » en haut de la carte : bascules posées sans texte, repère de la marge en drapeau, vert une fois acceptée", drapeau.bouton === "true" && /suivie/.test(drapeau.repere) && /justifie/.test(coche.bouton) && /suivie/.test(coche.repere) && /justifiee/.test(coche.repere), JSON.stringify({ drapeau, coche }));
  // Menu du clic droit d'une cellule en écart : « Accepter » et « À suivre » (drapeau), cochés selon l'état.
  await amener("r-003", "Statut");
  await clicDroit(cellule("r-003", "Statut"));
  const entrees = await e.evaluate(`[...document.querySelectorAll(".menu-element")].map((x) => x.innerText.trim().split("\\n")[0])`);
  await e.click(parTexte(".menu-element", "À suivre"));
  await sleep(500);
  const suivie = await e.evaluate(`${cellule("r-003", "Statut")}?.querySelector('.gr-bulle')?.className ?? ""`);
  await clicDroit(cellule("r-003", "Statut"));
  const cochee = await e.evaluate(`${parTexte(".menu-element", "À suivre")}?.getAttribute("aria-checked")`);
  await e.click(parTexte(".menu-element", "Accepter"));
  await sleep(500);
  const acceptee = await e.evaluate(`${cellule("r-003", "Statut")}?.querySelector('.gr-bulle')?.className ?? ""`);
  constater("Menu d'une cellule en écart : « Accepter » et « À suivre » ; le drapeau se pose sur la cellule, l'entrée se coche, « Accepter » justifie sans texte", entrees.includes("Accepter") && entrees.includes("À suivre") && !entrees.some((x) => /Marquer/.test(x)) && /suivie/.test(suivie) && cochee === "true" && /justifiee/.test(acceptee), `menu ${entrees.slice(0, 5).join(" | ")} ; ${suivie} ; cochée ${cochee} ; ${acceptee}`);
  // Survol Ctrl : les deux premières lignes seulement (titre, évolution), sans champ.
  await survoler("r-005", "Probabilité");
  const survol = await geometrie();
  await capture("73-sombre-carte-survol-ctrl");
  await eloigner();
  constater("Survol Ctrl : carte réduite au titre et à l'évolution, sans champ ni historique, 320 px", !!survol && !survol.champ && survol.historique === null && survol.largeur <= 320 && !survol.defileX && survol.hauteur <= 100, JSON.stringify(survol));
  await ongletTableau("T_CAT");
}

const mesurer = async (geste, condition) => {
  await e.evaluate(`window.__geste = null; for (const t of ["pointerdown", "keydown"]) window.addEventListener(t, () => { window.__geste ??= performance.now(); }, { capture: true, once: true }); true`);
  await geste();
  // Délai de garde côté Node : une page qui ne peint plus rend -1 au lieu de laisser le scénario sans fin.
  const garde = setTimeout(() => {}, 9000);
  const ms = await Promise.race([e.evaluate(`new Promise((fin) => { const debut = performance.now(); const tour = () => { if (${condition}) requestAnimationFrame(() => fin(Math.round(performance.now() - (window.__geste ?? debut)))); else if (performance.now() - debut > 5000) fin(-1); else requestAnimationFrame(tour); }; tour(); })`), sleep(8000).then(() => -2)]);
  clearTimeout(garde);
  if (ms === -2) await capture(`echec-page-figee-${constats.length}`);
  return ms;
};

/** Réponse aux gestes de la grille (constat 19) : version comparée (Alt+← et Alt+→), tri, filtre ; l'en-tête, le libellé ou le pied répondent avant le recalcul. */
async function reactivite() {
  await ongletTableau("T_CAT");
  await eloigner();
  await e.evaluate("document.querySelector('.gr .te-defilement').focus(); true");
  const gauche = await mesurer(() => toucher("ArrowLeft", ALT), `document.querySelector('[data-essai="versions"] span')?.innerText.includes("Août")`);
  await sleep(900);
  await e.evaluate("document.querySelector('.gr .te-defilement').focus(); true");
  const droite = await mesurer(() => toucher("ArrowRight", ALT), `document.querySelector('[data-essai="versions"] span')?.innerText.includes("Septembre")`);
  await sleep(900);
  await e.evaluate(`document.querySelector('.gr [data-entete^="CAT"]').scrollIntoView({ inline: "center", block: "nearest" }); true`);
  await clicDroit(`document.querySelector('.gr [data-entete^="CAT"]')`);
  await exiger("menu de CAT", `!!${parTexte(".menu-element", "Trier par ordre décroissant")}`);
  const tri = await mesurer(() => e.click(parTexte(".menu-element", "Trier par ordre décroissant")), `document.querySelector('.gr [data-entete^="CAT"]')?.getAttribute("aria-sort") === "descending"`);
  await sleep(900);
  await amener("atl-1.1", "Statut");
  await clicDroit(cellule("atl-1.1", "Statut"));
  await exiger("menu de la cellule", `!!${parTexte(".menu-element", "Filtrer sur")}`);
  const filtre = await mesurer(() => e.click(parTexte(".menu-element", "Filtrer sur")), `!!document.querySelector('[data-essai="lignes-reduites"]')`);
  await sleep(900);
  mesures.push(`Réponse aux gestes, de l'appui à l'image : Alt+← ${gauche} ms, Alt+→ ${droite} ms, tri ${tri} ms, filtre ${filtre} ms`);
  constater("Réponse aux gestes en moins de 100 ms : version comparée (Alt+←, Alt+→), tri, filtre", [gauche, droite, tri, filtre].every((ms) => ms >= 0 && ms < 100), `Alt+← ${gauche} ms, Alt+→ ${droite} ms, tri ${tri} ms, filtre ${filtre} ms`);
  await carteAffichage();
  await cliquer(parTexte('[data-essai="carte-affichage"] button', "Effacer tri et filtres"));
  await sleep(300);
  await fermerCartes();
  await sleep(600);
}

/** Changement d'onglet (constat 15) : le nouveau tableau entre en fondu, aucune image sans tableau ni tableau invisible. */
async function fonduOnglet() {
  await ongletTableau("T_Risques");
  await eloigner();
  // Opacités posées sur le tableau qui entre (nœud ajouté, puis style), et une image par tour d'affichage : tableau présent ou non.
  await e.evaluate(`window.__fondu = { opacites: [], images: [] }; (() => { const noter = (n) => { if (n instanceof HTMLElement && n.classList.contains("gr-entree") && n.style.opacity !== "") window.__fondu.opacites.push(Number(n.style.opacity)); }; new MutationObserver((ms) => { for (const m of ms) { if (m.type === "attributes") noter(m.target); else m.addedNodes.forEach((x) => { noter(x); if (x instanceof HTMLElement) x.querySelectorAll(".gr-entree").forEach(noter); }); } }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["style"] }); const t0 = performance.now(); const tour = () => { const g = document.querySelector(".gr-entree"); window.__fondu.images.push([Math.round(performance.now() - t0), !!g && !!document.querySelector(".gr .te-l"), g ? g.getAnimations().length : 0]); if (performance.now() - t0 < 1400) requestAnimationFrame(tour); }; requestAnimationFrame(tour); })(); true`);
  const reponse = await mesurer(() => e.click(parTexte('[role="tab"]', "T_CAT")), `${parTexte('[role="tab"]', "T_CAT")}?.getAttribute("aria-selected") === "true"`);
  await sleep(1500);
  const { opacites, images } = await e.evaluate("window.__fondu");
  const vides = images.filter(([, present]) => !present).length, animees = images.filter(([, , a]) => a > 0).length;
  mesures.push(`Changement d'onglet : onglet choisi ${reponse} ms après le clic ; opacités du tableau entrant ${opacites.join(" → ")}`);
  constater("Changement d'onglet : le nouveau tableau entre en fondu (opacité de départ partielle, puis 1), aucune image sans tableau", opacites.length >= 2 && opacites[0] > 0.3 && opacites[0] < 0.95 && opacites.at(-1) === 1 && vides === 0, `opacités ${opacites.join(" → ")} ; ${images.length} images, ${animees} avec animation, ${vides} sans tableau ; onglet choisi en ${reponse} ms`);
  await film.trois("15-onglet-fondu", async () => { await e.click(parTexte('[role="tab"]', "T_Risques")); }, { milieu: 160, duree: 1000 });
  await ongletTableau("T_CAT");
}

/** Carte épinglée haute dans une fenêtre basse (constat 31) : elle se pose sous la barre de la revue, jamais dessus ; au-delà, elle défile. */
async function carteSousBarre() {
  await e.send("Emulation.setDeviceMetricsOverride", { width: 1600, height: 560, deviceScaleFactor: 1, mobile: false });
  await sleep(600);
  await amener("atl-3.1.1", "CAT");
  await e.evaluate(`${cellule("atl-3.1.1", "CAT")}.scrollIntoView({ block: "end", behavior: "instant" }); true`);
  await sleep(500);
  await cliquer(cellule("atl-3.1.1", "CAT"));
  await e.until(`!!${essaiDe("mini-carte")}?.dataset.deployee`, 2000);
  await sleep(700);
  const position = await e.evaluate(`(() => { const c = ${essaiDe("mini-carte")}, b = c.closest('.bulle') ?? c; return { haut: Math.round(b.getBoundingClientRect().top), barre: Math.round(document.querySelector('[data-essai="barre-revue"]').getBoundingClientRect().bottom), hauteur: Math.round(b.getBoundingClientRect().height), defile: c.scrollHeight > c.clientHeight }; })()`);
  await capture("12b-carte-haute-sous-barre");
  constater("Carte épinglée haute dans une fenêtre de 560 px : posée sous la barre de la revue, son contenu défile", position.haut >= position.barre, JSON.stringify(position));
  await toucher("Escape");
  await e.until(`!${essaiDe("mini-carte")}`, 2500);
  await e.send("Emulation.clearDeviceMetricsOverride");
  await sleep(600);
}

async function verifier() {
  // Marques face à attendu.json, 10 contre 09, pour T_CAT et T_Risques ; groupes dépliés au niveau 3 pour tout voir.
  for (const [k, nom] of [[0, "T_CAT"], [1, "T_Risques"]]) {
    await ongletTableau(nom);
    if (k === 0) await niveauPlan(3);
    const t = attendu.comparaisons[0].tableaux[k], lu = await releve();
    const attendues = t.cellules.map((c) => `${cleDe(c)}|${c.colonne}`).sort(), lues = lu.cellules.sort();
    const manquent = attendues.filter((x) => !lues.includes(x)), enTrop = lues.filter((x) => !attendues.includes(x));
    constater(`${nom} 10 / 09 : cellules marquées = cellules modifiées d'attendu.json`, !manquent.length && !enTrop.length, `${lues.length}/${attendues.length}${manquent.length ? ` ; manquent ${manquent.slice(0, 3).join(", ")}` : ""}${enTrop.length ? ` ; en trop ${enTrop.slice(0, 3).join(", ")}` : ""}`);
    const ajoutees = t.lignes.ajoutees.map(cleDe).sort().join(", "), supprimees = t.lignes.supprimees.map(cleDe).sort().join(", ");
    constater(`${nom} : lignes ajoutées et supprimées marquées en place`, lu.ajoutees.sort().join(", ") === ajoutees && lu.supprimees.sort().join(", ") === supprimees, `ajoutées ${lu.ajoutees.join(", ")} ; supprimées ${lu.supprimees.join(", ")}`);
  }
  // Grille revenue en haut par le relevé : les premières lignes se rendent à l'image suivante.
  await sleep(300);
  const supprimeeEnPlace = await e.evaluate(`(() => { const r = [...document.querySelectorAll('.te-l[data-r]')].sort((a, b) => a.dataset.r - b.dataset.r).map((l) => l.querySelector('[data-numero]')?.dataset.numero); return r.join(" "); })()`);
  constater("T_Risques : ligne supprimée R-002 grisée à sa place (après R-001)", /r-001 r-002/.test(supprimeeEnPlace), supprimeeEnPlace.split(" ").slice(0, 4).join(" "));

  // Mini-carte de chaque type : compacte au survol Ctrl (titre, évolution, écart), déployée au clic (champ, repères ; passages modifiés dans l'historique).
  const cas =[[0, "T_CAT", (c) => c.cle[0] === "ATL-3.1.1" && c.colonne === "CAT", "nombre", /k€/], [0, "T_CAT", (c) => c.type === "date", "date", /j/], [0, "T_CAT", (c) => c.type === "texteLong" && c.cas === "modifie", "texte long", /./], [1, "T_Risques", (c) => c.type === "categorie", "catégorie", /→/], [2, "T_Provisions", (c) => c.cas === "erreurApparue", "erreur", /./], [3, "T_Chronique", (c) => c.type === "taux" && c.cas === "modifie", "taux", /pt/], [3, "T_Chronique", (c) => c.type === "duree" && c.cas === "modifie", "durée", /h|min/]];
  for (const [k, nom, filtre, type, motif] of cas) {
    const c = attendu.comparaisons[0].tableaux[k].cellules.find(filtre);
    await ongletTableau(nom);
    await survoler(cleDe(c), c.colonne);
    const compacte = await carte();
    await capture(`10-carte-${type.replace(" ", "-")}-compacte`);
    await cliquer(cellule(cleDe(c), c.colonne));
    await e.until(`!!${essaiDe("mini-carte")}?.dataset.deployee`, 2000);
    await sleep(500);
    await historiqueOuvert();
    const lu = await carte();
    await capture(`10-carte-${type.replace(" ", "-")}-deployee`);
    const propre = compacte && !compacte.deployee && compacte.largeur <= 320 && !compacte.defileX && !lu?.defileX && !compacte.saisie && compacte.avant && compacte.apres && motif.test(compacte.ecart ?? "") && lu?.deployee && lu.saisie && (type !== "texte long" || !!lu.diff) && (type !== "erreur" || /Erreur/.test(lu.pastilles)) && (type !== "durée" || (/neutre/.test(compacte.ecart) && !/sans jugement\s*$/.test(compacte.ecart)));
    constater(`Mini-carte, ${type} (${c.cle.join(" ")} · ${c.colonne}) : compacte au survol, déployée au clic`, !!propre, lu ? `${compacte?.avant} → ${compacte?.apres} ; ${compacte?.ecart}${lu.diff ? ` ; diff « ${lu.diff.slice(0, 40)}… »` : ""}${lu.pastilles ? ` ; ${lu.pastilles.replace(/\\n/g, " ")}` : ""}` : "pas de carte");
    await toucher("Escape");
    await e.until(`!${essaiDe("mini-carte")}`, 2500);
    await eloigner();
  }

  // En-tête sans marque au repos ; son survol ouvre la bulle de l'écart du total et de son origine. Cellule survolée : flèche et teinte.
  await ongletTableau("T_CAT");
  await e.evaluate("document.querySelector('.gr .te-defilement').scrollLeft = 0; true");
  await sleep(300);
  const enteteCat = await point(`document.querySelector('.gr [data-total="CAT"]')`);
  await e.mouse("mouseMoved", enteteCat.x - 10, enteteCat.y);
  const origine = await e.until(`document.querySelector('[data-essai="origine-total"]')?.innerText ?? null`, 3000);
  await sleep(300);
  await capture("10c-total-origine");
  constater("Survol de l'en-tête CAT : bulle de l'écart du total, origine dite, insécable avant « : »", /ligne de total d'Excel|somme des lignes/.test(origine ?? "") && /Origine\u00a0:/.test(origine ?? ""), origine ?? "pas de bulle");
  await eloigner();
  await survoler("atl-1", "Engagé");
  const survolee = await e.evaluate(`(() => { const c = ${cellule("atl-1", "Engagé")}, i = c.querySelector('.gr-marque > .icone'); return { fleche: !!i && getComputedStyle(i).display !== 'none', teinte: getComputedStyle(c).backgroundColor !== 'rgba(0, 0, 0, 0)' }; })()`);
  await capture("10d-cellule-survolee");
  constater("Cellule survolée : flèche de tendance et teinte paraissent", survolee.fleche && survolee.teinte, JSON.stringify(survolee));
  await eloigner();

  // Glissement de la carte d'une cellule à la voisine du dessous (la carte se pose à droite de sa cellule).
  await ongletTableau("T_CAT");
  await survoler("atl-1", "Engagé");
  const voisine = await point(cellule("atl-1.1", "Engagé"));
  await film.trois("11-carte-glisse", async () => { await e.mouse("mouseMoved", voisine.x, voisine.y - 6, { modifiers: CTRL }); await e.mouse("mouseMoved", voisine.x, voisine.y, { modifiers: CTRL }); }, { milieu: 90, duree: 800 });
  constater("Mini-carte : elle glisse vers la cellule voisine sans se refermer", (await carte())?.apres?.includes("704,6"), (await carte())?.apres ?? "");
  await eloigner();

  await eloigner();
  await amener("atl-2.1.1", "CAT");
  await sleep(400);
  const vise = await point(cellule("atl-2.1.1", "CAT"));
  await e.mouse("mouseMoved", vise.x, vise.y);
  await sleep(30);
  await e.mouse("mousePressed", vise.x, vise.y, { buttons: 1 });
  await e.mouse("mouseReleased", vise.x, vise.y);
  await sleep(700);
  const rapide = await carte();
  await capture("12c-clic-rapide-carte-deployee");
  constater("Clic 30 ms après l'arrivée du pointeur : carte épinglée et déployée, non remplacée par la carte de survol", !!rapide?.deployee && !!rapide.saisie, rapide ? `déployée ${rapide.deployee}, saisie ${rapide.saisie}` : "pas de carte");
  await toucher("Escape");
  await e.until(`!${essaiDe("mini-carte")}`, 2500);

  // Versions dans la carte épinglée : ◀ vers août, courbe miniature des valeurs.
  await eloigner();
  await amener("atl-3.1.1", "CAT");
  await cliquer(cellule("atl-3.1.1", "CAT"));
  await exiger("carte épinglée par le clic", essaiDe("mini-carte"));
  await e.mouse("mouseMoved", 5, 990);
  await sleep(500);
  constater("Mini-carte épinglée : elle reste ouverte quand la souris s'éloigne", !!(await carte()));
  await historiqueOuvert();
  const sept = await carte();
  await cliquer(`${essaiDe("mini-carte")}.querySelector('[aria-label="Version précédente"]')`);
  await sleep(400);
  const aout = await carte();
  await capture("12-carte-versions");
  constater("Flèches de version : la carte passe à août, valeur et écart suivent ; courbe miniature", aout?.version?.includes("Août 2026") && aout.avant !== sept?.avant && aout.courbe, `${sept?.version} ${sept?.avant} → ${aout?.version} ${aout?.avant} ; courbe ${aout?.courbe}`);
  await cliquer(`${essaiDe("mini-carte")}.querySelector('[aria-label="Version suivante"]')`);

  // Commentaire saisi dans la carte, Ctrl+Entrée, retrouvé dans la revue.
  // La carte épinglée grandit en ressort : le champ se clique une fois posé.
  await sleep(450);
  await cliquer(`${essaiDe("mini-carte")}.querySelector('textarea')`);
  await e.send("Input.insertText", { text: "Avenant n°2 : réservoir ajouté" });
  await toucher("Enter");
  await sleep(300);
  await capture("13-carte-commentaire-coche");
  await sleep(900);
  const signature = await e.evaluate(`${essaiDe("mini-carte")}?.querySelector('.gr-saisie-auteur')?.innerText ?? ""`);
  constater("Commentaire enregistré par Entrée : justifié par son texte (coche verte en haut de la carte), repère sur la cellule, carte en mise à jour, signé sans « Auteur non renseigné »", (await e.evaluate(`!!${cellule("atl-3.1.1", "CAT")}?.querySelector('.gr-bulle.justifiee')`)) && (await e.evaluate(`!!${essaiDe("mini-carte")}?.querySelector('[data-essai="carte-accepter"].justifie') && ${essaiDe("mini-carte")}.querySelector('[data-essai="enregistrer-commentaire"]').getAttribute("aria-label").includes("Mettre à jour")`)) && !!signature && !/non renseigné/.test(signature), signature);
  await toucher("Escape");
  await sleep(300);
  await carteSousBarre();

  // Texte tapé sans enregistrer : posé quand la carte se ferme par un clic ailleurs, avec « Annuler » ; posé aussi au changement de version dans la carte ; Échap l'abandonne, « Annuler » le rend.
  const message = (morceau) => e.evaluate(`[...document.querySelectorAll(".message")].some((m) => m.textContent.includes(${texte(morceau)}) && m.textContent.includes("Annuler"))`);
  const bulle = (cle, colonne) => e.evaluate(`!!${cellule(cle, colonne)}?.querySelector('.gr-bulle')`);
  await amener("atl-1", "Engagé");
  await cliquer(cellule("atl-1", "Engagé"));
  await exiger("carte épinglée sur ATL-1 · Engagé", essaiDe("mini-carte"));
  // La carte épinglée grandit en ressort : le champ se clique une fois posé.
  await sleep(450);
  await cliquer(`${essaiDe("mini-carte")}.querySelector('textarea')`);
  await e.send("Input.insertText", { text: "Engagement du lot 1 revu" });
  await cliquer(cellule("atl-1", "Lot"));
  await e.until(`!${essaiDe("mini-carte")}`, 2500);
  await sleep(400);
  await capture("13b-saisie-gardee");
  const gardee = (await bulle("atl-1", "Engagé")) && (await message("en quittant la carte"));
  constater("Texte tapé puis clic ailleurs : commentaire posé, message « Annuler »", gardee, `repère ${await bulle("atl-1", "Engagé")} ; message ${await message("en quittant la carte")}`);
  await cliquer(parTexte(".message .message-action", "Annuler"));
  await sleep(500);
  constater("« Annuler » du message : le commentaire posé en quittant est défait", !(await bulle("atl-1", "Engagé")));
  await cliquer(cellule("atl-1", "Engagé"));
  await exiger("carte rouverte", essaiDe("mini-carte"));
  // La carte épinglée grandit en ressort : le champ se clique une fois posé.
  await sleep(450);
  await cliquer(`${essaiDe("mini-carte")}.querySelector('textarea')`);
  await e.send("Input.insertText", { text: "Texte abandonné par Échap" });
  await toucher("Escape");
  await e.until(`!${essaiDe("mini-carte")}`, 2500);
  await sleep(300);
  const abandon = !(await bulle("atl-1", "Engagé")) && (await message("Saisie abandonnée"));
  await capture("13c-saisie-abandonnee");
  await cliquer(parTexte(".message .message-action", "Annuler"));
  await exiger("carte rendue avec la saisie", `${essaiDe("mini-carte")}?.querySelector('textarea')?.value === "Texte abandonné par Échap"`, 3000);
  constater("Échap : frappe abandonnée, rien de posé ; « Annuler » rouvre la carte avec le texte", abandon, await e.evaluate(`${essaiDe("mini-carte")}?.querySelector('textarea')?.value ?? ""`));
  await historiqueOuvert();
  await cliquer(`${essaiDe("mini-carte")}.querySelector('[aria-label="Version précédente"]')`);
  await sleep(600);
  const parVersion = (await message("en quittant la carte")) && (await carte())?.version?.includes("Août 2026");
  await cliquer(`${essaiDe("mini-carte")}.querySelector('[aria-label="Version suivante"]')`);
  await sleep(400);
  const relu = await e.evaluate(`${essaiDe("mini-carte")}?.querySelector('textarea')?.value ?? ""`);
  constater("Texte tapé puis ◀ : posé face à septembre, retrouvé en revenant (statut posé par l'état)", parVersion && relu === "Texte abandonné par Échap" && (await bulle("atl-1", "Engagé")), `${relu} ; ${await e.evaluate(`${essaiDe("mini-carte")}?.querySelector('.gr-saisie-auteur')?.innerText ?? ""`)}`);
  await toucher("Escape");
  await e.until(`!${essaiDe("mini-carte")}`, 2500);

  // Clic droit sur une cellule sans écart : « Ajouter un commentaire ».
  await amener("atl-1", "Lot");
  await clicDroit(cellule("atl-1", "Lot"));
  await capture("14-menu-cellule");
  const entrees = await e.evaluate(`[...document.querySelectorAll('.menu .menu-libelle')].map((x) => x.innerText)`);
  const sansIcone = await e.evaluate(`[...document.querySelectorAll('.menu .menu-element')].filter((x) => !x.querySelector('svg')).map((x) => x.innerText.split("\\n")[0])`);
  constater("Clic droit sur une cellule sans écart : commentaire, une seule copie, historique, entrées du tableur, une icône par entrée", ["Ajouter un commentaire", "Copier", "Voir l'historique", "Trier par ordre croissant"].every((x) => entrees.includes(x)) && !entrees.includes("Copier la valeur") && entrees.filter((x) => x === "Copier").length === 1 && !sansIcone.length, `${entrees.join(" | ")}${sansIcone.length ? ` ; sans icône : ${sansIcone.join(", ")}` : ""}`);
  await cliquer(parTexte(".menu-element", "Ajouter un commentaire"));
  await exiger("carte en saisie", `document.activeElement?.tagName === "TEXTAREA"`);
  await e.send("Input.insertText", { text: "Libellé conforme au marché" });
  await toucher("Enter", CTRL);
  await sleep(900);
  constater("Commentaire d'une cellule sans écart posé par le clic droit", (await e.evaluate(`!!${cellule("atl-1", "Lot")}?.querySelector('.gr-bulle')`)));
  await toucher("Escape");
  await sleep(300);

  // Sens favorable : CAT en baisse favorable, indice de qualité en baisse défavorable ; sens inversé, la couleur suit ; seuil.
  const lecture = (cle, colonne) => e.evaluate(`(() => { const c = ${cellule(cle, colonne)}; return c ? ["favorable", "defavorable", "neutre"].find((t) => c.classList.contains(t)) + (c.classList.contains("faible") ? " faible" : "") : null; })()`);
  await amener("atl-2.1.1", "CAT");
  const avant = await lecture("atl-2.1.1", "CAT");
  const t3 = attendu.comparaisons[0].tableaux[3].cellules.find((c) => c.type === "taux" && c.cas === "modifie");
  await ongletTableau("T_Chronique");
  await amener(cleDe(t3), t3.colonne);
  const qualite = await lecture(cleDe(t3), t3.colonne);
  constater("Sens favorable : CAT en baisse favorable, indice de qualité en baisse défavorable", avant === "favorable" && qualite === "defavorable", `CAT ${avant} ; qualité ${qualite}`);
  await ongletTableau("T_CAT");
  await clicDroit(`document.querySelector('[data-entete="CAT"]')`);
  await cliquer(parTexte(".menu-element", "Réglages de la colonne"));
  await exiger("réglages de CAT", essaiDe("reglages-colonne"));
  await sleep(400);
  await capture("15-reglages-colonne");
  const exemple = await e.evaluate(`${essaiDe("exemple-sens")}.innerText`);
  await cliquer(`[...${essaiDe("reglages-colonne")}.querySelectorAll('[role=radio]')].find((b) => b.innerText.includes("Hausse"))`);
  await sleep(700);
  await amener("atl-2.1.1", "CAT");
  const inverse = await lecture("atl-2.1.1", "CAT");
  constater("Sens inversé dans les réglages : la couleur suit", inverse === "defavorable", `${exemple} → ${inverse}`);
  await cliquer(`[...${essaiDe("reglages-colonne")}.querySelectorAll('[role=radio]')].find((b) => b.innerText.includes("Baisse"))`);
  await cliquer(`[...${essaiDe("reglages-colonne")}.querySelectorAll('.champ')].find((c) => c.innerText.includes("Seuil en valeur")).querySelector("input")`);
  await e.send("Input.insertText", { text: "30" });
  await toucher("Tab");
  await sleep(800);
  const sous = await lecture("atl-2.1.1", "CAT"), dessus = await lecture("atl-3.1.1", "CAT");
  constater("Seuil de 30 k€ posé : écart de −12,3 atténué, écart de +38 gardé", sous === "favorable faible" && dessus === "defavorable", `${sous} ; ${dessus}`);
  await toucher("Escape");
  await sleep(400);
  // La séance de réglage (sens hausse, sens baisse, seuil tapé) est un seul pas d'annulation.
  await e.evaluate("document.activeElement.blur(); true");
  await toucher("z", CTRL);
  await sleep(800);
  const defaite = await lecture("atl-2.1.1", "CAT");
  // Le pas d'avant la séance est le commentaire de ATL-1 · Lot : un second Ctrl+Z le défait, preuve qu'il n'y avait qu'un pas pour la séance.
  await toucher("z", CTRL);
  await sleep(800);
  await amener("atl-1", "Lot");
  const sansCommentaire = !(await bulle("atl-1", "Lot"));
  await e.evaluate("document.activeElement.blur(); true");
  await toucher("y", CTRL);
  await toucher("y", CTRL);
  await sleep(900);
  const commentaireRendu = await bulle("atl-1", "Lot");
  await amener("atl-2.1.1", "CAT");
  const refaite = await lecture("atl-2.1.1", "CAT");
  constater("Réglages : un Ctrl+Z défait toute la séance (sens deux fois, seuil tapé), le suivant le commentaire d'avant ; Ctrl+Y refait", defaite === "favorable" && sansCommentaire && refaite === "favorable faible" && commentaireRendu, `${defaite} ; commentaire défait ${sansCommentaire}, rendu ${commentaireRendu} ; ${refaite}`);
}

const active = () => e.evaluate("(() => { const id = document.querySelector('.gr .te-defilement').getAttribute('aria-activedescendant'); const c = id && document.getElementById(id); return c ? c.dataset.cle + ' · ' + c.dataset.colonne : null; })()");

async function clavierEtCaptures() {
  // Souris hors de la grille : une carte de survol ne s'ouvre pas sous le curseur pendant le parcours au clavier.
  await eloigner();
  // Parcours au clavier seul : cellule active, F7, carte épinglée, ← dans la carte, Échap, C, Alt+← et Alt+→, Ctrl+F.
  await ongletTableau("T_CAT");
  await e.evaluate("document.querySelector('.gr .te-defilement').focus()");
  await toucher("Home", CTRL);
  await toucher("ArrowDown");
  await toucher("ArrowRight");
  constater("Clavier : flèches, cellule active", (await active()) === "atl-1.1 · Lot", await active());
  await toucher("F7");
  await exiger("F7 : carte épinglée sur l'écart suivant", essaiDe("mini-carte"));
  await sleep(500);
  const f7 = await active();
  constater("Clavier : F7 atteint l'écart suivant et épingle sa carte, focus dans la carte", f7 === "atl-1.1 · Engagé" && (await e.evaluate(`document.activeElement === ${essaiDe("mini-carte")}`)), f7);
  await toucher("ArrowLeft");
  await sleep(300);
  constater("Clavier : ← dans la carte passe à la version précédente", (await carte())?.version?.includes("Août 2026"));
  await toucher("Escape");
  // La carte s'efface en 90 ms ; elle quitte le DOM quand sa courbe a fini sa propre sortie.
  await e.until(`!${essaiDe("mini-carte")}`, 2500);
  constater("Clavier : Échap ferme la carte, focus rendu à la grille", !(await e.evaluate(`!!${essaiDe("mini-carte")}`)) && (await e.evaluate("document.activeElement.classList.contains('te-defilement')")), await e.evaluate(`(${essaiDe("mini-carte")} ? "carte ouverte" : "carte fermée") + " ; focus " + document.activeElement.className`));
  await toucher("F7", MAJ);
  await sleep(500);
  constater("Clavier : Maj+F7 revient à l'écart précédent", (await active()) !== f7, await active());
  await toucher("Escape");
  await sleep(300);
  await toucher("c");
  await exiger("C : carte en saisie", `document.activeElement?.tagName === "TEXTAREA"`);
  await e.send("Input.insertText", { text: "Saisi au clavier" });
  await toucher("Enter", CTRL);
  await sleep(600);
  await toucher("Escape");
  await sleep(300);
  constater("Clavier : C ouvre la saisie, Ctrl+Entrée enregistre, Échap rend la grille", await e.evaluate("!!document.querySelector('.gr .te-c.te-active .gr-bulle') && document.activeElement.classList.contains('te-defilement')"));
  await film.trois("16-version-change", () => toucher("ArrowLeft", ALT), { milieu: 150, duree: 1100 });
  constater("Clavier : Alt+← affiche la version précédente, la grille suit sans se recharger", (await versionAffichee()) === "Août 2026" && (await e.evaluate("!!document.querySelector('.gr .te-l')")), await versionAffichee());
  await capture("17-sombre-face-aout");
  await e.evaluate("document.querySelector('.gr .te-defilement').focus()");
  await toucher("ArrowRight", ALT);
  await sleep(600);
  constater("Clavier : Alt+→ revient à septembre", (await versionAffichee()) === "Septembre 2026");
  await toucher("f", CTRL);
  await sleep(500);
  constater("Clavier : Ctrl+F donne le focus à la recherche de la grille", await e.evaluate(`document.activeElement === document.querySelector('[data-essai="recherche-grille"] input')`));
  await e.send("Input.insertText", { text: "fondations" });
  await sleep(500);
  await capture("18-recherche");
  await toucher("Escape");
  await sleep(500);
  constater("Recherche : Échap vide le champ et rend la loupe", await e.evaluate(`!!${essaiDe("loupe")} && !document.querySelector('[data-essai="recherche-grille"] input')`));

  // À la demande : loupe déployée au clic, cartes « Affichage » et « Annoter » nées de leur bouton, barre d'état d'une sélection dans le pied.
  await e.click(essaiDe("loupe"));
  await exiger("champ de recherche déployé", `document.querySelector('[data-essai="recherche-grille"] input') === document.activeElement`);
  await e.send("Input.insertText", { text: "Hugo" });
  await sleep(700);
  const deployee = await e.evaluate(`({ largeur: Math.round(document.querySelector('.gr-recherche-champ').getBoundingClientRect().width), compte: document.querySelector('.gr-compte')?.innerText ?? "" })`);
  await capture("34-demande-recherche");
  constater("Loupe : le champ se déploie au clic, compte et suivant / précédent dans le champ", deployee.largeur >= 200 && /sur/.test(deployee.compte), JSON.stringify(deployee));
  await toucher("Escape");
  await sleep(400);
  await carteAffichage();
  const affichage = await e.evaluate(`(() => { const c = ${essaiDe("carte-affichage")}; return { bascules: [...c.querySelectorAll('.bascule-texte')].map((b) => b.innerText.replace(/ \\(.*/, "")), niveaux: c.querySelectorAll('.gr-niveau').length, effacer: c.innerText.includes("Effacer tri et filtres"), filtres: [...c.querySelectorAll(".gr-filtre[data-filtre]")].map((b) => b.dataset.filtre), legende: c.querySelectorAll('[data-essai="legende-filtre"] [data-categorie]').length }; })()`);
  await capture("35-demande-affichage");
  constater("Carte « Affichage » : filtres de lignes, couleurs et légende-filtre, bascules, niveaux du plan, effacer tri et filtres", affichage.filtres.join(" ") === "modifiees ajoutees supprimees nonRapprochees" && affichage.legende === 5 && ["Couleurs des écarts", "Vue fidèle à Excel", "Repères d'Excel", "Annotations"].every((b) => affichage.bascules.includes(b)) && affichage.niveaux >= 3 && affichage.effacer, JSON.stringify(affichage));
  await fermerCartes();
  await e.click(essaiDe("outil-annoter"));
  await exiger("carte « Annoter »", essaiDe("carte-annoter"));
  await sleep(300);
  await capture("36-demande-annoter");
  const outilsAnnoter = await e.evaluate(`[...document.querySelectorAll('[data-essai="carte-annoter"] [data-outil]')].map((b) => b.dataset.outil).join(",")`);
  await cliquer(`document.querySelector('[data-essai="carte-annoter"] [data-outil="rectangle"]')`);
  const fermee = await e.until(`!${essaiDe("carte-annoter")}`, 2000);
  await e.click(essaiDe("outil-annoter"));
  await exiger("carte « Annoter » rouverte", essaiDe("carte-annoter"));
  const choisi = await e.evaluate(`document.querySelector('[data-essai="carte-annoter"] [data-outil="rectangle"]').getAttribute("aria-pressed")`);
  constater("Carte « Annoter » : quatre outils ; l'outil choisi ferme la carte et reste actif", outilsAnnoter === "texte,rectangle,ellipse,fleche" && fermee && choisi === "true", `${outilsAnnoter} ; fermée ${fermee} ; rectangle ${choisi}`);
  await cliquer(`document.querySelector('[data-essai="carte-annoter"] [data-outil="rectangle"]')`);
  await e.until(`!${essaiDe("carte-annoter")}`, 2000);
  await amener("atl-1.2.1", "Budget initial");
  await cliquer(cellule("atl-1.2.1", "Budget initial"));
  await cliquer(cellule("atl-1.2.2", "Coût validé"), MAJ);
  await sleep(500);
  const stats = await e.evaluate(`document.querySelector('[data-essai="stats-selection"]')?.innerText.replace(/\\s+/g, " ") ?? ""`);
  await capture("37-demande-barre-etat");
  await cliquer(cellule("atl-1.2.1", "Budget initial"));
  await sleep(500);
  const seule = await e.evaluate(`!!document.querySelector('[data-essai="stats-selection"]')`);
  constater("Pied : somme, moyenne et nombre d'une sélection de plusieurs cellules, rien pour une seule", /Somme/.test(stats) && /Nombre\s:\s4/.test(stats) && !seule, stats);
  await toucher("Escape");
  await sleep(300);

  // Cible venue du volet : la grille atteint la cellule, loin dans le tableau, et la fait pulser.
  await e.evaluate("document.querySelector('.gr .te-defilement').scrollTop = 0");
  await ouvrirVolet();
  await e.click(`[...document.querySelectorAll('[data-essai="ecart-volet"]')].at(-1)`);
  const cible = await e.until("(() => { const p = document.querySelector('.gr .te-pulsation'); return p ? p.closest('.te-c').dataset.cle + ' · ' + p.closest('.te-c').dataset.colonne : null; })()", 4000);
  constater("Cible posée par le volet : cellule atteinte, rendue et pulsée", !!cible, cible ?? "");
  await capture("19-cible-volet");

  // Captures : sombre, clair, vue fidèle, mini-carte.
  await e.evaluate("document.querySelector('.gr .te-defilement').scrollTop = 0");
  await eloigner();
  await e.until(`!${essaiDe("mini-carte")}`, 2500);
  await basculer("Vue fidèle");
  await sleep(400);
  constater("Vue fidèle posée depuis la carte « Affichage »", await e.evaluate("!!document.querySelector('.gr .te[data-fidele]')"), await e.evaluate(`${essaiDe("mini-carte")} ? "carte ouverte" : ""`));
  await capture("24-sombre-fidele");
  await e.evaluate(`document.documentElement.dataset.habillage = "clair"`);
  await sleep(600);
  await capture("23-clair-fidele");
  await basculer("Vue fidèle");
  await sleep(300);
  await capture("22-clair-revue");
  await e.evaluate(`document.documentElement.dataset.habillage = "sombre"`);
  await survoler("atl-3.1.1", "CAT");
  await capture("20-sombre-carte");
  await e.evaluate(`document.documentElement.dataset.habillage = "clair"`);
  await sleep(500);
  await capture("21-clair-carte");
  await e.evaluate(`document.documentElement.dataset.habillage = "sombre"`);
  await eloigner();
  await ongletTableau("T_Risques");
  const lignesAvant = await lignesVues();
  await filtrer("modifiees");
  await capture("25-sombre-modifiees");
  const lignesApres = await lignesVues();
  const sansSupprimees = await e.evaluate("document.querySelectorAll('.gr .te-l[data-ton=\"supprimee\"]:not([aria-hidden])').length");
  constater("T_Risques, « Modifiées » : lignes sans écart et lignes supprimées retirées ; le pied dit les lignes réduites", lignesAvant === "toutes" && /sur/.test(lignesApres) && sansSupprimees === 0, `${lignesAvant} → ${lignesApres} ; supprimées affichées ${sansSupprimees}`);
  await filtrer("modifiees");

  await ongletTableau("T_CAT");
  await basculer("Repères d'Excel");
  await amener("atl-1.2", "Lot");
  await cliquer(cellule("atl-1.2", "Lot"));
  await eloigner();
  for (const [mode, poser] of [["sombre", `document.documentElement.dataset.habillage = "sombre"`], ["clair", `document.documentElement.dataset.habillage = "clair"`], ["fidèle", `document.documentElement.dataset.habillage = "sombre"`]]) {
    await e.evaluate(`${poser}; true`);
    if (mode === "fidèle") await basculer("Vue fidèle");
    await sleep(600);
    await e.evaluate("document.querySelector('.gr .te-defilement').scrollLeft = 420; true");
    await sleep(500);
    const lues = await e.evaluate(`(() => { const cases = [...document.querySelectorAll('.gr .te-corps .te-l:not([aria-hidden]) > :is(.te-marge, .te-num, .te-c.te-figee), .gr .te-lettre, .gr .te-coin')].filter((x) => x.offsetWidth > 0); return { cases: cases.length, choisies: document.querySelectorAll('.gr .te-num-sel').length, transparentes: cases.filter((x) => /rgba\\(.*, 0(\\.\\d+)?\\)$/.test(getComputedStyle(x).backgroundColor)).map((x) => x.className.split(' ').slice(0, 3).join('.') + ' ' + getComputedStyle(x).backgroundColor).slice(0, 3) }; })()`);
    await capture(`33-marge-defilee-${mode === "fidèle" ? "fidele" : mode}`);
    constater(`Défilée à l'horizontale, ${mode}, ligne choisie : marge, lettres et colonnes figées opaques`, lues.choisies > 0 && !lues.transparentes.length, `${lues.cases} cases, ${lues.choisies} numéro choisi${lues.transparentes.length ? ` ; transparentes : ${lues.transparentes.join(" ; ")}` : ""}`);
  }
  await basculer("Vue fidèle");
  await basculer("Repères d'Excel");
  await e.evaluate("document.querySelector('.gr .te-defilement').scrollLeft = 0; true");
  await sleep(400);

  // Habillage clair dans l'application construite : grille, marques, mini-carte, commentaire, réglages, menu.
  await e.evaluate(`document.documentElement.dataset.habillage = "clair"`);
  await ongletTableau("T_CAT");
  await capture("26-clair-revue-T_CAT");
  await survoler("atl-2.2.1", "Date de fin prévue");
  const clair = await carte();
  await capture("27-clair-carte-date");
  constater("Clair : mini-carte d'une date", !!clair?.ecart?.includes("j"), clair?.ecart ?? "pas de carte");
  await cliquer(cellule("atl-2.2.1", "Date de fin prévue"));
  // La carte épinglée grandit en ressort : le champ se clique une fois posé.
  await sleep(450);
  await cliquer(`${essaiDe("mini-carte")}.querySelector('textarea')`);
  await e.send("Input.insertText", { text: "Glissement accepté par le client" });
  await toucher("Enter", CTRL);
  await sleep(900);
  constater("Clair : commentaire enregistré, repère sur la cellule", await e.evaluate(`!!${cellule("atl-2.2.1", "Date de fin prévue")}?.querySelector('.gr-bulle')`));
  await toucher("Escape");
  await e.until(`!${essaiDe("mini-carte")}`, 2500);
  await eloigner();
  await clicDroit(`document.querySelector('[data-entete="Date de fin prévue"]')`);
  await capture("28-clair-menu-entete");
  await cliquer(parTexte(".menu-element", "Réglages de la colonne"));
  await exiger("réglages en clair", essaiDe("reglages-colonne"));
  await sleep(500);
  await capture("29-clair-reglages-date");
  constater("Clair : réglages d'une date (unité, jours ouvrés, exemple du sens)", await e.evaluate(`${essaiDe("reglages-colonne")}.innerText.includes("Jours ouvrés")`));
  await toucher("Escape");
  await sleep(400);
  await e.evaluate(`document.documentElement.dataset.habillage = "sombre"`);
  await sleep(500);
}

await rm(essai, { recursive: true, force: true });
await rm(captures, { recursive: true, force: true });
await mkdir(`${essai}\\Suivi ATLAS`, { recursive: true });
await mkdir(`${essai}\\Volume`, { recursive: true });
await mkdir(captures, { recursive: true });
for (const [mois, nom] of Object.entries(NOMS)) {
  await copyFile(`${projet}\\essais\\jeu-essai\\${nom}`, `${essai}\\Suivi ATLAS\\${nom}`);
  await utimes(`${essai}\\Suivi ATLAS\\${nom}`, new Date(DATES[mois]), new Date(DATES[mois]));
}
for (const nom of ["Volume A.xlsx", "Volume B.xlsx"]) await copyFile(`${projet}\\essais\\jeu-essai\\Volume\\${nom}`, `${essai}\\Volume\\${nom}`);
for (const d of [dossierVue, telechargements]) {
  await rm(d, { recursive: true, force: true });
  await mkdir(d, { recursive: true });
}
for (const mois of ["09", "10"]) {
  await copyFile(`${projet}\\essais\\jeu-essai\\${NOMS[mois]}`, `${dossierVue}\\${NOMS[mois]}`);
  await utimes(`${dossierVue}\\${NOMS[mois]}`, new Date(DATES[mois]), new Date(DATES[mois]));
}
await mkdir(`${atelier}\\dist\\Exemple`, { recursive: true });
for (const nom of Object.values(NOMS)) await copyFile(`${projet}\\essais\\jeu-essai\\${nom}`, `${atelier}\\dist\\Exemple\\${nom}`);
await mkdir(`${atelier}\\dist\\Exemple\\Démonstration`, { recursive: true });
for (const nom of Object.values(NOMS)) await copyFile(`${projet}\\essais\\jeu-essai\\Démonstration\\${nom}`, `${atelier}\\dist\\Exemple\\Démonstration\\${nom}`);

/* ───────── 1. Revue 10 contre 09 et 08 : T_CAT, T_Risques, T_Provisions, T_Chronique ───────── */
await demarrer();
try {
  await ouvrirDossier(`${essai}\\Suivi ATLAS`);
  await e.click(option('[data-essai="classeurs"]', NOMS["10"]));
  await exiger("nouvelle revue proposée", essaiDe("nouvelle-revue"));
  await e.click(essaiDe("nouvelle-revue"));
  await exiger("montage", etape("tableau"));
  await transition();
  await e.click(option('[data-essai="tableaux-principal"]', "T_CAT"));
  await suivant("version");
  await e.click(option('[data-essai="classeurs-compares"]', NOMS["09"]));
  await exiger("T_CAT repris", `${essaiDe("tableau-repris")}?.textContent.includes("T_CAT")`);
  await suivant("colonnes");
  await choisirDansListe(`document.querySelector('[data-essai="correspondance"] [data-colonne="Pilote du lot"] .liste-declencheur')`, "Responsable");
  await suivant("pivot");
  await e.click(essaiDe("etape-suivante"));
  await exiger("écran de revue et grille", `document.querySelector('.rv-barre') && document.querySelector('.gr .te-l')`);
  await sleep(800);
  await ajouterTableau("T_Risques", "TableauRisques");
  await ajouterTableau("T_Provisions", null);
  await ajouterTableau("T_Chronique", null);
  await menuVersions("Ajouter une version comparée…");
  await exiger("montage d'une version", etape("version"));
  await transition();
  await e.click(option('[data-essai="classeurs-compares"]', NOMS["08"]));
  await exiger("tableaux de 08 lus", `${essaiDe("tableau-repris")} || ${essaiDe("tableaux-compares")}`);
  await e.click(parTexte('[role="radio"]', "T_Risques · Août 2026"));
  await exiger("T_Risques en 08 : liste", essaiDe("tableaux-compares"));
  await e.click(option('[data-essai="tableaux-compares"]', "TableauRisques"));
  await suivant("colonnes");
  await choisirDansListe(`document.querySelector('[data-essai="correspondance"] [data-colonne="Pilote du lot"] .liste-declencheur')`, "Responsable");
  await e.click(essaiDe("etape-suivante"));
  await exiger("version 08 ajoutée", `${essaiDe("versions")}?.dataset.versions.includes("Août 2026")`);
  await ongletTableau("T_CAT");
  await menuVersions("Face à Septembre 2026");
  await sleep(800);
  // Écran au repos en sombre puis en clair, vue lisible puis fidèle (première ligne, part de la largeur, marques, fonds d'Excel).
  const sombre = await auRepos("01-sombre-repos-T_CAT");
  await basculer("Vue fidèle");
  const sombreFidele = await auRepos("03-sombre-fidele-T_CAT");
  await basculer("Vue fidèle");
  await e.evaluate(`document.documentElement.dataset.habillage = "clair"`);
  const clair = await auRepos("02-clair-repos-T_CAT");
  await basculer("Vue fidèle");
  const clairFidele = await auRepos("04-clair-fidele-T_CAT");
  await basculer("Vue fidèle");
  await e.evaluate(`document.documentElement.dataset.habillage = "sombre"`);
  await sleep(500);
  mesures.push(`Au repos (T_CAT, 1600 × 1000) : tableau à ${sombre.haut} px du haut, première ligne de la feuille à ${sombre.ligne1} px ${sombre.largeur} % de la largeur ; ${sombre.coins} coins, ${sombre.fleches} flèche visible`);
  constater("Au repos : plus de barre de grille, de barre d'état ni de compte de lignes, outils (loupe, Affichage, Annoter) dans la barre de la coque", sombre.barres === 0 && sombre.outils === 3 && !sombre.compte, JSON.stringify({ barres: sombre.barres, outils: sombre.outils, compteDeLignes: sombre.compte }));
  constater("Au repos : première ligne du tableau à 60 px du haut au plus, tableau sur 95 % de la largeur au moins", sombre.ligne1 <= 60 && sombre.largeur >= 95, `tableau à ${sombre.haut} px, première ligne à ${sombre.ligne1} px, ${sombre.largeur} %`);
  constater("Au repos, vue lisible par défaut : repères d'Excel masqués, plan des colonnes au-dessus des en-têtes, écarts en fonds de couleur sans coin ni flèche, en-têtes sans marque (sans pendant excepté)", sombre.lettres === 0 && sombre.planColonnes && sombre.coins === 0 && sombre.fonds > 0 && sombre.fleches === 0 && sombre.marquesEntete === 0, JSON.stringify({ lettres: sombre.lettres, planColonnes: sombre.planColonnes, coins: sombre.coins, fonds: sombre.fonds, fleches: sombre.fleches, entetes: sombre.marquesEntete }));
  constater("Vue fidèle : coins pleins sur les écarts", sombreFidele.coins > 0, `${sombreFidele.coins} coins`);
  const EXCEL = "131,204,235";
  constater("Vue lisible : fonds d'Excel ignorés en sombre et en clair ; « Vue fidèle » rend Excel tel quel dans les deux habillages (ATL-1 · Code WBS)", sombre.fond !== EXCEL && sombre.clarte < 35 && clair.fond !== EXCEL && clair.clarte > 80 && sombreFidele.fond === EXCEL && clairFidele.fond === EXCEL, `sombre ${sombre.fond} → fidèle ${sombreFidele.fond} ; clair ${clair.fond} → fidèle ${clairFidele.fond}`);
  await lisibilite();
  await rejeuApresSynthese();
  await sautAutreTableau();
  await commentairesDeLigne();
  await carteCompacte();
  await reactivite();
  await fonduOnglet();
  await verifier();
  await clavierEtCaptures();
  // Mouvement réduit : la carte paraît en fondu, sans échelle ni glissement.
  await e.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await eloigner();
  await survoler("atl-3.1.1", "CAT");
  await capture("30-reduit-carte");
  constater("Mouvement réduit : mini-carte sans transformation", await e.evaluate(`getComputedStyle(document.querySelector('.bulle')).transform === "none"`), await e.evaluate(`getComputedStyle(document.querySelector('.bulle')).transform`));
  await e.send("Emulation.setEmulatedMedia", { features: [] });
} finally {
  await arreter();
}

/* ───────── 2. Vue de tableur gardée dans la revue : repères masqués par préférence, tri, filtre, colonne masquée, colonnes figées ; enregistrée, rouverte ; page figée ───────── */
const vueGrille = () => e.evaluate(`(() => { const h = (n) => document.querySelector('.gr [data-entete^="' + n + '"]'); return { tri: h("CAT")?.getAttribute("aria-sort") ?? null, lignes: document.querySelector('[data-essai="lignes-reduites"]')?.innerText ?? "toutes", filtre: !!h("Statut")?.classList.contains("te-entete-active"), marge: h("Marge")?.offsetWidth ?? -1, figee: !!h("Pilote du lot")?.classList.contains("te-figee") }; })()`);
const fichierRecu = async (filtre) => {
  for (let i = 0; i < 150; i++) {
    const nom = (await readdir(telechargements)).find((n) => filtre(n) && !n.endsWith(".crdownload"));
    if (nom) { await sleep(300); return nom; }
    await sleep(150);
  }
  return null;
};
const menuEntete = async (colonne, libelle) => {
  await e.evaluate(`document.querySelector('.gr [data-entete^="${colonne}"]').scrollIntoView({ inline: "center", block: "nearest" }); true`);
  await sleep(200);
  await clicDroit(`document.querySelector('.gr [data-entete^="${colonne}"]')`);
  await exiger(`menu de ${colonne}`, `!!${parTexte(".menu-element", libelle)}`);
  await cliquer(parTexte(".menu-element", libelle));
  await sleep(800);
};
let vueAvant = null;
await demarrer();
try {
  await e.downloads(telechargements);
  await ouvrirDossier(dossierVue);
  await e.click(option('[data-essai="classeurs"]', NOMS["10"]));
  await exiger("nouvelle revue proposée", essaiDe("nouvelle-revue"));
  await e.click(essaiDe("nouvelle-revue"));
  await exiger("montage", etape("tableau"));
  await transition();
  await e.click(option('[data-essai="tableaux-principal"]', "T_CAT"));
  await suivant("version");
  await e.click(option('[data-essai="classeurs-compares"]', NOMS["09"]));
  await exiger("T_CAT repris", `${essaiDe("tableau-repris")}?.textContent.includes("T_CAT")`);
  await suivant("colonnes");
  await choisirDansListe(`document.querySelector('[data-essai="correspondance"] [data-colonne="Pilote du lot"] .liste-declencheur')`, "Responsable");
  await suivant("pivot");
  await e.click(essaiDe("etape-suivante"));
  await exiger("écran de revue et grille", `document.querySelector('.rv-barre') && document.querySelector('.gr .te-l')`);
  await sleep(1000);
  const reperes = await e.evaluate(`({ lettres: [...document.querySelectorAll('.gr .te-lettre')].filter((x) => x.textContent.trim()).length, numeros: [...document.querySelectorAll('.gr .te-num')].filter((x) => /\\d/.test(x.textContent)).length })`);
  await capture("40-reperes-masques-par-defaut");
  constater("Repères d'Excel masqués par défaut (préférence « grille.reperes » absente)", reperes.lettres === 0 && reperes.numeros === 0 && (await e.evaluate(`localStorage.getItem("comparateur-excel.grille.reperes")`)) === null, JSON.stringify(reperes));
  await basculer("Repères d'Excel");
  await sleep(300);
  constater("« Repères d'Excel » de la carte « Affichage » : lettres et numéros rendus, préférence écrite", (await e.evaluate(`[...document.querySelectorAll('.gr .te-lettre')].some((x) => x.textContent.trim() === "A")`)) && (await e.evaluate(`localStorage.getItem("comparateur-excel.grille.reperes")`)) === "true");

  // Tri, filtre, colonne masquée, colonnes figées : chacun un pas d'annulation, gardés dans la revue.
  await menuEntete("CAT", "Trier par ordre décroissant");
  await amener("atl-1.1", "Statut");
  await clicDroit(cellule("atl-1.1", "Statut"));
  await exiger("menu de la cellule", `!!${parTexte(".menu-element", "Filtrer sur")}`);
  await cliquer(parTexte(".menu-element", "Filtrer sur"));
  await sleep(800);
  await menuEntete("Marge", "Masquer la colonne");
  await menuEntete("Pilote du lot", "Figer jusqu'ici");
  vueAvant = await vueGrille();
  await capture("41-vue-preparee");
  await e.evaluate("document.activeElement.blur(); true");
  await toucher("z", CTRL);
  await sleep(700);
  const defait = await vueGrille();
  await toucher("z", CTRL);
  await sleep(700);
  const defait2 = await vueGrille();
  await toucher("y", CTRL);
  await toucher("y", CTRL);
  await sleep(800);
  const refait = await vueGrille();
  constater("Ctrl+Z défait un geste à la fois (figer, puis masquer), Ctrl+Y les refait", !defait.figee && defait.marge === 0 && defait2.marge > 0 && defait2.filtre && JSON.stringify(refait) === JSON.stringify(vueAvant), `${JSON.stringify(vueAvant)} → ${JSON.stringify(defait)} → ${JSON.stringify(defait2)} → ${JSON.stringify(refait)}`);
  constater("Vue préparée : tri décroissant sur CAT, filtre sur Statut, Marge masquée, figée jusqu'à « Pilote du lot »", vueAvant.tri === "descending" && vueAvant.filtre && vueAvant.marge === 0 && vueAvant.figee, JSON.stringify(vueAvant));

  // Enregistrement sans droit d'écriture : classeur complété téléchargé, replacé dans le dossier.
  await e.evaluate("document.activeElement.blur(); true");
  await toucher("s", CTRL);
  await exiger("replis proposés", essaiDe("replis"));
  await e.click(essaiDe("telecharger-classeur"));
  const recu = await fichierRecu((n) => n === NOMS["10"]);
  constater("Revue enregistrée : classeur complété téléchargé", !!recu, recu ?? "absent");
  await copyFile(`${telechargements}\\${NOMS["10"]}`, `${dossierVue}\\${NOMS["10"]}`);
  await utimes(`${dossierVue}\\${NOMS["10"]}`, new Date(DATES["10"]), new Date(DATES["10"]));
  await rm(`${telechargements}\\${NOMS["10"]}`, { force: true });
} finally {
  await arreter();
}
await demarrer();
try {
  await e.downloads(telechargements);
  await ouvrirDossier(dossierVue);
  await e.click(option('[data-essai="classeurs"]', NOMS["10"]));
  await exiger("revue proposée à l'ouverture", essaiDe("ouvrir-revue"));
  await e.click(essaiDe("ouvrir-revue"));
  await exiger("revue rouverte, grille", `document.querySelector('.gr .te-l')`, 15000);
  await sleep(1200);
  const relue = await vueGrille();
  await capture("42-vue-rouverte");
  constater("Revue rouverte : tri, filtre, colonne masquée et colonnes figées rendus", JSON.stringify(relue) === JSON.stringify(vueAvant), `${JSON.stringify(relue)} (avant : ${JSON.stringify(vueAvant)})`);

  // Page figée : l'affichage agit dans la grille seule, sans message « Page figée » ; une cible du volet est atteinte.
  // Export par la palette : lancé du sous-menu « ⋯ › Exporter », la page figée garde le body sans pointeur que pose ce sous-menu.
  await e.evaluate("document.activeElement?.blur(); true");
  await toucher("k", CTRL);
  await exiger("palette ouverte", `document.activeElement?.getAttribute("role") === "combobox"`);
  await e.send("Input.insertText", { text: "page figée" });
  await e.until(`document.querySelector('[data-essai="palette-commandes"] [role="option"][aria-selected="true"]')?.dataset.id === "export:page-figee"`, 3000);
  await toucher("Enter");
  const figee = await fichierRecu((n) => n.endsWith(".html"));
  await e.goto(url(`${telechargements}\\${figee}`));
  await exiger("page figée : grille", `document.querySelector('.gr .te-l')`, 20000);
  await sleep(1000);
  const avantFigee = { zoom: await e.evaluate(`${essaiDe("zoom")}.innerText`), lignes: await lignesVues(), vue: await vueGrille() };
  await cliquer(`document.querySelector('[data-essai="pied-grille"] [aria-label="Agrandir le zoom"]')`);
  await sleep(500);
  await filtrer("modifiees");
  await filtrer("supprimees");
  await sleep(300);
  const apresFigee = { zoom: await e.evaluate(`${essaiDe("zoom")}.innerText`), lignes: await lignesVues(), modifiees: await etatFiltre("modifiees"), supprimees: await etatFiltre("supprimees"), message: await e.evaluate(`[...document.querySelectorAll(".message")].some((m) => m.textContent.includes("Page figée"))`) };
  await capture("43-page-figee-zoom-filtres");
  constater("Page figée : zoom et filtres « Modifiées » et « Supprimées » agissent dans la grille, sans message « Page figée »", apresFigee.zoom !== avantFigee.zoom && apresFigee.modifiees === "true" && apresFigee.supprimees === "true" && apresFigee.lignes !== avantFigee.lignes && !apresFigee.message, `${avantFigee.zoom} → ${apresFigee.zoom} ; modifiées ${apresFigee.modifiees}, supprimées ${apresFigee.supprimees} ; ${avantFigee.lignes} → ${apresFigee.lignes} ; vue ${JSON.stringify(avantFigee.vue)}`);
  constater("Page figée : « Affichage » présent, pas de bouton « Annoter »", (await e.evaluate(`!!${essaiDe("outil-affichage")}`)) && !(await e.evaluate(`!!${essaiDe("outil-annoter")}`)));
  await ouvrirVolet();
  await e.click(`[...document.querySelectorAll('[data-essai="ecart-volet"]')].at(-1)`);
  const cibleFigee = await e.until("(() => { const p = document.querySelector('.gr .te-pulsation'); return p ? p.closest('.te-c').dataset.cle + ' · ' + p.closest('.te-c').dataset.colonne : null; })()", 4000);
  constater("Page figée : cible posée par le volet atteinte et pulsée", !!cibleFigee, cibleFigee ?? "");
} finally {
  await arreter();
}

/* ───────── 3. Volume : revue de T_Volume (Volume B face à Volume A), décor calculé pour les seules lignes rendues ───────── */
await demarrer();
try {
  await ouvrirDossier(`${essai}\\Volume`);
  await e.click(option('[data-essai="classeurs"]', "Volume B.xlsx"));
  await exiger("nouvelle revue proposée", essaiDe("nouvelle-revue"));
  await e.click(essaiDe("nouvelle-revue"));
  await exiger("montage", etape("tableau"));
  await transition();
  await e.click(option('[data-essai="tableaux-principal"]', "T_Volume"));
  await suivant("version");
  await e.click(option('[data-essai="classeurs-compares"]', "Volume A.xlsx"));
  await exiger("T_Volume repris", `${essaiDe("tableau-repris")}?.textContent.includes("T_Volume")`);
  await suivant("colonnes");
  await suivant("pivot");
  const t0 = Date.now();
  await e.click(essaiDe("etape-suivante"));
  await exiger("grille du volume", `document.querySelector('.gr .te-l')`, 20000);
  mesures.push(`Revue T_Volume : grille affichée ${Date.now() - t0} ms après « Terminer » (comparaison comprise, mesuré depuis le scénario)`);
  await sleep(1200);
  await capture("31-sombre-volume-revue");
  constater("Volume : lignes rendues seules (décor calculé pour elles)", (await e.evaluate("document.querySelectorAll('.gr .te-corps .te-l').length")) < 120, `${await e.evaluate("document.querySelectorAll('.gr .te-corps .te-l').length")} lignes rendues, ${await e.evaluate("document.querySelectorAll('.gr .gr-ecart').length")} cellules marquées à l'écran`);
  const defiler = (pas, ms) => e.evaluate(`new Promise((fin) => { const d = document.querySelector('.gr .te-defilement'); d.scrollTop = 0; const t0 = performance.now(); let n = 0, pire = 0, prec = t0, lentes = 0; const image = () => { const t = performance.now(); if (n) { pire = Math.max(pire, t - prec); if (t - prec > 34) lentes++; } prec = t; n++; d.scrollTop += ${pas}; if (t - t0 < ${ms}) requestAnimationFrame(image); else fin({ images: n, ips: Math.round((n * 1000) / (t - t0)), pire: Math.round(pire), lentes }); }; requestAnimationFrame(image); })`);
  for (const [pas, nom] of [[20, "molette"], [60, "lancer"]]) {
    const v = await defiler(pas, 4000);
    mesures.push(`Revue T_Volume, défilement ${nom} (${pas} px par image, 4 s) : ${v.ips} images/s, image la plus longue ${v.pire} ms, ${v.lentes} images > 34 ms`);
    if (pas === 20) constater("Volume : défilement fluide avec les marques (≥ 55 images/s à la molette)", v.ips >= 55, JSON.stringify(v));
  }
  await capture("32-sombre-volume-defile");
} finally {
  await arreter();
}

console.log("\nMesures :\n" + mesures.join("\n"));
const echecs = constats.filter((c) => c.startsWith("ÉCHEC")).length;
console.log(`\n${constats.length - echecs} constats OK sur ${constats.length} ; captures : ${captures}`);
process.exitCode = echecs ? 1 : 0;
