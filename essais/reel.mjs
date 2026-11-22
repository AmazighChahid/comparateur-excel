// node essais\reel.mjs <phase> : preparer, sonde, ecriture (constats 1, 2, 3, 5, 6, 7, 12), session (9, 10), chemin (4, 8), complet (12), exemple (11), ranger ; « tout » les enchaîne, sonde exceptée.
import { execFile, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFile, copyFile, cp, mkdir, readdir, readFile, rm, utimes, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { sleep } from "./cdp.mjs";

const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const PORT = 9354;
const projet = fileURLToPath(new URL("..", import.meta.url)).replace(/\\$/, "");
const atelier = `${process.env.LOCALAPPDATA}\\Temp\\cmpxl-l13`;
const url = (chemin) => `file:///${chemin.replace(/\\/g, "/").replace(/ /g, "%20")}`;
const page = url(`${atelier}\\dist\\index.html`);
// Edge refuse tout dossier sous %LOCALAPPDATA%, jonction comprise (« il contient des fichiers du système ») : la copie du jeu d'essai est posée hors d'AppData, dans un dossier propre au lot.
const essais = `${process.env.USERPROFILE}\\cmpxl-l13-essai`;
const dossier = `${essais}\\Suivi ATLAS`;
const complet = `${essais}\\Complet`;
const captures = `${atelier}\\captures`;
const journal = `${atelier}\\constats.txt`;
const NOMS = { "08": "Suivi coûts projet ATLAS - 2026-08.xlsx", "09": "Suivi coûts projet ATLAS - 2026-09.xlsx", "10": "Suivi coûts projet ATLAS - 2026-10.xlsx" };
const PROTEGE = "Suivi coûts projet ATLAS - 2026-10 protégé.xlsx";
const COMPLET = "Classeur complet.xlsm", PRECEDENT = "Classeur complet - précédent.xlsm";
// OneDrive réécrit les classeurs et change leur date : les copies prennent les dates du jeu d'essai, dans l'ordre des mois.
const DATES = { "08": "2026-09-04T17:30:00", "09": "2026-10-05T17:30:00", "10": "2026-11-04T17:30:00" };
const CTRL = 2;
const CODES = { Enter: [13, "Enter", "\r"], Escape: [27, "Escape"], f: [70, "KeyF", "f"], s: [83, "KeyS", "s"] };

/* ─────────── Constats ─────────── */
let echecs = 0;
const constater = async (n, libelle, vrai, detail = "") => {
  const ligne = `${vrai ? "VU    " : "DÉFAUT"} [${n}] ${libelle}${detail !== "" ? ` : ${typeof detail === "string" ? detail : JSON.stringify(detail)}` : ""}`;
  if (!vrai) echecs++;
  console.log(ligne);
  await appendFile(journal, ligne + "\n");
};
const noter = async (texte) => { console.log("       " + texte); await appendFile(journal, "       " + texte + "\n"); };
const empreinte = async (chemin) => createHash("sha256").update(await readFile(chemin)).digest("hex").slice(0, 16);
const copies = async (dans, nom) => {
  const base = nom.replace(/\.(xlsx|xlsm)$/i, "");
  return existsSync(`${dans}\\_backup`) ? (await readdir(`${dans}\\_backup`)).filter((n) => n.startsWith(base + "_")).sort((a, b) => Number(/_v(\d+)\./.exec(a)?.[1]) - Number(/_v(\d+)\./.exec(b)?.[1])) : [];
};

/* ─────────── PowerShell : reel-fenetre.ps1 et verifier-excel.ps1 ─────────── */
const powershell = (script, parametres) => new Promise((resolve) => {
  const args = ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", `${projet}\\essais\\${script}`];
  for (const [k, v] of Object.entries(parametres)) args.push(`-${k}`, String(v));
  execFile("powershell", args, { encoding: "utf8", maxBuffer: 1 << 24 }, (erreur, sortie, flux) => {
    // verifier-excel.ps1 écrit un JSON sur plusieurs lignes ; reel-fenetre.ps1 un JSON d'une ligne, en dernier.
    const json = sortie.slice(sortie.search(/^\{/m));
    try { resolve({ code: erreur?.code ?? 0, ...JSON.parse(json) }); } catch { resolve({ code: erreur?.code ?? 0, erreur: `sortie illisible : ${sortie} ${flux}` }); }
  });
});
const fenetre = (action, parametres = {}) => powershell("reel-fenetre.ps1", { Action: action, ...parametres });
const verifierExcel = (chemin) => powershell("verifier-excel.ps1", { Classeur: chemin });
const sain = (v) => v.code === 0 && v.repare === false && !v.erreur;
const resume = (v) => ({ code: v.code, repare: v.repare, erreur: v.erreur, onglets: v.onglets?.map((o) => `${o.nom}:${o.visibilite}`), tableaux: v.tableaux?.map((t) => t.nom), tcd: v.tcd?.length, connexions: v.connexions, vba: v.vba });

/** Excel à soi qui garde le classeur ouvert en écriture jusqu'au signal ; rend son PID et la fonction qui le ferme. */
const tenirDansExcel = async (classeur) => {
  const signal = `${atelier}\\signal-excel`;
  await rm(signal, { force: true });
  const enfant = spawn("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", `${projet}\\essais\\reel-fenetre.ps1`, "-Action", "ExcelTenir", "-Classeur", classeur, "-Signal", signal], { stdio: ["ignore", "pipe", "pipe"] });
  let sortie = "";
  enfant.stdout.on("data", (d) => { sortie += d; });
  enfant.stderr.on("data", (d) => { sortie += d; });
  const fin = new Promise((resolve) => enfant.on("exit", (code) => resolve(code)));
  for (let i = 0; i < 300 && !/PID \d+/.test(sortie); i++) await sleep(100);
  const pid = Number(/PID (\d+)/.exec(sortie)?.[1]);
  if (!pid) throw new Error(`Excel n'a pas ouvert « ${classeur} » : ${sortie}`);
  await sleep(1500);
  return { pid, fermer: async () => { await writeFile(signal, ""); const code = await fin; return { code, sortie: sortie.trim().split(/\r?\n/).at(-1) }; } };
};

/* ─────────── Edge avec fenêtre, piloté par DevTools ─────────── */
async function ouvrirEdge(profil, args = []) {
  try { await fetch(`http://127.0.0.1:${PORT}/json/version`); throw new Error(`Le port ${PORT} répond déjà : un Edge d'essai est resté ouvert.`); } catch (e) { if (e.message.startsWith("Le port")) throw e; }
    const enfant = spawn(EDGE, [`--remote-debugging-port=${PORT}`, `--user-data-dir=${profil}`, "--allow-file-access-from-files", "--no-first-run", "--no-default-browser-check", "--disable-sync", "--window-size=1600,1000", "--window-position=60,40", "--disable-features=CalculateNativeWinOcclusion", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding", ...args, "about:blank"], { stdio: "ignore" });
  let cibles;
  for (let i = 0; i < 100 && !cibles; i++) { try { cibles = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).filter((c) => c.type === "page"); if (!cibles.length) cibles = null; } catch { await sleep(200); } }
  if (!cibles) throw new Error("Edge ne répond pas sur le port de débogage");
  const ws = new WebSocket(cibles[0].webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let suivant = 0;
  const attente = new Map(), erreurs = [], dialogues = [];
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && attente.has(msg.id)) { const p = attente.get(msg.id); attente.delete(msg.id); if (msg.error) p.reject(new Error(msg.error.message)); else p.resolve(msg.result); }
    else if (msg.method === "Runtime.exceptionThrown") erreurs.push("exception : " + (msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text).split("\n")[0]);
    else if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error") erreurs.push("console.error : " + msg.params.args.map((a) => a.value ?? a.description ?? "").join(" ").slice(0, 300));
    else if (msg.method === "Page.javascriptDialogOpening") { dialogues.push(msg.params.type); void send("Page.handleJavaScriptDialog", { accept: true }).catch(() => {}); }
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => { const id = ++suivant; attente.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); });
  for (const d of ["Page", "Runtime"]) await send(`${d}.enable`);
  const evaluate = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: false });
    if (r.exceptionDetails) throw new Error("dans la page : " + (r.exceptionDetails.exception?.description ?? r.exceptionDetails.text));
    return r.result.value;
  };
  const until = async (expression, delai = 8000) => {
    const fin = Date.now() + delai;
    while (Date.now() < fin) { const v = await evaluate(`(() => { try { return ${expression}; } catch { return false; } })()`).catch(() => null); if (v) return v; await sleep(60); }
    return null;
  };
  const souris = (type, x, y, extra = {}) => send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : extra.buttons ?? 0, clickCount: 1, ...extra });
  /** Clic de souris envoyé par DevTools (geste d'utilisateur pour la page) au centre de l'élément, amené à l'écran s'il n'y est pas. */
  const cliquer = async (cible) => {
    const r = await evaluate(`(() => { const x = ${cible}; if (!x) return null; let r = x.getBoundingClientRect(); if (r.bottom > innerHeight || r.top < 0 || r.right > innerWidth || r.left < 0) { x.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" }); r = x.getBoundingClientRect(); } return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
    if (!r) throw new Error("élément introuvable : " + cible);
    await souris("mouseMoved", r.x, r.y);
    await souris("mousePressed", r.x, r.y, { buttons: 1 });
    await souris("mouseReleased", r.x, r.y);
    await sleep(150);
  };
  const toucher = async (nom, modifiers = 0) => {
    const [code, codeNom, car] = CODES[nom];
    const avecTexte = car && !(modifiers & CTRL);
    await send("Input.dispatchKeyEvent", { type: avecTexte ? "keyDown" : "rawKeyDown", key: nom, code: codeNom, windowsVirtualKeyCode: code, modifiers, ...(avecTexte ? { text: car } : {}) });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: nom, code: codeNom, windowsVirtualKeyCode: code, modifiers });
    await sleep(90);
  };
  const capture = async (nom) => writeFile(`${captures}\\${nom}.png`, Buffer.from((await send("Page.captureScreenshot", { format: "png" })).data, "base64"));
  const aller = async (adresse) => { await send("Page.navigate", { url: adresse }); await until("document.readyState === 'complete'"); };
  /** Fermeture : Browser.close, puis arrêt par le PID lancé s'il reste. */
  const fermer = async () => {
    try { await send("Browser.close"); } catch { /* déjà fermé */ }
    const fin = Date.now() + 8000;
    while (enfant.exitCode === null && Date.now() < fin) await sleep(200);
    if (enfant.exitCode === null) await new Promise((resolve) => execFile("taskkill", ["/PID", String(enfant.pid), "/F"], () => resolve()));
    await sleep(1500);
  };
  return { pid: enfant.pid, send, evaluate, until, souris, cliquer, toucher, capture, aller, fermer, erreurs, dialogues };
}

/* ─────────── Gestes de l'application ─────────── */
const texte = (s) => JSON.stringify(s);
const essai = (nom) => `document.querySelector('[data-essai="${nom}"]')`;
const option = (conteneur, cle) => `[...document.querySelectorAll('${conteneur} .ec-option')].find((o) => o.dataset.cle === ${texte(cle)})`;
const parTexte = (selecteur, contenu) => `[...document.querySelectorAll('${selecteur}')].find((x) => x.textContent.includes(${texte(contenu)}))`;
const etat = (e) => e.evaluate(`${essai("etat-enregistrement")}?.dataset.etat ?? null`);
const transition = () => sleep(450);

function gestes(e) {
  const exiger = async (libelle, expression, delai = 10000) => {
    const v = await e.until(expression, delai);
    if (!v) { await e.capture(`echec-${Date.now()}`); throw new Error(`${libelle} (jamais vrai : ${expression})`); }
    return v;
  };
  const suivant = async (id) => {
    for (let k = 0; k < 3 && !(await e.evaluate(`!!${essai(`etape-${id}`)}`)); k++) { await e.cliquer(essai("etape-suivante")); await e.until(`!!${essai(`etape-${id}`)}`, 5000); }
    await exiger(`étape « ${id} »`, `!!${essai(`etape-${id}`)}`);
    await transition();
  };
  /** Nouvelle revue : classeur principal, tableau, classeur comparé, puis étapes proposées jusqu'à l'écran de revue. */
  const monter = async (principal, tableau, compare) => {
    await e.cliquer(option('[data-essai="classeurs"]', principal));
    await exiger("classeur lu : « Nouvelle revue » proposé", `!!${essai("nouvelle-revue")}`, 20000);
    await e.cliquer(essai("nouvelle-revue"));
    await exiger("étape tableau", `!!${essai("etape-tableau")}`);
    await transition();
    await e.cliquer(option('[data-essai="tableaux-principal"]', tableau));
    await suivant("version");
    await e.cliquer(option('[data-essai="classeurs-compares"]', compare));
    await exiger("tableau repris dans le classeur comparé", `!!${essai("tableau-repris")}`, 20000);
    await suivant("colonnes");
    await suivant("pivot");
    await exiger("pivot proposé", `!!document.querySelector('[data-essai="candidats-pivot"] .ec-option.choisie')`);
    await e.cliquer(essai("etape-suivante"));
    await exiger("écran de revue", `!!${essai("grille")} && !!document.querySelector(".rv-barre")`, 20000);
    await sleep(1200);
  };
  const ecart = (rang) => `[...document.querySelectorAll('[data-essai="ecart-volet"]')].sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)[${rang}]`;
  /** Commentaire posé dans le volet sur le rang-ième écart (un rang par commentaire : un même écart garderait le dernier). */
  const commenter = async (rang, contenu) => {
    const astuce = await e.evaluate(`!!${essai("astuce")}`);
    if (astuce) await e.cliquer(`${essai("astuce")}.querySelector("button")`);
    const nom = await e.evaluate(`(() => { const x = ${ecart(rang)}; return x.dataset.cle + " · " + x.dataset.colonne; })()`);
    await e.cliquer(`${ecart(rang)}.querySelector(".vl-tete")`);
    await exiger("écart déplié", `!!${essai("detail-ecart")}`);
    const zone = `document.querySelector('[data-essai="saisie-commentaire"] textarea')`;
    for (let i = 0; i < 6 && !(await e.evaluate(`document.activeElement === ${zone}`)); i++) { await sleep(300); await e.cliquer(zone); }
    await exiger("zone de commentaire active", `document.activeElement === ${zone}`);
    await e.send("Input.insertText", { text: contenu });
    await e.toucher("Enter", CTRL);
    await exiger("commentaire validé", `!${essai("detail-ecart")}`);
    await e.evaluate("document.activeElement?.blur()");
    await exiger("état brouillon", `${essai("etat-enregistrement")}?.dataset.etat === "brouillon"`, 4000);
    return nom;
  };
  /** Incident d'enregistrement tel qu'il est à l'écran, détail brut déplié. */
  const incident = async () => {
    const voir = parTexte('[data-essai="incident"] button', "Voir le détail");
    if (await e.evaluate(`!!${voir}`)) { await e.cliquer(voir); await sleep(500); }
    return e.evaluate(`(() => { const x = ${essai("incident")}; if (!x) return null; return { titre: x.querySelector("strong")?.innerText, message: x.querySelector(".erreur-corps p")?.innerText, detail: x.querySelector(".erreur-detail pre")?.innerText ?? null, replis: [...x.querySelectorAll(".rv-replis button")].map((b) => b.innerText) }; })()`);
  };
  const messages = () => e.evaluate(`[...document.querySelectorAll(".message")].map((m) => m.innerText.replace(/\\s+/g, " ").trim())`);
  const brouillonGarde = (nom) => e.evaluate(`new Promise((ok) => { const r = indexedDB.open("comparateur-excel"); r.onsuccess = () => { try { const g = r.result.transaction("brouillons").objectStore("brouillons").get(${texte(nom)}); g.onsuccess = () => ok(!!g.result); g.onerror = () => ok("erreur : " + g.error); } catch (x) { ok("erreur : " + x.message); } }; r.onerror = () => ok("erreur : " + r.error); })`);
  /** Enregistrer cliqué ; rend la durée jusqu'à l'état attendu, ou null. */
  const enregistrer = async (attendu = ["propre"], delai = 60000) => {
    const t0 = Date.now();
    await e.cliquer(essai("enregistrer"));
    const fin = Date.now() + delai;
    let lu = null;
    while (Date.now() < fin) { lu = await etat(e); if (attendu.includes(lu) || (await e.evaluate(`!!document.querySelector(".rv-retouches li")`))) break; await sleep(25); }
    return { duree: Date.now() - t0, etat: lu };
  };
  /** Fenêtre de choix du dossier ouverte par un clic de la page, pilotée par reel-fenetre.ps1 ; puis demande d'Edge accordée si elle paraît. */
  const choisirDossier = async (bouton, chemin, n) => {
    await e.cliquer(bouton);
    const choix = await fenetre("Dossier", { Processus: e.pid, Chemin: chemin, Delai: 20 });
    await noter(`[${n}] fenêtre de choix : ${JSON.stringify(choix)}`);
    if (choix.code) throw new Error(`fenêtre de choix non pilotée : ${choix.erreur}`);
    // Après le choix, Edge demande « Autorisez ce site à modifier des fichiers ? » (Autoriser / Ne pas autoriser).
    return accorder(n, ACCORD, 10);
  };
  /** Demande d'Edge (autoriser la modification…) : texte relevé, bouton actionné par l'automatisation de l'interface (InvokePattern). */
  const accorder = async (n, motif, delai = 10) => {
    const r = await fenetre("Bouton", { Processus: e.pid, Nom: motif, Delai: delai });
    await noter(`[${n}] demande d'Edge : ${r.code ? "aucune (" + r.erreur + ")" : `« ${r.question} » → ${r.bouton}`}${r.code ? " ; boutons vus : " + (r.boutons ?? []).join(" | ") : ""}`);
    return r;
  };
  return { exiger, suivant, monter, commenter, incident, messages, brouillonGarde, enregistrer, choisirDossier, accorder };
}

