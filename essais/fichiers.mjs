//   construire.ps1 -Atelier cmpxl-l5 -SansControle, puis : node essais\fichiers.mjs
// Le module est construit à part et évalué dans la page construite : rien n'est exposé par App.tsx.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { launch, sleep } from "./cdp.mjs";

const atelier = join(process.env.LOCALAPPDATA, "Temp", "cmpxl-l5");
const travail = join(atelier, "essai-fichiers");
const profil = join(atelier, "profil");
const page = pathToFileURL(join(atelier, "dist", "index.html")).href;
const OPTION = ["--allow-file-access-from-files"];

rmSync(travail, { recursive: true, force: true });
rmSync(profil, { recursive: true, force: true });
mkdirSync(travail, { recursive: true });

// Module d'essai : l'interface du lot, plus dossierParPoignee pour éprouver l'écriture sur une poignée réelle.
writeFileSync(join(travail, "entree.ts"), ['export * from "../src/fichiers/index";', 'export { dossierParPoignee } from "../src/fichiers/poignee";', 'export * from "../src/exports/index";'].join("\n"));
// Le module d'exports tire des composants React : en bibliothèque, Vite ne remplace pas process.env.NODE_ENV, que la page ne connaît pas.
writeFileSync(join(travail, "vite.config.mjs"), `export default { logLevel: "warn", define: { "process.env.NODE_ENV": '"production"' }, build: { outDir: ${JSON.stringify(join(travail, "module"))}, emptyOutDir: true, lib: { entry: ${JSON.stringify(join(travail, "entree.ts"))}, name: "essai", formats: ["iife"], fileName: () => "essai.js" } } };`);
const construction = spawnSync(process.execPath, [join(atelier, "node_modules", "vite", "bin", "vite.js"), "build", "--config", join(travail, "vite.config.mjs")], { cwd: atelier, encoding: "utf8" });
if (construction.status !== 0) throw new Error(`Construction du module d'essai : code ${construction.status}\n${construction.stderr}\n${construction.stdout}`);
const module = readFileSync(join(travail, "module", "essai.js"), "utf8");

// Dossier d'essai : noms accentués, espaces, « # », « % », « & », fichier « ~$ », fichier hors liste, sous-dossier.
const dossier = join(travail, "Revue d'été #2 (100%)");
const FICHIERS = [
  ["Suivi coûts ATLAS - 2026-09.xlsx", "2026-10-02T08:15:00Z", "septembre"],
  ["Suivi coûts ATLAS - 2026-10.xlsx", "2026-11-03T17:42:10Z", "octobre é 📊"],
  ["Coût & délais #2 (50%).xlsm", "2026-11-10T09:00:00Z", "macro"],
  ["Suivi coûts ATLAS - 2026-10.revue.json", "2026-11-04T12:00:00Z", "{}"],
  ["~$Suivi coûts ATLAS - 2026-10.xlsx", "2026-11-18T09:00:00Z", "verrou"],
  ["notes.txt", "2026-11-17T09:00:00Z", "notes"],
  ["_backup/Suivi coûts ATLAS - 2026-10_20261101-0900_v1.xlsx", "2026-11-01T09:00:00Z", "ancienne"],
];
mkdirSync(join(dossier, "_backup"), { recursive: true });
for (const [nom, date, texte] of FICHIERS) {
  writeFileSync(join(dossier, nom), texte);
  utimesSync(join(dossier, nom), new Date(date), new Date(date));
}
const entree = (nom) => ({ nom, taille: statSync(join(dossier, nom)).size, modifie: Math.floor(statSync(join(dossier, nom)).mtimeMs) });
const ATTENDUS = ["Coût & délais #2 (50%).xlsm", "Suivi coûts ATLAS - 2026-10.revue.json", "Suivi coûts ATLAS - 2026-10.xlsx", "Suivi coûts ATLAS - 2026-09.xlsx"].map(entree);
const octets = (nom) => [...readFileSync(join(dossier, nom))];

const REVUE = { format: 1, titre: "Revue ATLAS d'octobre", auteur: "JB", enregistree: null, principal: { id: "v10", classeur: "Suivi coûts ATLAS - 2026-10.xlsx", libelle: "Octobre", regle: { contient: "Suivi coûts", rang: 0 } }, versions: [{ id: "v09", classeur: "Suivi coûts ATLAS - 2026-09.xlsx", libelle: "Septembre", regle: null }], comparaisons: [], commentaires: [], pages: [] };
const LIGNES = [{ tableau: "T_Couts", pivot: "L01", colonne: "CAT", principal: "Octobre", version: "Septembre", sorte: "ecart", etat: "justifie", nature: "Écart", avant: "100 €", apres: "120 €", ecart: "+20 €", delta: 20, relatif: 0.2, lecture: "Défavorable", significatif: true, cause: "Prix", statut: "Justifié", commentaire: "Hausse | matière\nvoir devis", auteur: "JB", date: "2026-11-18T09:30:00Z" }];
const CLE = "Suivi coûts ATLAS - 2026-10.xlsx";

