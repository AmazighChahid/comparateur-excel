import { mkdir, rm, writeFile } from "node:fs/promises";
import { launch, sleep } from "./cdp.mjs";

const atelier = `${process.env.LOCALAPPDATA}\\Temp\\cmpxl-l0`;
const adresse = `file:///${`${atelier}\\dist\\index.html`.replace(/\\/g, "/").replace(/ /g, "%20")}#galerie`;
const dossier = `${atelier}\\captures`;
const SECTIONS = ["fondations", "boutons", "champs", "choix", "menus", "couches", "retours", "chargement", "vides", "transitions"];
// Touches frappées par toucher() : code Windows, code physique, caractère produit (Entrée et Espace activent un bouton par leur caractère).
const CODES = { Enter: [13, "Enter", "\r"], " ": [32, "Space", " "], Delete: [46, "Delete"], F10: [121, "F10"], "?": [188, "Comma", "?"] };
const constats = [];

const e = await launch({ port: 9340, profile: `${atelier}\\profil`, width: 1600, height: 1000 });
const { send, evaluate, until, mouse, click, center, key, screenshot } = e;

const constater = (libelle, vrai, detail = "") => {
  constats.push(`${vrai ? "OK  " : "ÉCHEC"} ${libelle}${detail ? ` : ${detail}` : ""}`);
  console.log(constats.at(-1));
};
const capture = async (nom) => { await screenshot(`${dossier}\\${nom}.png`); };
const essai = (nom) => `document.querySelector('[data-essai="${nom}"]')`;
const survoler = async (cible) => { const p = await center(cible); await mouse("mouseMoved", p.x, p.y); return p; };
/** Frappe d'une touche hors de la table de cdp.mjs, ou qui doit produire son caractère (Entrée, Espace, Suppr, F10, « ? »). */
const toucher = async (nom, modifiers = 0) => {
  const [code, codeNom, texte] = CODES[nom];
  await send("Input.dispatchKeyEvent", { type: texte ? "keyDown" : "rawKeyDown", key: nom, code: codeNom, windowsVirtualKeyCode: code, modifiers, ...(texte ? { text: texte } : {}) });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: nom, code: codeNom, windowsVirtualKeyCode: code, modifiers });
};

// Film d'écran : une seconde connexion DevTools à la page reçoit chaque image peinte (Page.startScreencast), horodatée à réception.
const cibles = await (await fetch("http://127.0.0.1:9340/json")).json();
const film = new WebSocket(cibles.find((t) => t.type === "page").webSocketDebuggerUrl);
await new Promise((resolve, reject) => { film.onopen = resolve; film.onerror = reject; });
let images = [];
let numero = 0;
film.onmessage = (message) => {
  const msg = JSON.parse(message.data);
  if (msg.method !== "Page.screencastFrame") return;
  images.push({ t: Date.now(), data: msg.params.data });
  film.send(JSON.stringify({ id: ++numero, method: "Page.screencastFrameAck", params: { sessionId: msg.params.sessionId } }));
};
const filmer = (methode) => film.send(JSON.stringify({ id: ++numero, method: methode, params: methode === "Page.startScreencast" ? { format: "png", everyNthFrame: 1 } : {} }));