/** Bouton de la demande d'Edge « Autorisez ce site à modifier des fichiers ? » (l'autre est « Ne pas autoriser »). */
const ACCORD = "^Autoriser$";

/* ─────────── Phases ─────────── */
async function preparer() {
  for (const d of [essais, `${atelier}\\essai`, captures, `${atelier}\\profil`, `${atelier}\\profil-exemple`, `${atelier}\\outil`]) await rm(d, { recursive: true, force: true });
  await rm(journal, { force: true });
  await mkdir(dossier, { recursive: true });
  await mkdir(complet, { recursive: true });
  await mkdir(captures, { recursive: true });
  for (const [mois, nom] of Object.entries(NOMS)) {
    await copyFile(`${projet}\\essais\\jeu-essai\\${nom}`, `${dossier}\\${nom}`);
    await utimes(`${dossier}\\${nom}`, new Date(DATES[mois]), new Date(DATES[mois]));
  }
  await copyFile(`${projet}\\essais\\jeu-essai\\Complet\\${COMPLET}`, `${complet}\\${COMPLET}`);
  await copyFile(`${projet}\\essais\\jeu-essai\\Complet\\${COMPLET}`, `${complet}\\${PRECEDENT}`);
  await noter(`préparé : ${dossier} ; ${complet}`);
}