let echecs = 0;
function constater(libelle, ok, detail) {
  if (!ok) echecs++;
  console.log(`${ok ? "OK    " : "ÉCHEC "} ${libelle}${ok ? "" : " : " + JSON.stringify(detail)}`);
}
const egal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/** Message de l'erreur levée par une expression de la page, ou null si elle n'en lève pas. */
const erreur = (b, expression) => b.evaluate(`(async () => { try { await ${expression}; return null; } catch (e) { return e.message; } })()`);

async function ouvrir(args) {
  const b = await launch({ port: 9345, profile: profil, args });
  await b.goto(page);
  // L'application cherche au démarrage ses propres fichiers (dossier Exemple voisin de la page) : ses traces ne relèvent pas du module éprouvé ici.
  await sleep(1000);
  if (b.errors.length) console.log("INFO   journal de l'application au démarrage, hors constats : " + JSON.stringify(b.errors.splice(0)));
  await b.evaluate(module + ";true");
  return b;
}

// ───────── Session 1 : Edge avec l'option d'accès aux fichiers
let b = await ouvrir(OPTION);
constater("lecture par chemin possible avec l'option", (await b.evaluate("essai.lectureParCheminPossible()")) === true);
constater("aucun dossier retenu dans un profil neuf", (await b.evaluate("essai.dossierRetenu()")) === null);

const chemin = `"${dossier}\\"`;
const parChemin = await b.evaluate(`(async () => { window.d = await essai.dossierParChemin(${JSON.stringify(chemin)}); return { libelle: d.libelle, mode: d.mode, ecrire: d.ecrire, liste: await d.lister() }; })()`);
constater("dossier par chemin collé (guillemets, barre finale) : libellé, mode, lecture seule", parChemin.libelle === dossier && parChemin.mode === "chemin" && parChemin.ecrire === null, parChemin);
constater("liste : classeurs et revue, sans « ~$ » ni sous-dossier, tailles et dates, plus récents d'abord", egal(parChemin.liste, ATTENDUS), { lu: parChemin.liste, attendu: ATTENDUS });
for (const nom of ["Suivi coûts ATLAS - 2026-10.xlsx", "Coût & délais #2 (50%).xlsm"]) {
  const lu = await b.evaluate(`d.lire(${JSON.stringify(nom)}).then((o) => Array.from(o))`);
  constater(`lecture de « ${nom} » octet pour octet`, egal(lu, octets(nom)), lu);
}
const absent = await erreur(b, `d.lire("absent.xlsx")`);
constater("fichier absent : erreur avec le nom et le message brut", /^Lecture refusée : « absent\.xlsx » dans « .+ » \(file:\/\/\/.+absent\.xlsx\) : TypeError : Failed to fetch$/.test(absent ?? ""), absent);
const introuvable = await erreur(b, `essai.dossierParChemin(${JSON.stringify(join(travail, "Introuvable"))})`);
constater("dossier introuvable : erreur avec le chemin et le message brut", (introuvable ?? "").startsWith(`Lecture refusée : dossier « ${join(travail, "Introuvable")} »`) && introuvable.includes(" : TypeError : "), introuvable);
const fichierSeul = await erreur(b, `essai.dossierParChemin(${JSON.stringify(join(dossier, "notes.txt"))})`);
// Edge refuse « fichier/ » avant toute page : l'erreur est celle d'une lecture refusée, chemin cité.
constater("chemin d'un fichier : erreur qui cite le chemin", (fichierSeul ?? "").startsWith(`Lecture refusée : dossier « ${join(dossier, "notes.txt")} »`), fichierSeul);
// Chemin réseau : le partage administratif de ce poste (\\<poste>\c$) mène au même dossier ; Edge refuse la lecture d'un autre hôte depuis une page file:/// (CORS), même avec l'option.
const reseau = `\\\\${hostname()}\\` + dossier.replace(/^([A-Za-z]):/, "$1$$");
const refusReseau = await erreur(b, `essai.dossierParChemin(${JSON.stringify(reseau)})`);
constater(`chemin réseau ${reseau} : URL file://<poste>/C%24/…, refus d'Edge rendu en erreur claire`, (refusReseau ?? "").startsWith(`Lecture refusée : dossier « ${reseau} » (file://${hostname()}/C%24/`), refusReseau);