/** Trois images d'une transition, comptées depuis l'instant où `signal` (expression) devient vrai dans la page : la première peinte, celle vers `milieu` ms, la dernière. */
const trois = async (nom, declencher, signal, { milieu = 90, duree = 900, photos = false } = {}) => {
  // Les transitions de vue se peignent hors du film d'écran : elles se saisissent par captures directes, prises au plus vite.
  if (photos) {
    await declencher();
    while (!(await evaluate(signal))) await sleep(1);
    const t0 = Date.now();
    const temps = [];
    for (const [suffixe, attente] of [["1-debut", 0], ["2-milieu", milieu], ["3-fin", duree]]) {
      await sleep(Math.max(0, attente - (Date.now() - t0)));
      temps.push(Date.now() - t0);
      const { data } = await send("Page.captureScreenshot", { format: "png", optimizeForSpeed: true });
      await writeFile(`${dossier}\\${nom}-${suffixe}.png`, Buffer.from(data, "base64"));
    }
    console.log(`     ${nom} : captures directes à ${temps.join(", ")} ms du signal`);
    return;
  }
  images = [];
  filmer("Page.startScreencast");
  await sleep(150);
  await declencher();
  const limite = Date.now() + 3000;
  while (!(await evaluate(signal))) if (Date.now() > limite) throw new Error(`${nom} : le signal n'est jamais venu (${signal})`);
  const t0 = Date.now();
  await sleep(duree);
  filmer("Page.stopScreencast");
  await sleep(100);
  const apres = images.filter((image) => image.t >= t0);
  if (apres.length < 3) throw new Error(`${nom} : ${apres.length} image(s) filmée(s) seulement`);
  const proche = apres.reduce((m, image) => (Math.abs(image.t - t0 - milieu) < Math.abs(m.t - t0 - milieu) ? image : m));
  const choix = [["1-debut", apres[0]], ["2-milieu", proche], ["3-fin", apres.at(-1)]];
  for (const [suffixe, image] of choix) await writeFile(`${dossier}\\${nom}-${suffixe}.png`, Buffer.from(image.data, "base64"));
  console.log(`     ${nom} : ${apres.length} images, retenues à ${choix.map(([, image]) => image.t - t0).join(", ")} ms du signal`);
};
/** Cinq images d'une transition de vue (0, 60, 120, 180, 240 ms), ses animations arrêtées à chaque instant ; à chacun, l'opacité de l'ancien et du nouvel état de chaque élément nommé. Rend la plus lisible des deux couches les moins visibles, par image. */
const cinq = async (nom, declencher) => {
  const vt = `document.getAnimations().filter((a) => a.effect?.pseudoElement?.startsWith("::view-transition"))`;
  await declencher();
  const limite = Date.now() + 4000;
  while (!(await evaluate(`(() => { const l = ${vt}; l.forEach((a) => a.pause()); return l.length > 0; })()`))) if (Date.now() > limite) throw new Error(`${nom} : aucune transition de vue`);
  const releves = [];
  for (const [i, t] of [0, 60, 120, 180, 240].entries()) {
    releves.push(await evaluate(`(() => {
      const l = ${vt};
      l.forEach((a) => { a.currentTime = ${t}; });
      const noms = [...new Set(l.map((a) => a.effect.pseudoElement.match(/\\((.+)\\)/)[1]))];
      const o = (p) => Math.round(Number(getComputedStyle(document.documentElement, p).opacity) * 100) / 100;
      return { t: ${t}, couches: noms.map((n) => ({ nom: n, ancien: o("::view-transition-old(" + n + ")"), nouveau: o("::view-transition-new(" + n + ")") })) };
    })()`));
    const { data } = await send("Page.captureScreenshot", { format: "png" });
    await writeFile(`${dossier}\\${nom}-${i + 1}.png`, Buffer.from(data, "base64"));
  }
  await evaluate(`${vt}.forEach((a) => a.play())`);
  await sleep(500);
  // La racine change d'un coup (theme.css) : son nouvel état, opaque, couvre l'ancien ; seuls les éléments nommés peuvent superposer deux états.
  return releves.map((r) => ({ t: r.t, double: Math.max(0, ...r.couches.filter((c) => c.nom !== "root").map((c) => Math.min(c.ancien, c.nouveau))), couches: r.couches }));
};
const allerA = async (id) => {
  await evaluate(`document.getElementById("${id}").scrollIntoView({ block: "start", behavior: "instant" })`);
  await sleep(900);
};
// Rechargement réel : une navigation vers la même adresse ne recharge pas la page (même document, seule l'ancre compte).
const ouvrir = async () => {
  await e.goto("about:blank");
  await e.goto(adresse);
  await until("document.querySelectorAll('.galerie-section').length === 10");
  await sleep(600);
};
const habillage = () => evaluate("document.documentElement.dataset.habillage ?? 'sombre'");
const poserHabillage = async (valeur) => {
  await evaluate(`localStorage.setItem("comparateur-excel.habillage", "${valeur}")`);
  await ouvrir();
};

await rm(dossier, { recursive: true, force: true });
await mkdir(dossier, { recursive: true });
await send("Emulation.setDeviceMetricsOverride", { width: 1600, height: 1000, deviceScaleFactor: 1, mobile: false });
await e.goto(adresse);
await evaluate("localStorage.clear()");
await poserHabillage("sombre");
constater("Galerie ouverte en file:///, dix sections", (await evaluate("document.querySelectorAll('.galerie-section').length")) === 10);
constater("Habillage sombre par défaut", (await habillage()) === "sombre");

// 1. Sections en sombre
for (const id of SECTIONS) {
  await allerA(id);
  await capture(`sombre-${id}`);
}

// 2. Survol, focus, infobulles
await allerA("boutons");
await survoler(`[...document.querySelectorAll(".bouton.principal")].find((b) => b.textContent.includes("Nouvelle revue"))`);
await sleep(400);
await capture("sombre-survol-bouton");
await evaluate(`[...document.querySelectorAll(".bouton.secondaire")].find((b) => b.textContent.includes("Ouvrir")).focus()`);
await key("Tab");
await sleep(200);
await capture("sombre-focus-clavier");
constater("Anneau de focus visible au clavier", await evaluate("getComputedStyle(document.activeElement).boxShadow !== 'none'"));
await survoler(`${essai("barre")}.querySelectorAll("button")[0]`);
await sleep(700);
await capture("sombre-infobulle");
constater("Infobulle ouverte après le délai, raccourci rappelé", await evaluate(`!!document.querySelector(".infobulle") && document.querySelector(".infobulle").textContent.includes("Annuler") && !!document.querySelector(".infobulle .touche")`));
await survoler(`${essai("barre")}.querySelectorAll("button")[1]`);
await sleep(60);
constater("Infobulle du voisin immédiate (< 100 ms)", await evaluate(`[...document.querySelectorAll(".infobulle")].some((i) => i.textContent.includes("Rétablir"))`));
await capture("sombre-infobulle-voisin");
await mouse("mouseMoved", 5, 500);

// 3. Boutons : réussite et refus
await trois("transition-bouton-succes", () => click(essai("action-succes")), `!!${essai("action-succes")}.querySelector('path[d^="m5 12.5"]')`, { milieu: 120, duree: 600 });
await click(essai("action-refus"));
await sleep(960);
await capture("sombre-bouton-refus-secousse");

// 4. Listes
await allerA("champs");
await trois("transition-liste", async () => { const p = await center(`document.querySelector(".liste-declencheur")`); await mouse("mouseMoved", p.x, p.y); await mouse("mousePressed", p.x, p.y, { buttons: 1 }); await mouse("mouseReleased", p.x, p.y); }, "!!document.querySelector('.liste-options')", { milieu: 50, duree: 600 });
await key("ArrowDown");
await sleep(250);
await capture("sombre-liste-clavier");
await key("Escape");
await sleep(300);
constater("Liste fermée par Échap", await evaluate("!document.querySelector('.liste-options')"));
await click(`document.querySelector('.champ-cadre input[role="combobox"]')`);
await e.fill("co");
await sleep(400);
await capture("sombre-liste-recherche");
constater("Liste avec saisie : options filtrées, passage surligné", await evaluate("document.querySelectorAll('.liste-options .option').length > 0 && !!document.querySelector('.liste-options mark')"));
await key("Escape");
await sleep(300);