/** Sonde : la fenêtre de choix et la demande d'Edge se pilotent-elles ? Arbre relevé à chaque étape. */
async function sonde() {
  const e = await ouvrirEdge(`${atelier}\\profil-sonde`);
  try {
    await e.aller(page);
    await e.until(`!!document.querySelector(".ac-chemin input")`);
    await sleep(1500);
    await e.cliquer(parTexte("button", "Choisir le dossier"));
    await sleep(2500);
    const arbre = await fenetre("Arbre", { Processus: e.pid });
    await writeFile(`${atelier}\\sonde-arbre-1.txt`, (arbre.arbre ?? [arbre.erreur]).join("\n"));
    const choix = await fenetre("Dossier", { Processus: e.pid, Chemin: dossier, Delai: 10 });
    console.log(JSON.stringify(choix));
    await sleep(2500);
    const arbre2 = await fenetre("Arbre", { Processus: e.pid });
    await writeFile(`${atelier}\\sonde-arbre-2.txt`, (arbre2.arbre ?? [arbre2.erreur]).join("\n"));
    await e.capture("sonde-apres-choix");
    console.log(await e.evaluate(`document.body.innerText.slice(0, 600)`));
  } finally {
    await e.fermer();
    await rm(`${atelier}\\profil-sonde`, { recursive: true, force: true });
  }
}

