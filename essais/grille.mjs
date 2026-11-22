// Lancement : node essais\grille.mjs, après construire.ps1 -Atelier cmpxl-l7a -Banc grille ; captures dans l'atelier, dossier captures (celles d'Excel par capture-excel.ps1).
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { launch, sleep } from "./cdp.mjs";

const PORT = 9347;
const projet = fileURLToPath(new URL("..", import.meta.url)).replace(/\\$/, "");
const atelier = `${process.env.LOCALAPPDATA}\\Temp\\cmpxl-l7a`;
const dossier = `${atelier}\\captures`;
const SUIVI = "Suivi coûts projet ATLAS - 2026-10.xlsx";
const page = `file:///${`${atelier}\\dist-banc\\banc.html`.replace(/\\/g, "/").replace(/ /g, "%20")}`;
const adresse = (tableau, options = "", classeur = SUIVI, sous = "") => `${page}?dossier=${encodeURIComponent(`${projet}\\essais\\jeu-essai${sous}`)}&classeur=${encodeURIComponent(classeur)}&tableau=${tableau}${options}`;
// Touches : code Windows, code physique, caractère produit.
const CODES = { Enter: [13, "Enter", "\r"], Escape: [27, "Escape"], Tab: [9, "Tab"], F10: [121, "F10"], Home: [36, "Home"], End: [35, "End"], ArrowDown: [40, "ArrowDown"], ArrowUp: [38, "ArrowUp"], ArrowLeft: [37, "ArrowLeft"], ArrowRight: [39, "ArrowRight"], a: [65, "KeyA"], c: [67, "KeyC"], "+": [187, "Equal", "+"], "-": [189, "Minus", "-"], " ": [32, "Space", " "] };
const ALT = 1, CTRL = 2, MAJ = 8;
const constats = [], mesures = [];
let e, film;