// 5. Menus
await allerA("menus");
await trois("transition-menu", () => click(essai("menu-exporter")), "!!document.querySelector('.menu')", { milieu: 50, duree: 600 });
await survoler(`[...document.querySelectorAll(".menu-element")].find((b) => b.textContent.includes("Image de la vue"))`);
await sleep(500);
await capture("sombre-sous-menu");
constater("Sous-menu ouvert au survol", await evaluate("document.querySelectorAll('.menu').length === 2"));
constater("Menus à la hauteur de leur contenu, sans défilement interne", await evaluate("[...document.querySelectorAll('.menu')].every((m) => m.scrollHeight <= m.clientHeight + 1)"));
await key("Escape");
await sleep(250);
constater("Échap ferme le sous-menu seul", await evaluate("document.querySelectorAll('.menu').length === 1"));
await key("Escape");
await sleep(300);
const cellule = await center(`${essai("zone-clic-droit")}.querySelectorAll("button")[1]`);
await mouse("mouseMoved", cellule.x, cellule.y);
await send("Input.dispatchMouseEvent", { type: "mousePressed", x: cellule.x, y: cellule.y, button: "right", buttons: 2, clickCount: 1 });
await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: cellule.x, y: cellule.y, button: "right", buttons: 0, clickCount: 1 });
await sleep(400);
await capture("sombre-menu-contextuel");
constater("Menu contextuel au clic droit", await evaluate("!!document.querySelector('.menu') && document.querySelector('.menu').textContent.includes('Commenter')"));
await key("Escape");
await sleep(300);

// 6. Fenêtre : entrée, Échap par couche, focus rendu
await allerA("couches");
await trois("transition-fenetre", () => click(essai("ouvrir-fenetre")), "!!document.querySelector('.fenetre')", { milieu: 80, duree: 900 });
constater("Focus piégé dans la fenêtre à l'ouverture", await evaluate("!!document.activeElement.closest('.fenetre')"));
await click(`document.querySelector(".fenetre .liste-declencheur")`);
await sleep(400);
await capture("sombre-fenetre-liste");
await key("Escape");
await sleep(300);
constater("Échap ferme la liste, la fenêtre reste", await evaluate("!document.querySelector('.liste-options') && !!document.querySelector('.fenetre')"));
await key("Escape");
await sleep(500);
constater("Second Échap ferme la fenêtre, focus rendu au bouton", await evaluate(`!document.querySelector('.fenetre') && document.activeElement === ${essai("ouvrir-fenetre")}`));
await evaluate("document.activeElement.blur()");
await toucher("?");
await until("!!document.querySelector('.fenetre')", 2000);
await sleep(400);
await key("Escape");
await sleep(500);
const rendu = await evaluate(`(() => { const a = document.activeElement; return { element: a.tagName + "." + a.className, anneau: getComputedStyle(a).boxShadow, infobulle: !!document.querySelector(".infobulle") }; })()`);
constater("Fenêtre ouverte sans déclencheur, fermée par Échap : focus à la zone principale, sans anneau ni infobulle", !(await evaluate("!!document.querySelector('.fenetre')")) && rendu.element.startsWith("MAIN") && rendu.anneau === "none" && !rendu.infobulle, JSON.stringify(rendu));
await key("Tab");
constater("Tab suivant : premier contrôle de la zone principale", await evaluate("!!document.activeElement.closest('main')"), await evaluate("document.activeElement.tagName + ' ' + (document.activeElement.textContent ?? '').slice(0, 30)"));
await evaluate(`${essai("ouvrir-carte")}.scrollIntoView({ block: "center", behavior: "instant" })`);
await sleep(300);
await evaluate("document.activeElement.blur()");
await toucher("?");
await until("!!document.querySelector('.fenetre')", 2000);
await sleep(400);
await key("Escape");
// Le voile en sortie couvre encore la page : la carte est ouverte par son bouton sans passer par le pointeur, comme la palette par Ctrl+K.
await evaluate(`${essai("ouvrir-carte")}.click()`);
await sleep(500);
const garde = await evaluate(`(() => { const a = document.activeElement; return { dansLaCarte: !!a.closest('[data-essai="carte-demo"]'), element: a.tagName + "." + String(a.className).split(" ")[0], fenetre: !!document.querySelector(".fenetre") }; })()`);
constater("Fenêtre fermée puis carte ouverte pendant sa sortie : le focus reste dans la carte", garde.dansLaCarte && !garde.fenetre, JSON.stringify(garde));
await key("Escape");
await sleep(400);

// 7. Cartes : survol, tolérance, glissement d'une cellule à l'autre
await survoler(essai("declencheur-bulle"));
await sleep(600);
await capture("sombre-bulle");
const carte = await center(`document.querySelector(".bulle")`);
await mouse("mouseMoved", carte.x, carte.y - 20);
await sleep(400);
constater("La carte reste ouverte quand la souris y entre", await evaluate("!!document.querySelector('.bulle')"));
await mouse("mouseMoved", 5, 500);
await sleep(500);
await survoler(`${essai("grille-bulle")}.querySelector('[data-cellule="1"]')`);
await sleep(600);
const avant = await evaluate(`document.querySelector(".bulle").getBoundingClientRect().left`);
await trois("transition-bulle-glisse", () => survoler(`${essai("grille-bulle")}.querySelector('[data-cellule="3"]')`), "document.querySelector('.bulle').textContent.includes('Cellule 4')", { milieu: 70, duree: 800 });
const apres = await evaluate(`document.querySelector(".bulle").getBoundingClientRect().left`);
constater("La carte glisse vers la cellule voisine sans se refermer", apres > avant, `${Math.round(avant)} px → ${Math.round(apres)} px`);
await mouse("mouseMoved", 5, 500);
await sleep(500);