/** Constats 1, 2, 3, 5, 6, 7 et la durée du 12 sur le classeur 10. */
async function ecriture() {
  const e = await ouvrirEdge(`${atelier}\\profil`);
  const g = gestes(e);
  const principal = `${dossier}\\${NOMS["10"]}`;
  try {
    await e.aller(page);
    await e.evaluate(`localStorage.setItem("comparateur-excel.aide.visite", "true"); localStorage.setItem("comparateur-excel.aide.astuces", JSON.stringify("clicDroit,versions,glisser")); true`);
    await e.aller(page);
    // L'accueil se recompose quand la lecture par chemin est sondée (champ ajouté au-dessus) : le clic attend la mise en page finale.
    await g.exiger("accueil", `!!document.querySelector(".ac-chemin input")`);
    await sleep(1500);

    // 1. Choisir le dossier → fenêtre du système → dossier de l'atelier → classeurs listés
    const demande1 = await g.choisirDossier(parTexte("button", "Choisir le dossier"), dossier, 1);
    await g.exiger("classeurs listés", `document.querySelectorAll('[data-essai="classeurs"] .ec-option').length === 3`, 10000);
    const liste = await e.evaluate(`[...document.querySelectorAll('[data-essai="classeurs"] .ec-option')].map((o) => o.innerText.replace(/\\s+/g, " "))`);
    await e.capture("1-dossier-choisi");
    await constater(1, "« Choisir le dossier » → fenêtre du système (MSAA) → « Autoriser » d'Edge (UIA) → classeurs listés", liste.length === 3 && !demande1.code, `${liste.join(" | ")} ; demande d'Edge : ${demande1.question ?? demande1.erreur}`);

    // 2. Revue 10 contre 09, un commentaire, Enregistrer : écriture directe et copie v1
    await g.monter(NOMS["10"], "T_CAT", NOMS["09"]);
    const c1 = await g.commenter(0, "L13 : premier commentaire, écriture directe");
    const avant1 = await empreinte(principal);
    const r1 = await g.enregistrer();
    await e.capture("2-enregistre");
    const copies1 = await copies(dossier, NOMS["10"]);
    const v1 = copies1.find((n) => /_\d{8}-\d{4}_v1\.xlsx$/.test(n));
    const v1Identique = !!v1 && (await empreinte(`${dossier}\\_backup\\${v1}`)) === avant1;
    const apres1 = await empreinte(principal);
    const verif1 = await verifierExcel(principal);
    await constater(2, "écriture directe : classeur 10 du dossier modifié, onglets Revue et Revue_Param", apres1 !== avant1 && verif1.onglets?.some((o) => o.nom === "Revue") && verif1.onglets?.some((o) => o.nom === "Revue_Param"), { commentaire: c1, empreinte: `${avant1} → ${apres1}` });
    await constater(2, "copie d'avant dans _backup, nommée <nom>_<AAAAMMJJ-HHMM>_v1.xlsx, identique octet pour octet", v1Identique, copies1.join(", "));
    await constater(2, "verifier-excel.ps1 : classeur sain", sain(verif1), resume(verif1));
    await constater(2, "état « enregistré »", r1.etat === "propre", `${r1.etat} ; pastille « ${await e.evaluate(`${essai("etat-enregistrement")}.innerText`)} » ; messages : ${(await g.messages()).join(" | ")}`);
    await constater(12, "durée clic → « enregistré », classeur 10 (première écriture)", r1.etat === "propre", `${r1.duree} ms`);

    // 3. Seconde écriture : copie v2, les deux commentaires dans T_Revue
    await sleep(1500);
    const c2 = await g.commenter(1, "L13 : second commentaire, seconde écriture");
    const avant2 = await empreinte(principal);
    const r2 = await g.enregistrer();
    await e.capture("3-seconde-ecriture");
    const copies2 = await copies(dossier, NOMS["10"]);
    const v2 = copies2.find((n) => /_v2\.xlsx$/.test(n));
    const verif2 = await verifierExcel(principal);
    const lus2 = await fenetre("ExcelLire", { Classeur: principal, Tableau: "T_Revue", Colonne: "Commentaire" });
    await constater(3, "seconde écriture : copie _v2 = classeur d'avant", !!v2 && (await empreinte(`${dossier}\\_backup\\${v2}`)) === avant2 && r2.etat === "propre", `${copies2.join(", ")} ; ${r2.duree} ms`);
    await constater(3, "classeur sain", sain(verif2), resume(verif2));
    await constater(3, "les deux commentaires dans T_Revue", (lus2.valeurs ?? []).some((v) => v.includes("premier commentaire")) && (lus2.valeurs ?? []).some((v) => v.includes("second commentaire")), { lignes: lus2.lignes, commentaires: lus2.valeurs, erreur: lus2.erreur, ecarts: [c1, c2] });

    // 5. Classeur ouvert dans Excel : refus, message mot pour mot, brouillon gardé, classeur intact ; Excel fermé : écrit
    const excel = await tenirDansExcel(principal);
    await noter(`[5] Excel du lot, PID ${excel.pid}, tient « ${NOMS["10"]} » ouvert en écriture`);
    await g.commenter(2, "L13 : troisième commentaire, classeur ouvert dans Excel");
    const avant5 = await empreinte(principal);
    const copiesAvant5 = await copies(dossier, NOMS["10"]);
    const r5 = await g.enregistrer(["refuse", "propre"]);
    await sleep(600);
    const inc5 = await g.incident();
    await e.capture("5-refus-excel-ouvert");
    const copiesApres5 = await copies(dossier, NOMS["10"]);
    const garde5 = await g.brouillonGarde(NOMS["10"]);
    await constater(5, "classeur ouvert dans Excel : état « refusé »", r5.etat === "refuse", `${r5.etat} en ${r5.duree} ms`);
    await constater(5, "message exact à l'écran", !!inc5, inc5);
    await constater(5, "brouillon gardé dans le navigateur", garde5 === true, String(garde5));
    await constater(5, "classeur intact", (await empreinte(principal)) === avant5, `copies avant : ${copiesAvant5.length}, après : ${copiesApres5.length} (${copiesApres5.slice(copiesAvant5.length).join(", ") || "aucune nouvelle"})`);
    const ferme5 = await excel.fermer();
    await noter(`[5] Excel fermé : ${JSON.stringify(ferme5)}`);
    await sleep(1000);
    const r5b = await g.enregistrer();
    await e.capture("5-ecrit-apres-fermeture");
    await constater(5, "Excel fermé, Enregistrer : écrit", r5b.etat === "propre" && (await empreinte(principal)) !== avant5, `${r5b.etat} en ${r5b.duree} ms ; copies : ${(await copies(dossier, NOMS["10"])).join(", ")}`);

    // 6. Classeur modifié entre-temps par Excel : l'outil relit, le dit, la modification reste
    const modif = await fenetre("ExcelCellule", { Classeur: principal, Tableau: "T_CAT", ColonneCle: "Code WBS", Cle: "ATL-6.2.1", Colonne: "Commentaire", Valeur: "Modifié dans Excel (L13)" });
    await noter(`[6] cellule changée par Excel : ${JSON.stringify(modif)}`);
    await g.commenter(3, "L13 : quatrième commentaire, après modification dans Excel");
    const r6 = await g.enregistrer();
    const msg6 = await g.messages();
    await e.capture("6-classeur-modifie");
    const relu6 = await fenetre("ExcelLire", { Classeur: principal, Tableau: "T_CAT", ColonneCle: "Code WBS", Cle: "ATL-6.2.1", Colonne: "Commentaire" });
    const verif6 = await verifierExcel(principal);
    await constater(6, "l'outil relit le classeur et le dit", msg6.some((m) => m.includes("a changé depuis sa lecture")), msg6.join(" | "));
    await constater(6, "modification d'Excel toujours dans le classeur après l'écriture de la revue", r6.etat === "propre" && relu6.valeur === "Modifié dans Excel (L13)" && sain(verif6), { etat: r6.etat, valeur: relu6.valeur, erreur: relu6.erreur, verif: resume(verif6) });

    // 7. Onglet Revue retouché : avertissement qui cite la colonne ; refus → rien d'écrit ; accord → écrit, sain
    const colonne = await fenetre("ExcelColonne", { Classeur: principal, Tableau: "T_Revue", Colonne: "Suivi L13" });
    await noter(`[7] colonne ajoutée par Excel : ${JSON.stringify(colonne)}`);
    await g.commenter(4, "L13 : cinquième commentaire, onglet Revue retouché");
    const avant7 = await empreinte(principal);
    const copiesAvant7 = (await copies(dossier, NOMS["10"])).length;
    const r7 = await g.enregistrer(["propre", "refuse", "brouillon"]);
    const fenetre7 = await g.exiger("fenêtre des retouches", `(() => { const l = [...document.querySelectorAll(".rv-retouches li")].map((x) => x.innerText); return l.length ? { titre: document.querySelector('[role="dialog"] h2')?.innerText ?? null, retouches: l, boutons: [...document.querySelectorAll('[role="dialog"] button')].map((b) => b.innerText).filter(Boolean) } : null; })()`, 15000);
    await e.capture("7-retouches");
    await constater(7, "avertissement qui cite la colonne, accord demandé", fenetre7.retouches.some((r) => r.includes("Suivi L13")), fenetre7);
    await e.cliquer(parTexte('[role="dialog"] button', "Garder le brouillon"));
    await sleep(1500);
    await constater(7, "refus → rien n'est écrit", (await empreinte(principal)) === avant7 && (await copies(dossier, NOMS["10"])).length === copiesAvant7, `état ${await etat(e)} ; messages : ${(await g.messages()).join(" | ")} ; durée jusqu'à la fenêtre ${r7.duree} ms`);
    await g.enregistrer(["propre"], 3000);
    await g.exiger("fenêtre des retouches de nouveau", `!!document.querySelector(".rv-retouches li")`, 15000);
    await e.cliquer(parTexte('[role="dialog"] button', "Enregistrer quand même"));
    const fin7 = await e.until(`${essai("etat-enregistrement")}?.dataset.etat === "propre"`, 30000);
    await e.capture("7-accord-ecrit");
    const verif7 = await verifierExcel(principal);
    const entetes7 = await fenetre("ExcelLire", { Classeur: principal, Tableau: "T_Revue" });
    await constater(7, "accord → écrit, classeur sain", !!fin7 && (await empreinte(principal)) !== avant7 && sain(verif7), { verif: resume(verif7), entetesTRevue: entetes7.entetes });
    await noter(`erreurs de la page : ${e.erreurs.join(" | ") || "aucune"} ; dialogues : ${e.dialogues.join(", ") || "aucun"}`);
  } finally {
    await e.fermer();
  }
}