await b.evaluate(`essai.garderBrouillon(${JSON.stringify(CLE)}, ${JSON.stringify(REVUE)})`);
constater("brouillon gardé puis relu", egal(await b.evaluate(`essai.lireBrouillon(${JSON.stringify(CLE)})`), REVUE));
constater("brouillon absent : null", (await b.evaluate(`essai.lireBrouillon("autre.xlsx")`)) === null);
await b.evaluate("essai.retenirDossier(d)");

await b.evaluate(`(() => { const champ = Object.assign(document.createElement("input"), { type: "file", id: "champ", webkitdirectory: true }); champ.addEventListener("change", () => { window.choisis = [...champ.files]; }); document.body.appendChild(champ); return true; })()`);
await b.send("DOM.enable");
await b.files("#champ", [dossier]);
await b.until("window.choisis !== undefined");
const parFichiers = await b.evaluate(`(async () => { window.f = essai.dossierParFichiers(window.choisis); return { recus: choisis.length, libelle: f.libelle, mode: f.mode, ecrire: f.ecrire, liste: await f.lister(), lu: Array.from(await f.lire("Suivi coûts ATLAS - 2026-09.xlsx")) }; })()`);
constater("champ de dossier : sous-dossier écarté, libellé = nom du dossier, lecture seule", parFichiers.recus === FICHIERS.length && parFichiers.libelle === "Revue d'été #2 (100%)" && parFichiers.mode === "fichiers" && parFichiers.ecrire === null, parFichiers);
constater("champ de dossier : même liste que par chemin", egal(parFichiers.liste, ATTENDUS), parFichiers.liste);
constater("champ de dossier : lecture octet pour octet", egal(parFichiers.lu, octets("Suivi coûts ATLAS - 2026-09.xlsx")));

const opfs = await b.evaluate(`(async () => {
  try { window.racine = await navigator.storage.getDirectory(); } catch (e) { return "indisponible : " + e.message; }
  const rep = await racine.getDirectoryHandle("Essai L5", { create: true });
  window.c = essai.dossierParPoignee(rep);
  await c.ecrire("Suivi.xlsx", new Uint8Array([1, 2, 3, 4]));
  await c.ecrire("Suivi.xlsx", new Uint8Array([9, 9]));
  await c.ecrire("Suivi.xlsx", new Uint8Array([7]));
  const repli = await rep.getDirectoryHandle("_backup");
  const copies = [];
  for await (const p of repli.values()) copies.push({ nom: p.name, octets: Array.from(new Uint8Array(await (await p.getFile()).arrayBuffer())) });
  copies.sort((x, y) => x.nom.localeCompare(y.nom));
  return { libelle: c.libelle, mode: c.mode, liste: (await c.lister()).map((e) => e.nom + ":" + e.taille), lu: Array.from(await c.lire("Suivi.xlsx")), copies };
})()`);
if (typeof opfs === "string") constater("poignée réelle (OPFS) disponible en file://", false, opfs);
else {
  constater("poignée réelle : écriture, liste et lecture", opfs.mode === "choix" && egal(opfs.liste, ["Suivi.xlsx:1"]) && egal(opfs.lu, [7]), opfs);
  constater("poignée réelle : copies v1 et v2 dans _backup, contenu de l'écrasé", opfs.copies.length === 2 && /^Suivi_\d{8}-\d{4}_v1\.xlsx$/.test(opfs.copies[0].nom) && egal(opfs.copies[0].octets, [1, 2, 3, 4]) && /^Suivi_\d{8}-\d{4}_v2\.xlsx$/.test(opfs.copies[1].nom) && egal(opfs.copies[1].octets, [9, 9]), opfs.copies);
}