// 8. Tiroir : repli en rail, poignée au clavier
await allerA("couches");
await evaluate(`${essai("cadre-tiroir")}.scrollIntoView({ block: "center", behavior: "instant" })`);
await sleep(300);
await trois("transition-tiroir", () => click(`${essai("cadre-tiroir")}.querySelector(".tiroir-actions button:last-child")`), `!!${essai("cadre-tiroir")}.querySelector(".tiroir.replie")`, { milieu: 70, duree: 800 });
constater("Tiroir replié en rail", await evaluate(`Math.round(${essai("cadre-tiroir")}.querySelector(".tiroir").getBoundingClientRect().width) === 48`));
await click(`${essai("cadre-tiroir")}.querySelector(".tiroir-rail button")`);
await sleep(700);
await evaluate(`${essai("cadre-tiroir")}.querySelector(".separateur").focus()`);
const largeur = await evaluate(`+${essai("cadre-tiroir")}.querySelector(".separateur").getAttribute("aria-valuenow")`);
await key("ArrowRight");
await key("ArrowRight");
await sleep(500);
constater("Poignée au clavier : + 32 px", (await evaluate(`+${essai("cadre-tiroir")}.querySelector(".separateur").getAttribute("aria-valuenow")`)) === largeur + 32);
await capture("sombre-tiroir-poignee");

// 9. Retours : compteur, messages, erreur
await allerA("retours");
await trois("transition-compteur", () => click(essai("compteur-plus")), "[...document.querySelectorAll('.compteur .lecteur')].some((s) => s.textContent.startsWith('19'))", { milieu: 250, duree: 1000 });
await trois("transition-messages", async () => { await click(essai("message-succes")); await click(essai("message-annuler")); await click(essai("message-erreur")); }, "document.querySelectorAll('.message').length === 3", { milieu: 60, duree: 800 });
constater("Trois messages empilés, l'erreur reste", await evaluate("document.querySelectorAll('.message').length === 3 && !!document.querySelector('.message.erreur[role=alert]')"));
await click(`[...document.querySelectorAll(".encart-erreur .bouton")].find((b) => b.textContent.includes("Voir le détail"))`);
await sleep(600);
await capture("sombre-erreur-detail");

// 10. Chargement
await allerA("chargement");
await click(essai("lancer-lecture"));
await sleep(800);
await capture("chargement-1-lecture");
await sleep(1000);
await capture("chargement-2-comparaison");
await sleep(1800);
await capture("chargement-3-prete");
constater("Avancement nommé par l'étape réelle", await evaluate("document.querySelector('.progression-libelle').textContent === 'Revue prête'"));

// 11. Étapes : changement d'étape par View Transitions
await allerA("transitions");
await trois("transition-etape", () => click(essai("etape-suivante")), `${essai("ecran-etape")}.textContent.includes("Étape 3")`, { milieu: 150, duree: 900, photos: true });
constater("Étape suivante affichée", await evaluate(`${essai("ecran-etape")}.textContent.includes("Étape 3")`));
for (const [sens, bouton, attendu] of [["arriere", `[...${essai("ecran-etape")}.parentElement.querySelectorAll(".bouton")].find((b) => b.textContent.includes("Précédent"))`, "Étape 2"], ["avant", essai("etape-suivante"), "Étape 3"]]) {
  const images = await cinq(`etape-cinq-${sens}`, () => click(bouton));
  const milieu = images[2];
  constater(`Changement d'étape (${sens}), image du milieu : une seule couche lisible`, milieu.double <= 0.1 && milieu.couches.some((c) => c.nom === "ecran" && c.nouveau >= 0.3) && (await evaluate(`${essai("ecran-etape")}.textContent.includes("${attendu}")`)), JSON.stringify(milieu.couches));
  constater(`Changement d'étape (${sens}), cinq images : jamais deux couches lisibles`, images.every((i) => i.double <= 0.1), images.map((i) => `${i.t} ms : ${i.couches.map((c) => `${c.nom} ${c.ancien}/${c.nouveau}`).join(", ")}`).join(" ; "));
}

// 12. Bascule d'habillage : dévoilement circulaire
await trois("transition-habillage", () => click(essai("basculer-habillage")), "document.documentElement.dataset.habillage === 'clair'", { milieu: 170, duree: 900, photos: true });
constater("Habillage clair après la bascule, retenu", (await habillage()) === "clair" && (await evaluate(`localStorage.getItem("comparateur-excel.habillage")`)) === "clair");