/** Constat 9 (session suivante) et 10 (plein écran). */
async function session() {
  const e = await ouvrirEdge(`${atelier}\\profil`);
  const g = gestes(e);
  try {
    await e.aller(page);
    const rouvrir = await e.until(`${parTexte("button", "Rouvrir")}?.innerText`, 8000);
    await e.capture("9-dossier-propose");
    await constater(9, "Edge relancé sur le même profil : le dossier choisi est proposé", !!rouvrir, rouvrir ?? (await e.evaluate("document.body.innerText.slice(0, 400)")));
    let clics = 1;
    await e.cliquer(parTexte("button", "Rouvrir"));
    let liste = await e.until(`document.querySelectorAll('[data-essai="classeurs"] .ec-option').length >= 3`, 4000);
    if (!liste) {
      await e.capture("9-demande-autorisation");
      const r = await g.accorder(9, ACCORD, 10);
      if (!r.code) clics++;
      liste = await e.until(`document.querySelectorAll('[data-essai="classeurs"] .ec-option').length >= 3`, 8000);
    }
    await constater(9, "autorisation redonnée", !!liste, `${clics} clic(s) : « Rouvrir » dans la page${clics > 1 ? " puis le bouton de la demande d'Edge" : ""}`);
    await e.cliquer(option('[data-essai="classeurs"]', NOMS["10"]));
    await g.exiger("revue proposée", `!!${essai("ouvrir-revue")}`, 20000);
    await e.cliquer(essai("ouvrir-revue"));
    const ouverte = await e.until(`!!${essai("grille")} && [...document.querySelectorAll('[data-essai="ecart-volet"] .vl-extrait')].some((x) => x.textContent.includes("L13 : premier commentaire"))`, 30000);
    await e.capture("9-revue-rouverte");
    await constater(9, "la revue enregistrée se rouvre (commentaires, état)", !!ouverte, `état ${await etat(e)} ; commentaires L13 visibles : ${await e.evaluate(`[...document.querySelectorAll('[data-essai="ecart-volet"] .vl-extrait')].filter((x) => x.textContent.includes("L13")).length`)}`);

    // 10. Plein écran : touche F, puis bouton ; Échap
    const fenetreEdge = async () => (await e.send("Browser.getWindowForTarget")).bounds.windowState;
    await e.cliquer(essai("presenter"));
    await g.exiger("présentation", `!!${essai("presentation")}`, 6000);
    await sleep(800);
    await e.evaluate(`document.querySelector('[data-essai="presentation"]')?.focus()`);
    await e.toucher("f");
    const plein = await e.until(`document.fullscreenElement ? document.fullscreenElement.tagName : null`, 4000);
    await sleep(1200);
    await e.capture("10-plein-ecran-touche-f");
    const etatFenetre = await fenetreEdge();
    const messagesF = await g.messages();
    await constater(10, "touche F : document.fullscreenElement posé, fenêtre d'Edge en plein écran", !!plein && etatFenetre === "fullscreen", `fullscreenElement ${plein} ; fenêtre ${etatFenetre} ; dimensions ${await e.evaluate("innerWidth + ' × ' + innerHeight")} ; messages : ${messagesF.join(" | ") || "aucun"}`);
    await e.toucher("Escape");
    await sleep(1500);
    const apresEchap = await e.evaluate(`({ plein: !!document.fullscreenElement, presentation: !!${essai("presentation")} })`);
    await e.capture("10-apres-echap");
    await constater(10, "Échap : sortie propre", !apresEchap.plein && (await fenetreEdge()) === "normal", `${JSON.stringify(apresEchap)} ; fenêtre ${await fenetreEdge()} ; Échap envoyé par DevTools, pas par le clavier du poste`);
    // Au retour de la présentation, le pointeur resté sur la grille ouvre la mini-carte d'une cellule, qui couvre « Présenter » : il est d'abord écarté sur le volet.
    await e.souris("mouseMoved", 10, (await e.evaluate("innerHeight")) - 10);
    for (let k = 0; k < 3 && !(await e.evaluate(`!!${essai("presentation")}`)); k++) { await sleep(1000); await e.cliquer(essai("presenter")); await e.until(`!!${essai("presentation")}`, 3000); }
    await g.exiger("présentation rouverte", `!!${essai("presentation")}`, 3000);
    await sleep(800);
    await e.souris("mouseMoved", 800, 900);
    await sleep(300);
    await e.cliquer(`document.querySelector('.pr-commandes button[aria-label="Plein écran"]')`);
    const pleinBouton = await e.until(`!!document.fullscreenElement`, 4000);
    await sleep(1000);
    await e.capture("10-plein-ecran-bouton");
    await e.souris("mouseMoved", 800, 900);
    await sleep(300);
    const quitter = await e.evaluate(`!!document.querySelector('.pr-commandes button[aria-label="Quitter le plein écran"]')`);
    if (quitter) await e.cliquer(`document.querySelector('.pr-commandes button[aria-label="Quitter le plein écran"]')`);
    const sortieBouton = await e.until(`!document.fullscreenElement`, 4000);
    await sleep(800);
    await constater(10, "bouton « Plein écran » puis « Quitter le plein écran »", !!pleinBouton && quitter && !!sortieBouton, `entrée ${!!pleinBouton}, bouton de sortie ${quitter}, sortie ${!!sortieBouton} ; fenêtre ${await fenetreEdge()}`);
    await e.toucher("Escape");
    await sleep(800);
    await noter(`erreurs de la page : ${e.erreurs.join(" | ") || "aucune"}`);
  } finally {
    await e.fermer();
  }
}