const constater = (libelle, vrai, detail = "") => {
  constats.push(`${vrai ? "OK  " : "ÉCHEC"} ${libelle}${detail === "" ? "" : ` : ${detail}`}`);
  console.log(constats.at(-1));
};
const capture = (nom) => e.screenshot(`${dossier}\\${nom}.png`);
const toucher = async (nom, modifiers = 0) => {
  const [code, codeNom, texte] = CODES[nom];
  const avecTexte = texte && !(modifiers & (CTRL | ALT));
  await e.send("Input.dispatchKeyEvent", { type: avecTexte ? "keyDown" : "rawKeyDown", key: nom, code: codeNom, windowsVirtualKeyCode: code, modifiers, ...(avecTexte ? { text: texte } : {}) });
  await e.send("Input.dispatchKeyEvent", { type: "keyUp", key: nom, code: codeNom, windowsVirtualKeyCode: code, modifiers });
  await sleep(60);
};
const cellule = (cle, colonne) => `document.querySelector('.te-c[data-cle="${cle}"][data-colonne="${colonne}"]')`;
const entete = (colonne) => `document.querySelector('[data-entete="${colonne}"]')`;
const boutonPlan = (cle) => `[...document.querySelectorAll('.te-plan-bouton.lignes')].find((b) => b.closest('.te-l').querySelector('[data-numero]')?.dataset.numero === '${cle}')`;
const etat = () => e.evaluate("document.querySelector('.te-etat').innerText.replace(/\\s+/g, ' ')");
const affichees = () => e.evaluate("[...document.querySelectorAll('.te-corps .te-l[data-r]')].sort((a, b) => a.dataset.r - b.dataset.r).map((l) => l.querySelector('[data-numero]')?.dataset.numero)");
const texteColonne = (colonne) => e.evaluate(`[...document.querySelectorAll('.te-corps .te-l[data-r]')].sort((a, b) => a.dataset.r - b.dataset.r).map((l) => l.querySelector('[data-colonne="${colonne}"]')?.innerText ?? '')`);
const nombre = (texte) => Number(texte.replace(/[^\d,-]/g, "").replace(",", "."));
/** Centre d'un élément sans faire défiler (les en-têtes collent au bord). */
const point = async (cible) => {
  const p = await e.evaluate(`(() => { const x = ${cible}; if (!x) return null; const r = x.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  if (!p) throw new Error("élément introuvable : " + cible);
  return p;
};
const cliquer = async (cible, modifiers = 0, amener = true) => {
  const p = amener ? await e.center(cible) : await point(cible);
  await e.mouse("mouseMoved", p.x, p.y, { modifiers });
  await e.mouse("mousePressed", p.x, p.y, { buttons: 1, modifiers });
  await e.mouse("mouseReleased", p.x, p.y, { modifiers });
  await sleep(80);
};
const clicDroit = async (cible) => {
  const p = await e.center(cible);
  await e.mouse("mouseMoved", p.x, p.y);
  await e.send("Input.dispatchMouseEvent", { type: "mousePressed", x: p.x, y: p.y, button: "right", buttons: 2, clickCount: 1 });
  await e.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: p.x, y: p.y, button: "right", buttons: 0, clickCount: 1 });
  await sleep(400);
};
const glisser = async (de, vers) => {
  await e.mouse("mouseMoved", de.x, de.y);
  await e.mouse("mousePressed", de.x, de.y, { buttons: 1 });
  for (let k = 1; k <= 6; k++) await e.mouse("mouseMoved", de.x + ((vers.x - de.x) * k) / 6, de.y + ((vers.y - de.y) * k) / 6, { buttons: 1 });
  await e.mouse("mouseReleased", vers.x, vers.y);
  await sleep(120);
};
const presse = () => e.evaluate("navigator.clipboard.readText()");
const ouvrir = async (url, attente = "document.querySelector('.te-l')") => {
  await e.goto("about:blank");
  await e.goto(url);
  if (attente && !(await e.until(`!!(${attente})`, 20000))) throw new Error(`page non prête (${attente}) : ${await e.evaluate("location.href + ' — ' + document.body.innerText.slice(0, 300)")}`);
  await sleep(700);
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
  /** Trois images d'une transition comptées depuis le geste : la première peinte, celle vers `milieu` ms, la dernière. */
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
    for (const [suffixe, image] of choix) await writeFile(`${dossier}\\${nom}-${suffixe}.png`, Buffer.from(image.data, "base64"));
    console.log(`     ${nom} : ${apres.length} images, retenues à ${choix.map(([, image]) => image.t - t0).join(", ")} ms du geste`);
  };
  return { trois, fermer: () => ws.close() };
};

const demarrer = async (largeur = 1600, hauteur = 1000) => {
  e = await launch({ port: PORT, profile: `${atelier}\\profil`, width: largeur, height: hauteur, args: ["--allow-file-access-from-files"] });
  await e.send("Browser.grantPermissions", { permissions: ["clipboardReadWrite", "clipboardSanitizedWrite"] });
  await e.send("Emulation.setFocusEmulationEnabled", { enabled: true });
  film = await brancherFilm();
  // Banc comparé au rendu d'Excel : repères d'Excel affichés par la préférence (défaut de l'application : masqués, éprouvé en section 1).
  await e.goto(page);
  await e.evaluate(`localStorage.setItem("comparateur-excel.grille.reperes", "true"); true`);
};
const arreter = async () => {
  film.fermer();
  await e.close();
  if (e.errors.length) for (const erreur of e.errors) constater("Aucune erreur dans la page", false, erreur);
  else constater("Aucune erreur dans la page", true);
};

await mkdir(dossier, { recursive: true });

/* ───────── 1. États et fidélité ───────── */
await demarrer();
try {
  await ouvrir(page, "document.querySelector('.vide')");
  await capture("01-sombre-vide");
  await ouvrir(`${page}?clair`, "document.querySelector('.vide')");
  await capture("01-clair-vide");
  await ouvrir(`${page}?dossier=${encodeURIComponent(projet + "\\essais\\jeu-essai\\Absent")}`, "document.querySelector('.encart-erreur')");
  await capture("02-sombre-erreur");
  constater("Erreur de dossier affichée à sa place, avec l'action", await e.evaluate("document.querySelector('.encart-erreur').innerText.includes('Réessayer')"));
  // Le refus de lecture du dossier absent, voulu, s'inscrit au journal de la page : il n'est pas une erreur de l'essai.
  e.errors.length = 0;
  await e.goto("about:blank");
  await e.send("Page.navigate", { url: adresse("T_Volume", "", "Volume A.xlsx", "\\Volume") });
  constater("Chargement nommé par l'étape réelle", !!(await e.until("document.querySelector('.progression')?.innerText.match(/Lecture|Ouverture/) ? document.querySelector('.progression').innerText : null", 8000)));
  await capture("03-sombre-chargement");

  // Allègement : repères d'Excel masqués par défaut ; le banc, qui compare au rendu d'Excel, les affiche ensuite par la préférence.
  await e.evaluate(`localStorage.removeItem("comparateur-excel.grille.reperes"); true`);
  await ouvrir(adresse("T_CAT"));
  const sansReperes = await e.evaluate(`({ lettres: [...document.querySelectorAll('.te-lettre')].filter((x) => x.textContent.trim()).length, numeros: [...document.querySelectorAll('.te-num')].filter((x) => /\d/.test(x.textContent)).length, marge: Math.round(document.querySelector('.te-marge')?.getBoundingClientRect().width ?? 0), planColonnes: !!document.querySelector('.te-plan-case'), niveauxLignes: document.querySelectorAll('.te-plan-niveau.lignes').length, niveauxColonnes: document.querySelectorAll('.te-plan-niveau.colonnes').length })`);
  await capture("03b-sombre-T_CAT-sans-reperes");
  constater("Repères d'Excel masqués par défaut ; plan comme dans Excel : marge des lignes sur 16 px par niveau, plan des colonnes au-dessus des en-têtes, boutons de niveau dans le coin", sansReperes.lettres === 0 && sansReperes.numeros === 0 && sansReperes.niveauxLignes > 0 && sansReperes.marge === sansReperes.niveauxLignes * 16 && sansReperes.planColonnes && sansReperes.niveauxColonnes > 0, JSON.stringify(sansReperes));
  await e.evaluate(`localStorage.setItem("comparateur-excel.grille.reperes", "true"); true`);

  for (const [tableau, habillages] of [["T_CAT", ["", "&clair"]], ["T_Risques", ["", "&clair"]]]) {
    for (const h of habillages) {
      const nom = `${h ? "clair" : "sombre"}-${tableau}`;
      await ouvrir(adresse(tableau, h));
      await capture(`04-${nom}`);
      await e.evaluate("(() => { const d = document.querySelector('.te-defilement'); d.scrollLeft = d.scrollWidth; })()");
      await sleep(400);
      await capture(`05-${nom}-droite`);
      await ouvrir(adresse(tableau, `${h}&fidele`));
      await capture(`06-fidele-${nom}`);
    }
  }
  // Rendu d'Excel : vue fidèle ; la vue lisible (défaut) l'ignore.
  await ouvrir(adresse("T_CAT", "&fidele"));
  const titre = await e.evaluate("({ encre: getComputedStyle(document.querySelector('.te-bandeau .te-c .te-t')).color, feuille: getComputedStyle(document.querySelector('.te')).backgroundColor })");
  constater("H28 : vue fidèle sur feuille blanche dans l'habillage sombre, titre bleu nuit d'Excel tel quel", titre.encre === "rgb(31, 56, 100)" && titre.feuille === "rgb(255, 255, 255)", JSON.stringify(titre));
  const periode = await e.evaluate("(() => { const t = document.querySelectorAll('.te-bandeau')[1].querySelector('.te-t'), c = t.closest('.te-c'); return { dans: t.getBoundingClientRect().right <= c.getBoundingClientRect().right + 0.5, coupe: t.scrollWidth > t.clientWidth + 1, points: getComputedStyle(t).textOverflow }; })()");
  constater("Bandeau (vue fidèle) : texte de la période tenu dans sa cellule, sans débord sur les voisines (coupé en points de suspension)", periode.dans && (!periode.coupe || periode.points === "ellipsis"), JSON.stringify(periode));
  constater("Bandeau : « Budget » fusionné sur 2 colonnes", await e.evaluate("(() => { const b = [...document.querySelectorAll('.te-bandeau .te-c')].find((c) => c.innerText === 'Budget'); return Math.round(b.getBoundingClientRect().width) === Math.round(document.querySelector('[data-entete=\"Budget initial\"]').getBoundingClientRect().width + document.querySelector('[data-entete=\"Coût validé\"]').getBoundingClientRect().width); })()"));
  constater("MFC : feux tricolores, barres de données et échelle de couleurs dessinés", await e.evaluate("document.querySelectorAll('.te-icone').length > 30 && document.querySelectorAll('.te-barre').length > 30"));
  constater("Avertissements du tableau : aucun pour T_CAT", !(await e.evaluate("!!document.querySelector('.te-etat-avertissement')")));
  await ouvrir(adresse("T_Provisions"));
  constater("Avertissement de rendu accessible depuis la barre d'état (T_Provisions)", await e.evaluate("!!document.querySelector('.te-etat-avertissement')"));
  await cliquer("document.querySelector('.te-etat-avertissement')", 0, false);
  await sleep(500);
  await capture("07-sombre-avertissements");
} finally {
  await arreter();
}

// Même échelle que la capture d'Excel (écran à 125 %) : vue fidèle au zoom 125 %, fenêtre assez grande pour tout le tableau.
await demarrer(2700, 1700);
try {
  for (const tableau of ["T_CAT", "T_Risques"]) {
    await ouvrir(adresse(tableau, "&fidele&zoom=1.25"));
    await capture(`08-fidele-125-${tableau}`);
  }
} finally {
  await arreter();
}

/* ───────── 2. Groupes, volets, tableur, clavier, zoom ───────── */
await demarrer();
try {
  // Vue fidèle : bandes, bandeau de titres et largeurs comparés au classeur (la vue lisible les ignore).
  await ouvrir(adresse("T_CAT", "&fidele"));
  constater("Groupe ATL-1.1 replié comme dans le classeur", !(await affichees()).includes("ATL-1.1.1"), await etat());
  await film.trois("10-groupe-depli", () => cliquer(boutonPlan("ATL-1.1"), 0, false));
  constater("Dépli : ATL-1.1.1 et ATL-1.1.2 affichées sous ATL-1.1", (await affichees()).slice(1, 4).join(" ") === "ATL-1.1 ATL-1.1.1 ATL-1.1.2");
  const bande = () => e.evaluate(`getComputedStyle(${cellule("ATL-2.1.1", "Code WBS")}).backgroundColor`);
  const avant = await bande();
  await film.trois("11-groupe-repli", () => cliquer(boutonPlan("ATL-1.2"), 0, false));
  const apres = await bande();
  constater("Repli : bandes recalculées sur les lignes visibles (ATL-2.1.1 change de bande)", avant !== apres, `${avant} → ${apres}`);
  await cliquer("document.querySelectorAll('.te-plan-niveau.lignes')[0]", 0, false);
  await sleep(900);
  await capture("12-sombre-niveau-1");
  constater("Niveau 1 : les six lots seuls", (await affichees()).join(" ") === "ATL-1 ATL-2 ATL-3 ATL-4 ATL-5 ATL-6", await etat());
  await cliquer("document.querySelectorAll('.te-plan-niveau.lignes')[2]", 0, false);
  await sleep(900);
  constater("Niveau 3 : tout le détail", (await etat()).startsWith("45 lignes"), await etat());
  await film.trois("13-colonnes-repli", () => cliquer("document.querySelector('.te-plan-bouton.colonnes')", 0, false));
  constater("Repli des colonnes Engagé et Dépensé, sans marque de sélection sur les colonnes cachées", await e.evaluate(`${entete("Engagé")}.offsetWidth === 0 && ${entete("Dépensé")}.offsetWidth === 0 && !document.querySelector(".te-cachee.te-sel, .te-cachee.te-active")`));
  await capture("14-sombre-colonnes-repliees");
  await cliquer("document.querySelector('.te-plan-bouton.colonnes')", 0, false);
  await sleep(700);
  constater("Dépli des colonnes", await e.evaluate(`${entete("Engagé")}.offsetWidth > 50`));
  await cliquer("[...document.querySelectorAll('.bt-barre button')].find((b) => b.innerText.includes('Plan du classeur'))", 0, false);
  await sleep(700);

  // Atteindre une cellule d'un groupe replié, défilée hors de la vue : le groupe s'ouvre, la vue défile, la cellule pulse.
  await e.evaluate("document.querySelector('.te-defilement').scrollTop = 600");
  await sleep(300);
  await e.evaluate("window.poigneeBanc.atteindre({ cle: 'ATL-1.1.2', colonne: 'CAT' })");
  constater("Atteindre : groupe replié ouvert, vue défilée, cellule active et pulsée", !!(await e.until(`!!document.querySelector('.te-pulsation') && ${cellule("ATL-1.1.2", "CAT")}?.classList.contains('te-active')`, 4000)));
  await capture("14b-sombre-atteindre");
  await cliquer("[...document.querySelectorAll('.bt-barre button')].find((b) => b.innerText.includes('Plan du classeur'))", 0, false);
  await sleep(700);
  // Volets : défilement vertical et horizontal, en-tête et colonnes figées en place, ombres.
  await e.evaluate("(() => { const d = document.querySelector('.te-defilement'); d.scrollTop = 420; d.scrollLeft = 640; })()");
  await sleep(500);
  await capture("15-sombre-volets-defiles");
  const volets = await e.evaluate(`(() => { const d = document.querySelector('.te-defilement').getBoundingClientRect(), h = document.querySelector('.te-haut').getBoundingClientRect(), c = ${entete("Code WBS")}.getBoundingClientRect(), l = ${entete("Lot")}.getBoundingClientRect(); return { haut: Math.round(h.top - d.top), wbs: Math.round(c.left - d.left), lot: Math.round(l.left - c.right), ombre: !!document.querySelector('.te-haut[data-ombre]') && !!document.querySelector('.te[data-ombre-gauche]'), titre: Math.round(document.querySelector('.te-bandeau .te-t').getBoundingClientRect().left - d.left) }; })()`);
  constater("Volets : haut collé en haut, Code WBS et Lot figés à gauche, titre du bandeau en place, ombres posées", volets.haut === 0 && volets.wbs > 0 && volets.wbs < 80 && volets.lot === 0 && volets.ombre && volets.titre > 0 && volets.titre < 80, JSON.stringify(volets));
  await e.evaluate("(() => { const d = document.querySelector('.te-defilement'); d.scrollTop = 0; d.scrollLeft = 0; })()");
  await sleep(300);

  // Sélection à la souris, barre d'état, copie.
  await cliquer(cellule("ATL-1", "Budget initial"));
  await cliquer(cellule("ATL-1.2", "Dépensé"), MAJ);
  await sleep(900);
  await capture("16-sombre-selection");
  constater("Maj+clic : plage de 3 × 4 cellules", (await e.evaluate("document.querySelectorAll('.te-c[aria-selected=\"true\"]').length")) === 12);
  const attendue = ["ATL-1", "ATL-1.1", "ATL-1.2"].map((cle) => ["Budget initial", "Coût validé", "Engagé", "Dépensé"].map((col) => `${cle}|${col}`));
  const textes = await e.evaluate(`${JSON.stringify(attendue)}.map((l) => l.map((p) => { const [cle, col] = p.split('|'); return document.querySelector('.te-c[data-cle="' + cle + '"][data-colonne="' + col + '"] .te-t').textContent; }))`);
  const somme = textes.flat().reduce((s, t) => s + nombre(t), 0);
  const barre = await etat();
  constater("Barre d'état : nombre et somme de la sélection", barre.includes("Nombre : 12") && barre.includes(`Somme : ${somme.toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }).replace(/ /g, " ")}`), barre);
  await toucher("c", CTRL);
  await sleep(300);
  const copie = await presse();
  const attenduCopie = await e.evaluate(`${JSON.stringify(attendue)}.map((l) => l.map((p) => { const [cle, col] = p.split('|'); return document.querySelector('.te-c[data-cle="' + cle + '"][data-colonne="' + col + '"] .te-t').textContent; }).join('\\t')).join('\\r\\n')`);
  constater("Ctrl+C : presse-papiers relu, texte tabulé de la plage", copie.replace(/ /g, " ") === attenduCopie, JSON.stringify(copie.split("\r\n")[0]));
  const de = await e.center(cellule("ATL-2", "Lot")), vers = await point(cellule("ATL-2.1", "Pilote du lot"));
  await glisser(de, vers);
  constater("Glisser : plage de 2 × 2 cellules", (await e.evaluate("document.querySelectorAll('.te-c[aria-selected=\"true\"]').length")) === 4);
  await cliquer(cellule("ATL-2", "CAT"));
  constater("Clic : activation rendue à l'appelant", (await e.evaluate("document.querySelector('.bt-evenement')?.innerText")) === "Cellule activée : ATL-2 · CAT");

  // Tri par la fenêtre de l'en-tête.
  await cliquer(`${entete("CAT")}.querySelector('.te-entete-bouton')`, 0, false);
  await e.until("!!document.querySelector('.te-filtre')");
  await sleep(400);
  await capture("17-sombre-filtre-tri");
  await film.trois("18-tri", () => cliquer("[...document.querySelectorAll('.te-filtre [role=radio]')].find((b) => b.innerText.includes('Croissant'))", 0, false), { milieu: 380, duree: 1100 });
  const cat = (await texteColonne("CAT")).map(nombre);
  constater("Tri croissant du CAT : les lignes suivent l'ordre", cat.every((v, i) => i === 0 || v >= cat[i - 1]) && (await e.evaluate(`${entete("CAT")}.getAttribute('aria-sort')`)) === "ascending", cat.slice(0, 4).join(" ; "));
  await toucher("Escape");
  await cliquer("[...document.querySelectorAll('.te-etat button')].find((b) => b.innerText.includes('Retirer le tri'))", 0, false);
  await sleep(700);
  constater("Tri retiré : ordre du classeur", (await affichees())[0] === "ATL-1");

  // Filtre : tout décocher, rechercher, cocher une valeur.
  await cliquer(`${entete("Pilote du lot")}.querySelector('.te-entete-bouton')`, 0, false);
  await e.until("!!document.querySelector('.te-filtre')");
  await sleep(300);
  await cliquer("document.querySelector('.te-filtre-tout input')", 0, false);
  await sleep(300);
  constater("Filtre : tout décoché, aucune ligne", (await etat()).startsWith("0 lignes sur 45"), await etat());
  await e.send("Input.insertText", { text: "claire" });
  await sleep(300);
  await cliquer("[...document.querySelectorAll('.te-filtre-liste .te-filtre-valeur')].find((v) => v.innerText.includes('Claire Montet')).querySelector('input')", 0, false);
  await sleep(900);
  await capture("19-sombre-filtre-valeur");
  const pilotes = await texteColonne("Pilote du lot");
  constater("Filtre sur « Claire Montet » : seules ses lignes", pilotes.length > 0 && pilotes.every((t) => t === "Claire Montet"), `${pilotes.length} lignes ; ${await etat()}`);
  await toucher("Escape");
  await sleep(400);
  constater("Indicateur de filtre sur l'en-tête", await e.evaluate(`${entete("Pilote du lot")}.classList.contains('te-entete-active')`));
  await capture("20-sombre-filtre-applique");
  await cliquer("[...document.querySelectorAll('.te-etat button')].find((b) => b.innerText.includes('Effacer les filtres'))", 0, false);
  await sleep(800);
  constater("Effacer les filtres : toutes les lignes", (await etat()).startsWith("43 lignes sur 45"), await etat());

  // Recherche : compteur, surlignage, suivant avec pulsation.
  await cliquer("document.querySelector('.bt-recherche input')", 0, false);
  await e.send("Input.insertText", { text: "barral" });
  await sleep(500);
  const trouvees = await e.evaluate("[...document.querySelectorAll('.te-trouvee')].map((c) => c.innerText)");
  const compte = await e.evaluate("document.querySelector('.bt-compte')?.innerText"), total = Number(compte?.split(' sur ')[1]);
  constater("Recherche : compteur, cellules affichées surlignées (sans accents ni casse)", compte?.startsWith("1 sur ") && trouvees.length > 0 && trouvees.length <= total && trouvees.every((t) => t.includes("Barral")), `${compte}, ${trouvees.length} surlignées à l'écran`);
  await film.trois("21-recherche-pulsation", () => toucher("Enter"), { milieu: 350, duree: 1500 });
  constater("Recherche : suivant (Entrée) amène au 2e résultat", (await e.evaluate("document.querySelector('.bt-compte')?.innerText")) === `2 sur ${total}`, await e.evaluate("document.querySelector('.bt-compte')?.innerText"));
  await capture("22-sombre-recherche");
  await cliquer("document.querySelector('.bt-recherche .champ-effacer')", 0, false);
  await sleep(300);

  // Largeur : glisser la poignée, double-clic pour ajuster au contenu.
  const largeur = () => e.evaluate(`${entete("Lot")}.offsetWidth`);
  const l0 = await largeur(), poignee = await point(`${entete("Lot")}.querySelector('.te-poignee')`);
  await glisser(poignee, { x: poignee.x + 80, y: poignee.y });
  constater("Largeur réglée à la souris (+80 px)", Math.abs((await largeur()) - l0 - 80) <= 2, `${l0} → ${await largeur()}`);
  await e.evaluate(`${entete("Pilote du lot")}.scrollIntoView({ inline: "center", block: "nearest", behavior: "instant" })`);
  const pq = await point(`${entete("Pilote du lot")}.querySelector('.te-poignee')`);
  const avantAjuste = await e.evaluate(`${entete("Pilote du lot")}.offsetWidth`);
  await e.mouse("mouseMoved", pq.x, pq.y);
  for (const clickCount of [1, 2]) {
    await e.send("Input.dispatchMouseEvent", { type: "mousePressed", x: pq.x, y: pq.y, button: "left", buttons: 1, clickCount });
    await e.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: pq.x, y: pq.y, button: "left", buttons: 0, clickCount });
  }
  await sleep(400);
  const ajuste = await e.evaluate("[...document.querySelectorAll('.te-c[data-colonne=\"Pilote du lot\"] .te-t')].every((t) => t.scrollWidth <= t.clientWidth + 1)");
  constater("Double-clic sur la poignée : largeur ajustée au contenu", ajuste, `${avantAjuste} → ${await e.evaluate(`${entete("Pilote du lot")}.offsetWidth`)} px`);

  // Nombre trop large pour sa colonne : « ### » comme Excel, valeur entière en infobulle.
  const pb = await point(`${entete("Budget initial")}.querySelector('.te-poignee')`);
  await glisser(pb, { x: pb.x - 60, y: pb.y });
  const dieses = await e.evaluate(`(() => { const t = ${cellule("ATL-1", "Budget initial")}.querySelector('.te-t'); return t.textContent + " | " + (t.title ?? ""); })()`);
  await capture("22b-sombre-dieses");
  constater("Nombre trop large : « ### » comme Excel, valeur en infobulle", /^#+ \| 1.620,4.k€$/.test(dieses), dieses);
  await glisser({ x: pb.x - 60, y: pb.y }, pb);

  // Menu contextuel : masquer une colonne, la réafficher.
  await e.evaluate("document.querySelector('.te-defilement').scrollLeft = 0");
  await clicDroit(cellule("ATL-2", "Pilote du lot"));
  await capture("23-sombre-menu-cellule");
  const libelles = await e.evaluate("[...document.querySelectorAll('.menu .menu-libelle')].map((l) => l.innerText)");
  constater("Clic droit : entrées du tableur", ["Copier", "Trier par ordre croissant", "Masquer la colonne", "Ajuster la largeur au contenu"].every((l) => libelles.includes(l)), libelles.join(" | "));
  await cliquer("[...document.querySelectorAll('.menu-element')].find((b) => b.innerText.includes('Masquer la colonne'))", 0, false);
  await sleep(800);
  constater("Masquer la colonne", await e.evaluate(`${entete("Pilote du lot")}.offsetWidth === 0`));
  await clicDroit(entete("Lot"));
  await cliquer("[...document.querySelectorAll('.menu-element')].find((b) => b.innerText.includes('Réafficher'))", 0, false);
  await sleep(800);
  constater("Réafficher les colonnes masquées", await e.evaluate(`${entete("Pilote du lot")}.offsetWidth > 50`));

  // Clavier seul.
  await e.evaluate("document.querySelector('.te-defilement').focus()");
  await toucher("Home", CTRL);
  const active = () => e.evaluate("(() => { const id = document.querySelector('.te-defilement').getAttribute('aria-activedescendant'); const c = id && document.getElementById(id); return c ? c.dataset.cle + ' · ' + c.dataset.colonne : null; })()");
  constater("Clavier : Ctrl+Début sur la première cellule", (await active()) === "ATL-1 · Code WBS", await active());
  for (const t of ["ArrowDown", "ArrowDown", "ArrowRight", "ArrowRight", "ArrowRight"]) await toucher(t);
  constater("Clavier : flèches", (await active()) === "ATL-1.2 · Budget initial", await active());
  for (const t of ["ArrowDown", "ArrowDown", "ArrowRight"]) await toucher(t, MAJ);
  await sleep(800);
  constater("Clavier : Maj+flèches étendent la plage (3 × 2)", (await etat()).includes("Nombre : 6"), await etat());
  await toucher("c", CTRL);
  await sleep(300);
  constater("Clavier : Ctrl+C copie trois lignes de deux cellules", (await presse()).split("\r\n").every((l) => l.split("\t").length === 2) && (await presse()).split("\r\n").length === 3);
  await toucher("Enter");
  constater("Clavier : Entrée active la cellule", (await e.evaluate("document.querySelector('.bt-evenement')?.innerText")) === "Cellule activée : ATL-1.2 · Budget initial");
  await toucher("-");
  await sleep(800);
  constater("Clavier : « − » replie le groupe de la ligne de synthèse", !(await affichees()).includes("ATL-1.2.1"));
  await toucher("+");
  await sleep(800);
  constater("Clavier : « + » le déplie", (await affichees()).includes("ATL-1.2.1"));
  await toucher("a", CTRL);
  await sleep(800);
  constater("Clavier : Ctrl+A sélectionne tout", (await e.evaluate("document.querySelectorAll('.te-c[aria-selected=\"true\"]').length")) > 400, await etat());
  await toucher("ArrowDown");
  await toucher("F10", MAJ);
  await sleep(400);
  constater("Clavier : Maj+F10 ouvre le menu sur la cellule active", await e.evaluate("!!document.querySelector('.menu') && document.activeElement.closest('.couche') !== null"));
  await capture("24-sombre-menu-clavier");
  await toucher("Escape");
  await sleep(300);
  constater("Clavier : Échap ferme le menu, focus rendu au tableau", await e.evaluate("!document.querySelector('.menu') && document.activeElement.classList.contains('te-defilement')"));
  await toucher("ArrowDown", ALT);
  await sleep(400);
  constater("Clavier : Alt+↓ ouvre le tri et le filtre de la colonne active", await e.evaluate("document.querySelector('.te-filtre-titre')?.innerText === 'Budget initial' && document.activeElement.type === 'search'"));
  await toucher("Tab", MAJ);
  await toucher("ArrowRight");
  await sleep(700);
  constater("Clavier : tri choisi dans la fenêtre au clavier", (await e.evaluate(`${entete("Budget initial")}.getAttribute('aria-sort')`)) === "ascending");
  await toucher("Escape");
  await sleep(400);
  constater("Clavier : Échap ferme la fenêtre du filtre, focus rendu", await e.evaluate("!document.querySelector('.te-filtre') && document.activeElement.classList.contains('te-defilement')"));

  // Zoom net : tailles recalculées.
  await ouvrir(adresse("T_CAT"));
  const taille = () => e.evaluate(`[parseFloat(getComputedStyle(${cellule("ATL-1", "Lot")}).fontSize), ${entete("Lot")}.offsetWidth]`);
  const t100 = await taille();
  for (let k = 0; k < 2; k++) await cliquer("document.querySelector('[aria-label=\"Réduire le zoom\"]')", 0, false);
  await sleep(500);
  await capture("25-sombre-zoom-50");
  const t50 = await taille();
  for (let k = 0; k < 5; k++) await cliquer("document.querySelector('[aria-label=\"Agrandir le zoom\"]')", 0, false);
  await sleep(500);
  await capture("26-sombre-zoom-200");
  const t200 = await taille();
  constater("Zoom 50 % et 200 % : police et largeurs recalculées", Math.abs(t50[0] * 2 - t100[0]) < 0.1 && Math.abs(t200[0] - 2 * t100[0]) < 0.1 && Math.abs(t200[1] - 2 * t100[1]) <= 1, `${t50} / ${t100} / ${t200}`);

  // Habillage clair : sélection, menu, filtre.
  await ouvrir(adresse("T_CAT", "&clair"));
  await cliquer(cellule("ATL-2", "Budget initial"));
  await cliquer(cellule("ATL-2.2", "CAT"), MAJ);
  await sleep(800);
  await capture("27-clair-selection");
  await clicDroit(cellule("ATL-2.1", "Coût validé"));
  await capture("28-clair-menu");
  await toucher("Escape");
  await cliquer(`${entete("Statut")}.querySelector('.te-entete-bouton')`, 0, false);
  await sleep(500);
  await capture("29-clair-filtre");
  await toucher("Escape");
} finally {
  await arreter();
}