// 12 bis. Aucun geste perdu pendant une transition de vue : clic ou touche 100 ms après le départ, sans attendre la fin
const etapeAffichee = () => evaluate(`${essai("ecran-etape")}.querySelector("p").textContent.slice(0, 12)`);
const pendant = async (premier, second) => {
  await premier();
  const t0 = Date.now();
  await sleep(100);
  const capteur = await evaluate(`(() => { const r = ${essai("etape-suivante")}.getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2).tagName; })()`);
  await second();
  await sleep(700);
  return { capteur, delai: Date.now() - t0 - 700 };
};
const precedent = `[...${essai("ecran-etape")}.parentElement.querySelectorAll(".bouton")].find((b) => b.textContent.includes("Précédent"))`;
let geste = await pendant(() => click(precedent), () => click(essai("etape-suivante")));
constater("Clic 100 ms après le départ d'une transition d'étape : il agit", (await etapeAffichee()).startsWith("Étape 3 sur"), `pointeur capté par <${geste.capteur}> pendant la transition, clic rejoué ; ${await etapeAffichee()}`);
geste = await pendant(() => click(essai("basculer-habillage")), () => click(precedent));
constater("Clic 100 ms après le départ de la bascule d'habillage : il agit, l'habillage change", (await etapeAffichee()).startsWith("Étape 2 sur") && (await habillage()) === "sombre", `pointeur capté par <${geste.capteur}> ; ${await etapeAffichee()}, ${await habillage()}`);
await evaluate(`${essai("etape-suivante")}.focus()`);
geste = await pendant(() => toucher("Enter"), () => toucher("Enter"));
constater("Entrée 100 ms après le départ d'une transition d'étape : elle agit", (await etapeAffichee()).startsWith("Étape 4 sur"), await etapeAffichee());
constater("Pas d'erreur de transition abrégée (AbortError)", e.errors.length === 0, e.errors.join(" | "));
await poserHabillage("clair");

const relever = `((duree) => new Promise((fin) => {
  const zone = document.querySelector('[data-essai="sous-encart"]');
  const ecarts = { bascule: 0, pastille: 0, onglet: 0 };
  const pastilles = [];
  let images = 0;
  const t0 = performance.now();
  const pas = () => {
    const bouton = zone.querySelector(".bascule-bouton").getBoundingClientRect(), piste = zone.querySelector(".bascule-bouton").parentElement.getBoundingClientRect();
    ecarts.bascule = Math.max(ecarts.bascule, piste.top - bouton.top, bouton.bottom - piste.bottom, piste.left - bouton.left, bouton.right - piste.right);
    const pastille = zone.querySelector(".segmente-pastille"), choisi = pastille.parentElement.getBoundingClientRect(), p = pastille.getBoundingClientRect();
    ecarts.pastille = Math.max(ecarts.pastille, Math.abs(p.top - choisi.top));
    pastilles.push({ gauche: Math.round(p.left), choix: Math.round(choisi.left) });
    const trait = zone.querySelector(".onglet-indicateur"), onglet = trait.parentElement.getBoundingClientRect(), t = trait.getBoundingClientRect();
    ecarts.onglet = Math.max(ecarts.onglet, Math.abs(t.bottom - onglet.bottom));
    images++;
    if (performance.now() - t0 < duree) requestAnimationFrame(pas); else fin({ ecarts: Object.fromEntries(Object.entries(ecarts).map(([k, v]) => [k, Math.round(v * 10) / 10])), images, pastilles });
  };
  requestAnimationFrame(pas);
}))`.replace(/\n\s*/g, " ");
const pendantGeste = async (geste) => {
  await evaluate(`window.__releve = ${relever}(700); true`);
  await geste();
  return evaluate("window.__releve");
};
await allerA("choix");
// Sans ancrage du défilement, le contenu descend vraiment sous l'encart, comme dans l'application.
await evaluate("document.querySelector('.galerie-corps').style.overflowAnchor = 'none'; true");
let releve = await pendantGeste(() => click(essai("encart-choix")));
constater("Encart inséré au-dessus : bouton de bascule dans sa piste, pastille et trait sur leur choix, à chaque image", releve.ecarts.bascule <= 0.5 && releve.ecarts.pastille <= 0.5 && releve.ecarts.onglet <= 0.5, `écarts maximaux (px) ${JSON.stringify(releve.ecarts)} sur ${releve.images} images`);
const vueAvant = await evaluate(`document.querySelector('[data-essai="sous-encart"] .segmente [aria-checked="true"]').getBoundingClientRect().left`);
releve = await pendantGeste(() => click(`[...document.querySelectorAll('[data-essai="sous-encart"] .segmente button')].find((b) => b.textContent.includes("Synthèse"))`));
const premiere = releve.pastilles[1] ?? releve.pastilles[0], derniere = releve.pastilles.at(-1);
constater("Après le déplacement, un changement de choix fait glisser la pastille depuis l'ancien choix", Math.abs(premiere.gauche - vueAvant) <= 30 && derniere.gauche === derniere.choix && premiere.gauche !== derniere.gauche, `départ ${premiere.gauche} px (ancien choix ${Math.round(vueAvant)} px), arrivée ${derniere.gauche} px (choix ${derniere.choix} px)`);
releve = await pendantGeste(() => click(essai("encart-choix")));
constater("Encart retiré : rien ne rebondit", releve.ecarts.bascule <= 0.5 && releve.ecarts.pastille <= 0.5 && releve.ecarts.onglet <= 0.5, JSON.stringify(releve.ecarts));
await evaluate(`window.__course = new Promise((fin) => { const k = document.querySelector('[data-essai="sous-encart"] .bascule-bouton'); const v = []; const t0 = performance.now(); const pas = () => { v.push(Math.round(k.getBoundingClientRect().left - k.parentElement.getBoundingClientRect().left)); if (performance.now() - t0 < 600) requestAnimationFrame(pas); else fin(v); }; requestAnimationFrame(pas); }); true`);
await click(`document.querySelector('[data-essai="sous-encart"] .bascule-piste')`);
const course = await evaluate("window.__course");
constater("La bascule change d'état : le bouton traverse sa piste en ressort", course[0] !== course.at(-1) && course.some((x) => x !== course[0] && x !== course.at(-1)), `positions dans la piste (px) : ${[...new Set(course)].join(" → ")}`);