/** Constat 4 (autoriser l'écriture depuis le mode chemin) et 8 (structure protégée). */
async function chemin() {
  const e = await ouvrirEdge(`${atelier}\\profil`);
  const g = gestes(e);
  const principal = `${dossier}\\${NOMS["10"]}`;
  try {
    await e.aller(page);
    await g.exiger("champ du chemin", `!!document.querySelector(".ac-chemin input")`);
    await e.cliquer(`document.querySelector(".ac-chemin input")`);
    await e.send("Input.insertText", { text: dossier });
    await e.cliquer(essai("ouvrir-chemin"));
    await g.exiger("dossier ouvert par son chemin", `document.querySelectorAll('[data-essai="classeurs"] .ec-option').length >= 3`);
    await e.cliquer(option('[data-essai="classeurs"]', NOMS["10"]));
    await g.exiger("revue proposée", `!!${essai("ouvrir-revue")}`, 20000);
    await e.cliquer(essai("ouvrir-revue"));
    await g.exiger("revue ouverte", `!!${essai("grille")}`, 30000);
    await sleep(1200);
    await g.commenter(5, "L13 : sixième commentaire, dossier ouvert par son chemin");
    const avant4 = await empreinte(principal);
    const copiesAvant4 = (await copies(dossier, NOMS["10"])).length;
    await g.enregistrer(["brouillon", "refuse", "propre"], 15000);
    await g.exiger("replis sans droit", `!!${essai("autoriser")}`, 10000);
    const inc4 = await g.incident();
    await e.capture("4-sans-droit");
    await noter(`[4] à l'écran : ${JSON.stringify(inc4)}`);
    const t0 = Date.now();
    await g.choisirDossier(essai("autoriser"), dossier, 4);
    const ecrit = await e.until(`${essai("etat-enregistrement")}?.dataset.etat === "propre"`, 20000);
    await e.capture("4-ecrit");
    await constater(4, "« Autoriser l'écriture » → fenêtre du système → écriture faite", !!ecrit && (await empreinte(principal)) !== avant4 && (await copies(dossier, NOMS["10"])).length === copiesAvant4 + 1, `état ${await etat(e)} ; ${Date.now() - t0} ms depuis le clic ; copies : ${(await copies(dossier, NOMS["10"])).slice(copiesAvant4).join(", ")} ; messages : ${(await g.messages()).join(" | ")}`);

    // 8. Structure protégée : copie du 10 d'origine (sans onglets de revue), protégée par Excel
    await copyFile(`${projet}\\essais\\jeu-essai\\${NOMS["10"]}`, `${dossier}\\${PROTEGE}`);
    const protege = await fenetre("ExcelProteger", { Classeur: `${dossier}\\${PROTEGE}` });
    await noter(`[8] classeur protégé par Excel : ${JSON.stringify(protege)}`);
    await e.cliquer(essai("accueil"));
    await g.exiger("accueil", `document.querySelectorAll('[data-essai="classeurs"] .ec-option').length >= 3`);
    await transition();
    await e.cliquer(`document.querySelector('button[aria-label="Actualiser la liste"]')`);
    await g.exiger("classeur protégé listé", `!!(${option('[data-essai="classeurs"]', PROTEGE)})`);
    await g.monter(PROTEGE, "T_CAT", NOMS["09"]);
    await g.commenter(0, "L13 : commentaire sur le classeur protégé");
    await g.enregistrer(["refuse", "propre", "brouillon"], 15000);
    await sleep(600);
    const inc8 = await g.incident();
    await e.capture("8-structure-protegee");
    await constater(8, "erreur lisible et repli .revue.json proposé", !!inc8 && inc8.replis.some((r) => r.includes(".revue.json")), inc8);
        await e.send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: dossier });
    await e.cliquer(essai("telecharger-json"));
    const json = PROTEGE.replace(/\.xlsx$/, ".revue.json");
    let recu = false;
    for (let i = 0; i < 100 && !recu; i++) { recu = existsSync(`${dossier}\\${json}`); await sleep(100); }
    await noter(`[8] .revue.json dans le dossier (téléchargement dirigé par DevTools) : ${recu} (${json}) ; messages : ${(await g.messages()).join(" | ")}`);
    await e.cliquer(essai("accueil"));
    await g.exiger("accueil", `document.querySelectorAll('[data-essai="classeurs"] .ec-option').length >= 3`);
    await transition();
    await e.cliquer(`document.querySelector('button[aria-label="Actualiser la liste"]')`);
    await sleep(800);
    // Le classeur protégé choisi dans la liste : que dit sa fiche, alors que sa revue est à côté ?
    await e.cliquer(option('[data-essai="classeurs"]', PROTEGE));
    await g.exiger("fiche du classeur protégé", `!!${essai("nouvelle-revue")} || !!${essai("ouvrir-revue")}`, 20000);
    await sleep(600);
    const fiche = await e.evaluate(`({ revue: !!${essai("ouvrir-revue")}, brouillon: !!${essai("carte-brouillon")}, texte: document.querySelector(".ac-detail, [data-essai='detail']")?.innerText.replace(/\\s+/g, " ").slice(0, 300) ?? null })`);
    await e.capture("8-fiche-classeur-protege");
    await noter(`[8] fiche du classeur protégé : ${JSON.stringify(fiche)}`);
    // La revue se rouvre depuis l'entrée .revue.json de la liste.
    await e.cliquer(option('[data-essai="classeurs"]', json));
    const propose = await e.until(`!!${essai("ouvrir-revue")}`, 20000);
    await e.capture("8-fiche-revue-json");
    let rouverte = false;
    if (propose) {
      await e.cliquer(essai("ouvrir-revue"));
      rouverte = !!(await e.until(`!!${essai("grille")} && [...document.querySelectorAll('[data-essai="ecart-volet"] .vl-extrait')].some((x) => x.textContent.includes("classeur protégé"))`, 30000));
    }
    await sleep(800);
    await e.capture("8-revue-rouverte");
    await constater(8, "le fichier .revue.json écrit dans le dossier rouvre la revue (entrée .revue.json de la liste)", recu && rouverte, `fichier ${recu ? "présent" : "absent"} ; « Ouvrir la revue » sur l'entrée json : ${!!propose} ; état ${await etat(e)} ; pastille « ${await e.evaluate(`${essai("etat-enregistrement")}?.innerText ?? ""`)} »`);
    await constater(8, "fiche du classeur protégé : sa revue .revue.json voisine est signalée", fiche.revue, fiche);
    await noter(`erreurs de la page : ${e.erreurs.join(" | ") || "aucune"}`);
  } finally {
    await e.fermer();
  }
}