const telechargements = join(travail, "telechargements");
mkdirSync(telechargements);
await b.downloads(telechargements);
const markdown = await b.evaluate(`(async () => {
  essai.telecharger("Écarts d'octobre.xlsx", await essai.classeurDesEcarts(${JSON.stringify(REVUE)}, ${JSON.stringify(LIGNES)}), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  const texte = essai.compteRendu(${JSON.stringify(REVUE)}, ${JSON.stringify(LIGNES)}, true);
  essai.telecharger("Compte rendu d'octobre.md", texte, "text/markdown");
  return texte;
})()`);
const xlsx = join(telechargements, "Écarts d'octobre.xlsx");
const md = join(telechargements, "Compte rendu d'octobre.md");
for (let i = 0; i < 50 && !(existsSync(xlsx) && existsSync(md)); i++) await sleep(100);
constater("téléchargement du classeur des écarts sous le nom proposé", existsSync(xlsx) && readFileSync(xlsx).subarray(0, 2).toString() === "PK");
constater("téléchargement du compte rendu, texte intact", existsSync(md) && readFileSync(md, "utf8") === markdown);
// Les lectures vouées à l'échec (fichier absent, dossier introuvable, chemin d'un fichier, chemin réseau) laissent leur trace dans le journal de la page : seules les autres comptent.
const imprevues = b.errors.filter((e) => !/absent\.xlsx|Introuvable\/|notes\.txt\/|Access to fetch at 'file:\/\/[^/]|net::ERR_FAILED/.test(e));
if (imprevues.length) constater("aucune erreur de page (session 1)", false, imprevues);
await b.close();

// ───────── Session 2 : même profil, avec l'option
b = await ouvrir(OPTION);
const retenu = await b.evaluate(`(async () => { const d = await essai.dossierRetenu(); return { libelle: d.libelle, mode: d.mode, liste: (await d.lister()).length }; })()`);
constater("dossier retenu par chemin d'une session à l'autre", retenu.libelle === dossier && retenu.mode === "chemin" && retenu.liste === ATTENDUS.length, retenu);
constater("brouillon relu à la session suivante", egal(await b.evaluate(`essai.lireBrouillon(${JSON.stringify(CLE)})`), REVUE));
await b.evaluate(`essai.effacerBrouillon(${JSON.stringify(CLE)})`);
constater("brouillon effacé", (await b.evaluate(`essai.lireBrouillon(${JSON.stringify(CLE)})`)) === null);
if (typeof opfs !== "string") await b.evaluate(`(async () => { const rep = await (await navigator.storage.getDirectory()).getDirectoryHandle("Essai L5"); await essai.retenirDossier(essai.dossierParPoignee(rep)); return true; })()`);
if (b.errors.length) constater("aucune erreur de page (session 2)", false, b.errors);
await b.close();

// ───────── Session 3 : même profil, avec l'option ; la poignée retenue se relit
if (typeof opfs !== "string") {
  b = await ouvrir(OPTION);
  const choix = await b.evaluate(`(async () => { const d = await essai.dossierRetenu(); return { libelle: d.libelle, mode: d.mode, liste: (await d.lister()).map((e) => e.nom) }; })()`);
  constater("dossier retenu par sa poignée d'une session à l'autre", choix.libelle === "Essai L5" && choix.mode === "choix" && egal(choix.liste, ["Suivi.xlsx"]), choix);
  if (b.errors.length) constater("aucune erreur de page (session 3)", false, b.errors);
  await b.close();
}

// ───────── Session 4 : même profil, sans l'option (page ouverte par double-clic)
b = await ouvrir([]);
constater("lecture par chemin impossible sans l'option", (await b.evaluate("essai.lectureParCheminPossible()")) === false);
const refus = await erreur(b, `essai.dossierParChemin(${JSON.stringify(dossier)})`);
constater("dossier par chemin sans l'option : erreur avec le chemin et le message brut", (refus ?? "").startsWith(`Lecture refusée : dossier « ${dossier} »`), refus);
// Constat sans verdict : l'OPFS d'une page file:// sans l'option, pour situer le refus de la poignée retenue.
console.log("INFO   OPFS sans l'option : " + (await b.evaluate(`navigator.storage.getDirectory().then((r) => r.values().next()).then(() => "lisible", (e) => e.name + " : " + e.message)`)));
console.log("INFO   poignée OPFS retenue, sans l'option : " + (await erreur(b, `essai.dossierRetenu().then((d) => d.lister())`) ?? "lisible"));
// Sans l'option, chaque fetch de file:/// est refusé par CORS et le journal le dit : c'est la réponse attendue.
const imprevues4 = b.errors.filter((e) => !/blocked by CORS policy|net::ERR_FAILED/.test(e));
if (imprevues4.length) constater("aucune erreur de page (session 4)", false, imprevues4);
await b.close();

console.log(echecs ? `${echecs} échec(s)` : "Tous les constats sont bons.");
console.log(`Exports téléchargés : ${telechargements}`);
process.exitCode = echecs ? 1 : 0;