await evaluate(`(window.__piste = document.querySelector(".bascule-piste:not(:disabled)")).focus()`);
await key("Tab");
const apresPiste = await evaluate(`(() => { const a = document.activeElement; return { quitte: a.closest(".bascule") !== window.__piste.closest(".bascule"), element: a.tagName + "." + a.className.split(" ")[0], focalisables: document.querySelectorAll(".bascule-bouton[tabindex]").length }; })()`);
constater("Interrupteur : un seul arrêt de tabulation, le bouton animé n'est pas focalisable", apresPiste.quitte && apresPiste.focalisables === 0, JSON.stringify(apresPiste));

const infobulle = (texte) => `[...document.querySelectorAll(".infobulle")].some((i) => i.textContent.includes(${JSON.stringify(texte)}))`;
await allerA("couches");
await survoler(essai("ouvrir-carte-icone"));
await sleep(700);
const bulleAvant = await evaluate(infobulle("Affichage"));
await click(essai("ouvrir-carte-icone"));
// Sa sortie dure 90 ms (transitionSortie) : relevé à 150 ms.
await sleep(150);
const bulleTot = await evaluate(infobulle("Affichage"));
await sleep(600);
constater("Infobulle d'un bouton qui ouvre une carte : fermée dès l'ouverture, absente tant que la carte est ouverte", bulleAvant && !bulleTot && !(await evaluate(infobulle("Affichage"))) && (await evaluate(`!!${essai("carte-demo-icone")}`)), `avant : ${bulleAvant}, à 150 ms : ${bulleTot}`);
await key("Escape");
await sleep(400);
constater("Carte : Échap la ferme, le focus revient à son bouton", await evaluate(`!${essai("carte-demo-icone")} && document.activeElement === ${essai("ouvrir-carte-icone")}`));
await trois("transition-carte", () => click(essai("ouvrir-carte")), `!!${essai("carte-demo")}`, { milieu: 50, duree: 600 });
await capture("clair-carte");
constater("Carte : née de son bouton (placement bas), focus dans la carte", await evaluate(`(() => { const c = ${essai("carte-demo")}.getBoundingClientRect(), b = ${essai("ouvrir-carte")}.getBoundingClientRect(); return c.top >= b.bottom && !!document.activeElement.closest('[data-essai="carte-demo"]'); })()`));
await mouse("mouseMoved", 1500, 980);
await mouse("mousePressed", 1500, 980, { buttons: 1 });
await mouse("mouseReleased", 1500, 980);
await sleep(400);
constater("Carte : un clic dehors la ferme", await evaluate(`!${essai("carte-demo")}`));
await allerA("menus");
await survoler(essai("menu-colonne"));
await sleep(700);
const bulleMenu = await evaluate(infobulle("Actions de la colonne"));
await click(essai("menu-colonne"));
await sleep(700);
constater("Infobulle d'un bouton qui ouvre un menu : absente tant que le menu est ouvert", bulleMenu && (await evaluate("!!document.querySelector('.menu')")) && !(await evaluate(infobulle("Actions de la colonne"))), `infobulle avant : ${bulleMenu}`);
await key("Escape");
await sleep(400);
// Bouton amené au bas de la fenêtre : la carte n'a plus la place dessous et s'ouvre au-dessus.
await evaluate(`(() => { const z = document.querySelector(".galerie-corps"); const b = ${essai("ouvrir-carte")}; z.scrollTop += b.getBoundingClientRect().bottom - (innerHeight - 30); return true; })()`);
await sleep(300);
const bas = await evaluate(`(() => { const r = ${essai("ouvrir-carte")}.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
await mouse("mouseMoved", bas.x, bas.y);
await mouse("mousePressed", bas.x, bas.y, { buttons: 1 });
await mouse("mouseReleased", bas.x, bas.y);
await sleep(500);
await capture("clair-carte-replacee");
constater("Carte : sans place dessous, elle se replace au-dessus de son bouton, dans la fenêtre", await evaluate(`(() => { const c = ${essai("carte-demo")}.getBoundingClientRect(), b = ${essai("ouvrir-carte")}.getBoundingClientRect(); return c.bottom <= b.top && c.top >= 0; })()`), `bouton à ${Math.round(bas.y)} px du haut`);
await key("Escape");
await sleep(300);

// 13. Sections et couches en clair
await ouvrir();
constater("Habillage clair rétabli au rechargement", (await habillage()) === "clair");
for (const id of SECTIONS) {
  await allerA(id);
  await capture(`clair-${id}`);
}
await allerA("menus");
await click(essai("menu-exporter"));
await sleep(500);
await capture("clair-menu");
await key("Escape");
await sleep(300);
await allerA("couches");
await click(essai("ouvrir-fenetre"));
await sleep(700);
await capture("clair-fenetre");
await key("Escape");
await sleep(400);
await allerA("retours");
await click(essai("message-succes"));
await click(essai("message-annuler"));
await sleep(600);
await capture("clair-messages");
await survoler(`${essai("barre")}.querySelectorAll("button")[3]`);
await sleep(700);
await capture("clair-infobulle");

// 14. Contrastes AA dans les deux habillages
const contrastes = `(() => {
  const sonde = document.createElement("i");
  document.body.append(sonde);
  const rgba = (jeton) => { sonde.style.color = "var(--" + jeton + ")"; const m = getComputedStyle(sonde).color.match(/[\\d.]+/g).map(Number); return { r: m[0], g: m[1], b: m[2], a: m[3] ?? 1 }; };
  const poser = (haut, bas) => ({ r: haut.r * haut.a + bas.r * (1 - haut.a), g: haut.g * haut.a + bas.g * (1 - haut.a), b: haut.b * haut.a + bas.b * (1 - haut.a), a: 1 });
  const lum = (c) => [c.r, c.g, c.b].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const paires = [];
  for (const fond of ["fond", "surface", "surface-3", "champ-fond"]) for (const encre of ["encre", "encre-2", "encre-3", "accent", "titre", "favorable-encre", "defavorable-encre", "neutre-encre", "avertissement-encre", "info-encre"]) paires.push([encre, [fond], 4.5]);
  for (const ton of ["favorable", "defavorable", "neutre", "avertissement", "info"]) { paires.push([ton + "-encre", [ton + "-fond", "surface"], 4.5]); paires.push([ton, ["surface"], 3]); }
  paires.push(["sur-accent", ["accent-plein"], 4.5], ["sur-signal", ["signal"], 4.5], ["message-encre", ["message-fond"], 4.5], ["infobulle-encre", ["infobulle-fond"], 4.5], ["sur-sombre-encre-2", ["message-fond"], 4.5], ["accent", ["accent-fond", "surface"], 4.5], ["ligne-supprimee-encre", ["ligne-supprimee-fond", "surface"], 4.5], ["encre", ["cellule-modifiee-fond", "surface"], 4.5], ["encre", ["ligne-ajoutee-fond", "surface"], 4.5], ["piste-eteinte", ["surface"], 3], ["accent", ["surface"], 3]);
  const lignes = paires.map(([encre, fonds, seuil]) => { const bas = fonds.slice().reverse().reduce((acc, f) => acc ? poser(rgba(f), acc) : rgba(f), null); const r = ratio(poser(rgba(encre), bas), bas); return { paire: encre + " / " + fonds.join(" sur "), ratio: Math.round(r * 100) / 100, seuil }; });
  sonde.remove();
  return lignes;
})()`;
for (const valeur of ["clair", "sombre"]) {
  await poserHabillage(valeur);
  const lignes = await evaluate(contrastes);
  const faibles = lignes.filter((l) => l.ratio < l.seuil);
  constater(`Contrastes AA en ${valeur} : ${lignes.length} paires`, faibles.length === 0, faibles.map((l) => `${l.paire} ${l.ratio} < ${l.seuil}`).join(" ; "));
  console.log(`     plus faibles : ${lignes.sort((a, b) => a.ratio / a.seuil - b.ratio / b.seuil).slice(0, 4).map((l) => `${l.paire} ${l.ratio}`).join(" ; ")}`);
}

// 15. Parcours au clavier, sans souris
await allerA("champs");
await evaluate(`document.querySelector(".liste-declencheur").focus()`);
await toucher("Enter");
await sleep(300);
await key("ArrowDown");
await key("Enter");
await sleep(300);
constater("Clavier : liste ouverte par Entrée sur le choix courant, ↓ puis Entrée choisit le suivant", await evaluate(`document.querySelector(".liste-declencheur").textContent.includes("Hausse favorable")`));
await evaluate(`[...document.querySelectorAll(".champ")].find((c) => c.textContent.includes("Seuil de matérialité")).querySelector("input").focus()`);
await key("ArrowUp", 8);
await sleep(100);
constater("Clavier : Maj+↑ ajoute dix pas au nombre", await evaluate(`[...document.querySelectorAll(".champ")].find((c) => c.textContent.includes("Seuil de matérialité")).querySelector("input").value === "75"`));
await evaluate(`document.querySelector('.segmente [aria-checked="true"]').focus()`);
await key("ArrowRight");
await sleep(200);
constater("Clavier : choix segmenté par →", await evaluate(`document.querySelector('.segmente [aria-checked="true"]').textContent.includes("Synthèse")`));
await evaluate(`document.querySelector('.bascule-piste').focus()`);
await toucher(" ");
await sleep(200);
constater("Clavier : interrupteur par Espace", await evaluate(`document.querySelector('.bascule-piste').getAttribute("aria-checked") === "false"`));
await evaluate(`document.querySelector('[aria-label="Comparaisons"] [role="tab"][aria-selected="true"]').focus()`);
await key("ArrowRight");
await sleep(200);
constater("Clavier : onglet suivant par →", await evaluate(`document.querySelector('[aria-label="Comparaisons"] [role="tab"][aria-selected="true"]').textContent.includes("T_Risques")`));
await toucher("Delete");
await sleep(600);
constater("Clavier : Suppr ferme l'onglet, message avec Annuler", await evaluate(`![...document.querySelectorAll('[aria-label="Comparaisons"] [role="tab"]')].some((t) => t.textContent.includes("T_Risques")) && [...document.querySelectorAll(".message-action")].some((b) => b.textContent === "Annuler")`));
await evaluate(`document.querySelector('[aria-label="Comparaisons"] [role="tab"][aria-selected="true"]').focus()`);
await toucher("F10", 8);
await sleep(400);
constater("Clavier : Maj+F10 ouvre le menu de l'onglet", await evaluate("!!document.querySelector('.menu') && document.querySelector('.menu').textContent.includes('Renommer')"));
await key("Escape");
await sleep(300);
await evaluate(`${essai("menu-exporter")}.focus()`);
await toucher("Enter");
await sleep(400);
for (let i = 0; i < 6 && !(await evaluate(`document.activeElement.textContent.includes("Image de la vue")`)); i++) await key("ArrowDown");
await key("ArrowRight");
await sleep(400);
constater("Clavier : menu par Entrée, sous-menu par →", await evaluate("document.querySelectorAll('.menu').length === 2"));
await key("ArrowLeft");
await sleep(300);
await key("Escape");
await sleep(400);
constater("Clavier : ← ferme le sous-menu, Échap le menu, focus rendu", await evaluate(`!document.querySelector('.menu') && document.activeElement === ${essai("menu-exporter")}`));
await evaluate(`${essai("ouvrir-fenetre")}.focus()`);
await toucher("Enter");
await sleep(600);
for (let i = 0; i < 12; i++) await key("Tab");
// Un Tab qui atteint une borne du piège (span de Floating UI) est renvoyé dans la fenêtre l'instant d'après : relevé après ce renvoi.
await sleep(150);
constater("Clavier : Tab reste piégé dans la fenêtre", await evaluate("!!document.activeElement.closest('.fenetre')"), await evaluate("`fenêtres : ${document.querySelectorAll('.fenetre').length}, actif : ${document.activeElement.tagName}.${String(document.activeElement.className).split(' ')[0]} ${(document.activeElement.textContent ?? '').slice(0, 30)}`"));
// Échap par couche : si le dernier Tab a laissé une couche ouverte dans la fenêtre, le premier Échap la ferme.
for (let i = 0; i < 3 && (await evaluate("!!document.querySelector('.fenetre')")); i++) { await key("Escape"); await sleep(400); }
await evaluate("document.activeElement.blur()");
await toucher("?");
await sleep(600);
await capture("sombre-raccourcis");
constater("Clavier : « ? » ouvre la feuille des raccourcis", await evaluate("!!document.querySelector('.fenetre') && document.querySelector('.fenetre').textContent.includes('Raccourcis')"));
await key("Escape");
await sleep(300);

// 16. Mouvement réduit : fondu court, sans échelle ni glissement
await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
await ouvrir();
await allerA("couches");
await click(essai("ouvrir-fenetre"));
await sleep(40);
const transforme = await evaluate(`getComputedStyle(document.querySelector(".fenetre")).transform`);
await capture("reduit-fenetre-debut");
await sleep(300);
await capture("reduit-fenetre-fin");
constater("Mouvement réduit : la fenêtre entre sans échelle ni glissement", transforme === "none" || transforme === "matrix(1, 0, 0, 1, 0, 0)", transforme);
await key("Escape");
await allerA("vides");
await capture("reduit-vides");
await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "no-preference" }] });

// 17. Choix de mouvement des préférences posé avant le premier affichage (relevé dès le début du document)
const { identifier: sonde } = await send("Page.addScriptToEvaluateOnNewDocument", { source: "new MutationObserver((changes, o) => { if (document.documentElement.dataset.mouvement) { window.__mouvementPose = { valeur: document.documentElement.dataset.mouvement, racine: document.getElementById('root')?.childElementCount ?? -1 }; o.disconnect(); } }).observe(document, { attributes: true, subtree: true, attributeFilter: ['data-mouvement'] });" });
await evaluate(`localStorage.setItem("comparateur-excel.mouvement", JSON.stringify("reduit"))`);
await ouvrir();
const pose = await evaluate("window.__mouvementPose ?? null");
constater("Mouvement « réduit » des préférences posé avant le premier affichage", pose?.valeur === "reduit" && pose.racine <= 0, JSON.stringify(pose));
await send("Page.removeScriptToEvaluateOnNewDocument", { identifier: sonde });
await evaluate(`localStorage.removeItem("comparateur-excel.mouvement")`);

// 18. Écrans de 1366 × 768 et de 2560 × 1440, dans les deux habillages ; police réellement rendue
for (const [largeur, hauteur] of [[1366, 768], [2560, 1440]]) {
  await send("Emulation.setDeviceMetricsOverride", { width: largeur, height: hauteur, deviceScaleFactor: 1, mobile: false });
  for (const valeur of ["sombre", "clair"]) {
    await poserHabillage(valeur);
    for (const id of ["fondations", "boutons", "couches", "transitions"]) {
      await allerA(id);
      await capture(`ecran-${largeur}-${valeur}-${id}`);
    }
  }
  constater(`Écran ${largeur} × ${hauteur} : aucun défilement horizontal`, await evaluate("[...document.querySelectorAll('.galerie-corps, body')].every((e) => e.scrollWidth <= e.clientWidth)"));
}
await send("Emulation.setDeviceMetricsOverride", { width: 1600, height: 1000, deviceScaleFactor: 1, mobile: false });
await send("DOM.enable");
await send("CSS.enable");
const { root } = await send("DOM.getDocument");
const polices = [];
for (const selecteur of [".galerie-entete p", ".galerie-entete h1"]) {
  const { nodeId } = await send("DOM.querySelector", { nodeId: root.nodeId, selector: selecteur });
  const { fonts } = await send("CSS.getPlatformFontsForNode", { nodeId });
  polices.push(`${selecteur} → ${fonts.map((f) => `${f.familyName} (${f.glyphCount} glyphes)`).join(", ")}`);
}
constater("Police rendue relevée (pile Aptos, Segoe UI Variable, Segoe UI)", polices.length === 2, polices.join(" ; "));

constater("Aucune erreur dans la page", e.errors.length === 0, e.errors.join(" | "));
await e.close();
console.log(`\n${constats.filter((c) => c.startsWith("OK")).length} constats OK sur ${constats.length} ; captures : ${dossier}`);