/** Constat 12 sur Exemple\Complet\Classeur complet.xlsm : durée de l'enregistrement, classeur sain (TCD, requête, VBA). */
async function completPhase() {
  const e = await ouvrirEdge(`${atelier}\\profil`);
  const g = gestes(e);
  const principal = `${complet}\\${COMPLET}`;
  try {
    await e.aller(page);
    await g.exiger("accueil", `!!${parTexte("button", "Choisir le dossier")}`);
    // Le dossier retenu (par chemin) se rouvre seul : on revient à la saisie pour choisir l'autre dossier.
    if (await e.until(`!!document.querySelector('button[aria-label="Changer de dossier"]')`, 4000)) { await e.cliquer(`document.querySelector('button[aria-label="Changer de dossier"]')`); await sleep(1000); }
    await g.choisirDossier(parTexte("button", "Choisir le dossier"), complet, 12);
    await g.exiger("classeurs du dossier Complet", `document.querySelectorAll('[data-essai="classeurs"] .ec-option').length === 2`, 15000);
    const avant = await verifierExcel(principal);
    await g.monter(COMPLET, "T_Ventes", PRECEDENT);
    const r = await g.enregistrer(["propre", "refuse"], 120000);
    await e.capture("12-complet-enregistre");
    const apres = await verifierExcel(principal);
    await constater(12, "durée clic → « enregistré », Classeur complet.xlsm", r.etat === "propre", `${r.duree} ms`);
    await constater(12, "Classeur complet.xlsm sain après l'écriture : TCD, connexion, VBA gardés", sain(apres) && apres.vba === avant.vba && apres.tcd?.length === avant.tcd?.length && apres.connexions?.length === avant.connexions?.length, { avant: resume(avant), apres: resume(apres), copies: await copies(complet, COMPLET) });
  } finally {
    await e.fermer();
  }
}