/* ───────── 3. Mouvement réduit ───────── */
await demarrer();
try {
  await e.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await ouvrir(adresse("T_CAT"));
  const y = () => e.evaluate(`getComputedStyle(${cellule("ATL-2", "Lot")}.parentElement).transform`);
  const avant = await y();
  await cliquer(boutonPlan("ATL-1.2"), 0, false);
  await sleep(30);
  const pendant = await y();
  await capture("30-reduit-repli");
  await sleep(400);
  const apres = await y();
  constater("Mouvement réduit : la ligne saute à sa place, sans glissement", pendant === apres && avant !== apres && !(await e.evaluate("!!document.querySelector('.te[data-anime]')")), `${avant} → ${pendant} → ${apres}`);
} finally {
  await arreter();
}

/* ───────── 4. Volume ───────── */
await demarrer();
try {
  await ouvrir(adresse("T_Volume", "", "Volume B.xlsx", "\\Volume"));
  await e.until("!!document.querySelector('.bt[data-affichage]')", 10000);
  const temps = await e.evaluate("({ lecture: Number(document.querySelector('.bt').dataset.lecture), affichage: Number(document.querySelector('.bt').dataset.affichage) })");
  mesures.push(`T_Volume (5 000 × 25) : lecture du tableau ${temps.lecture} ms, premier affichage ${temps.affichage} ms`);
  constater("Volume : premier affichage < 1 s", temps.affichage < 1000, `${temps.affichage} ms`);
  constater("Volume : lignes virtualisées", (await e.evaluate("document.querySelectorAll('.te-corps .te-l').length")) < 120, `${await e.evaluate("document.querySelectorAll('.te-corps .te-l').length")} lignes rendues`);
  await capture("31-sombre-volume");
  const defiler = (axe, pas, ms) => e.evaluate(`new Promise((fin) => { const d = document.querySelector('.te-defilement'); const t0 = performance.now(); let n = 0, pire = 0, prec = t0, lentes = 0; const image = () => { const t = performance.now(); if (n) { pire = Math.max(pire, t - prec); if (t - prec > 34) lentes++; } prec = t; n++; d.${axe} += ${pas}; if (t - t0 < ${ms}) requestAnimationFrame(image); else fin({ images: n, duree: Math.round(t - t0), ips: Math.round((n * 1000) / (t - t0)), pire: Math.round(pire), lentes, position: d.${axe} }); }; requestAnimationFrame(image); })`);
  // Deux vitesses : molette soutenue (20 px par image, 1 200 px/s) et lancer rapide (60 px par image, 3 600 px/s, trois lignes neuves par image).
  for (const [pas, nom] of [[20, "molette"], [60, "lancer"]]) {
    await e.evaluate("document.querySelector('.te-defilement').scrollTop = 0");
    await sleep(300);
    const v = await defiler("scrollTop", pas, 4000);
    mesures.push(`Défilement vertical, ${nom} (${pas} px par image, 4 s) : ${v.ips} images/s, ${v.images} images, image la plus longue ${v.pire} ms, ${v.lentes} images > 34 ms, ${v.position} px parcourus`);
    if (pas === 20) constater("Volume : défilement vertical fluide à la molette (≥ 55 images/s)", v.ips >= 55, JSON.stringify(v));
  }
  await capture("32-sombre-volume-defile");
  const horizontal = await defiler("scrollLeft", 25, 2000);
  mesures.push(`Défilement horizontal (25 px par image, 2 s) : ${horizontal.ips} images/s, image la plus longue ${horizontal.pire} ms, ${horizontal.lentes} images > 34 ms`);
  constater("Volume : défilement horizontal fluide (≥ 50 images/s)", horizontal.ips >= 50, JSON.stringify(horizontal));
  const survol = await e.evaluate(`new Promise((fin) => { const cs = [...document.querySelectorAll('.te-corps .te-c[data-cle]')].slice(0, 200); const t0 = performance.now(); for (const c of cs) c.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: c.getBoundingClientRect().left + 4, clientY: c.getBoundingClientRect().top + 4 })); requestAnimationFrame(() => fin(Math.round((performance.now() - t0) * 10) / 10)); })`);
  mesures.push(`Survol de 200 cellules d'affilée : ${survol} ms (réticule par feuille de style, sans rendu React)`);
  await e.evaluate("document.querySelector('.te-defilement').focus()");
  await toucher("End", CTRL);
  await sleep(600);
  constater("Volume : Ctrl+Fin atteint la dernière cellule", (await e.evaluate("(() => { const id = document.querySelector('.te-defilement').getAttribute('aria-activedescendant'); const c = id && document.getElementById(id); return c ? Number(c.closest('.te-l').dataset.r) + 1 === Number(document.querySelector('.te-defilement').getAttribute('aria-rowcount')) : false; })()")));
  await capture("33-sombre-volume-fin");
} finally {
  await arreter();
}

console.log("\nMesures :\n" + mesures.join("\n"));
const echecs = constats.filter((c) => c.startsWith("ÉCHEC")).length;
console.log(`\n${constats.length - echecs} constats OK sur ${constats.length} ; captures : ${dossier}`);
process.exitCode = echecs ? 1 : 0;