/** Constat 11 : page dans une copie du dossier du projet réduite à la page et à Exemple\, profil neuf. */
async function exemple() {
  const outil = `${atelier}\\outil`;
  await rm(outil, { recursive: true, force: true });
  await mkdir(outil, { recursive: true });
  await copyFile(`${atelier}\\dist\\index.html`, `${outil}\\Comparateur Excel.html`);
  await cp(`${projet}\\essais\\jeu-essai`, `${outil}\\Exemple`, { recursive: true });
  const e = await ouvrirEdge(`${atelier}\\profil-exemple`);
  const g = gestes(e);
  try {
    await e.aller(url(`${outil}\\Comparateur Excel.html`));
    const propose = await e.until(`!!${essai("essayer-exemple")}`, 8000);
    await e.capture("11-accueil");
    if (!propose) throw new Error("« Essayer avec l'exemple » absent : " + (await e.evaluate("document.body.innerText.slice(0, 500)")));
    await e.cliquer(essai("essayer-exemple"));
    const liste = await g.exiger("classeurs de l'exemple", `document.querySelectorAll('[data-essai="classeurs"] .ec-option').length >= 3 ? [...document.querySelectorAll('[data-essai="classeurs"] .ec-option')].map((o) => o.dataset.cle) : null`, 15000);
    await e.capture("11-exemple-liste");
    await noter(`[11] classeurs listés : ${liste.join(", ")}`);
    await g.monter(NOMS["10"], "T_CAT", NOMS["09"]);
    const visite = await e.until(`!!${essai("visite")}`, 4000);
    await e.capture("11-revue-exemple");
    await constater(11, "« Essayer avec l'exemple » cliqué jusqu'à l'écran de revue", await e.evaluate(`!!${essai("grille")}`), `gestes : Essayer avec l'exemple, classeur 10, Nouvelle revue, T_CAT, Suivant, classeur 09, Suivant ×3 ; visite guidée affichée : ${!!visite} ; titre ${await e.evaluate(`document.querySelector(".rv-titre h1")?.innerText`)}`);
    await noter(`erreurs de la page : ${e.erreurs.join(" | ") || "aucune"}`);
  } finally {
    await e.fermer();
  }
}

/** Dossier d'essai hors d'AppData rangé dans l'atelier (preuve), puis retiré du profil. */
async function ranger() {
  await rm(`${atelier}\\essai-final`, { recursive: true, force: true });
  await cp(essais, `${atelier}\\essai-final`, { recursive: true });
  await rm(essais, { recursive: true, force: true });
  await noter(`dossier d'essai rangé dans ${atelier}\\essai-final ; ${essais} retiré`);
}

const PHASES = { preparer, sonde, ecriture, session, chemin, complet: completPhase, exemple, ranger };
const demandees = process.argv[2] === "tout" ? ["preparer", "ecriture", "session", "chemin", "complet", "exemple", "ranger"] : process.argv.slice(2);
for (const nom of demandees) {
  if (!PHASES[nom]) throw new Error(`Phase inconnue : ${nom} (${Object.keys(PHASES).join(", ")})`);
  await appendFile(journal, `--- ${nom} ${new Date().toISOString()}\n`).catch(() => {});
  try { await PHASES[nom](); } catch (erreur) { await constater(nom, "phase interrompue", false, erreur.message); }
}
console.log(`${echecs} défaut(s) ; journal : ${journal} ; captures : ${captures}`);
process.exitCode = echecs ? 1 : 0;
