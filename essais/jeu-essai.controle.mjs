// Relit par ExcelJS les classeurs livrés dans Exemple\ et les confronte au plan : tableaux, colonnes, lignes, valeurs enregistrées, groupes, volets, bandeau, MFC, liens, notes ; puis attendu.json.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

const [travail, exemple, parties = "suivi,volume,complet"] = process.argv.slice(2);
if (!travail || !exemple) throw new Error("Usage : node jeu-essai.controle.mjs <dossier de travail> <dossier Exemple> [parties]");
const require = createRequire(join(travail, "..", "package.json"));
const ExcelJS = require("exceljs");
const { unzipSync } = require("fflate");
const plan = JSON.parse(readFileSync(join(travail, "plan.json"), "utf8"));
const attendu = JSON.parse(readFileSync(join(exemple, "attendu.json"), "utf8"));
const fautes = [];
const faute = (texte) => { fautes.push(texte); console.log(`  ÉCART ${texte}`); };

const adresse = (l, c) => `${c > 26 ? String.fromCharCode(64 + Math.floor((c - 1) / 26)) : ""}${String.fromCharCode(65 + ((c - 1) % 26))}${l}`;
const serieDe = (d) => (d.getTime() - Date.UTC(1899, 11, 30)) / 86400000;

/** Valeur enregistrée d'une cellule ExcelJS, au contrat de types.ts. */
function valeurLue(v) {
  if (v === null || v === undefined || v === "") return { t: "vide" };
  if (typeof v === "number") return { t: "nombre", v };
  if (typeof v === "string") return { t: "texte", v };
  if (typeof v === "boolean") return { t: "bool", v };
  if (v instanceof Date) return { t: "nombre", v: serieDe(v) };
  if ("error" in v) return { t: "erreur", v: v.error };
  // ExcelJS 4.4 perd le résultat 0 d'une formule (<v>0</v> présent dans la feuille) : result absent vaut 0.
  if ("formula" in v || "sharedFormula" in v) return v.result === undefined ? { t: "nombre", v: 0 } : valeurLue(v.result);
  if ("richText" in v) return { t: "texte", v: v.richText.map((r) => r.text).join("") };
  if ("hyperlink" in v) return valeurLue(v.text);
  throw new Error(`Valeur de cellule inattendue : ${JSON.stringify(v)}`);
}
const egales = (a, b) => a.t === b.t && (a.t === "nombre" ? Math.abs(a.v - b.v) <= 1e-9 * Math.max(1, Math.abs(b.v)) : a.t === "vide" || a.v === b.v);

function controlerTableau(ws, t, classeur) {
  const table = ws.getTable(t.nom);
  if (!table) return faute(`${classeur} : tableau ${t.nom} absent de la feuille ${t.feuille}`);
  const m = table.model;
  const nl = t.saisies.length;
  const nc = t.colonnes.length;
  const ref = `${adresse(t.ligne, t.colonne)}:${adresse(t.ligne + nl + (t.totaux ? 1 : 0), t.colonne + nc - 1)}`;
  if (m.tableRef !== ref) faute(`${classeur} ${t.nom} : plage ${m.tableRef}, attendue ${ref}`);
  if (Boolean(m.totalsRow) !== Boolean(t.totaux)) faute(`${classeur} ${t.nom} : ligne de total ${m.totalsRow}`);
  const entetes = t.colonnes.map((_, k) => ws.getCell(t.ligne, t.colonne + k).value);
  t.colonnes.forEach((c, k) => { if (entetes[k] !== c.nom) faute(`${classeur} ${t.nom} : colonne ${k + 1} « ${entetes[k]} », attendue « ${c.nom} »`); });
  let conformes = 0;
  for (let i = 0; i < nl; i++) {
    for (let k = 0; k < nc; k++) {
      const cellule = ws.getCell(t.ligne + 1 + i, t.colonne + k);
      const lue = valeurLue(cellule.value);
      if (egales(lue, t.attendues[i][k])) conformes++; else faute(`${classeur} ${t.nom} ${cellule.address} : ${JSON.stringify(lue)}, attendu ${JSON.stringify(t.attendues[i][k])}`);
      const voulue = t.colonnes[k].format;
      if (voulue !== "General" && cellule.numFmt !== voulue && !(cellule.numFmt ?? "").startsWith(voulue.slice(0, 4))) faute(`${classeur} ${t.nom} ${cellule.address} : format « ${cellule.numFmt} », attendu « ${voulue} »`);
    }
  }
  const niveaux = t.niveaux.map((_, i) => ws.getRow(t.ligne + 1 + i).outlineLevel ?? 0);
  t.niveaux.forEach((n, i) => { if (niveaux[i] !== n - 1) faute(`${classeur} ${t.nom} ligne ${t.ligne + 1 + i} : niveau de plan ${niveaux[i]}, attendu ${n - 1}`); });
  const masquees = t.niveaux.map((_, i) => ws.getRow(t.ligne + 1 + i).hidden).filter(Boolean).length;
  const colonnesGroupees = t.colonnes.map((_, k) => ws.getColumn(t.colonne + k).outlineLevel ?? 0).map((n, k) => (n > 0 ? t.colonnes[k].nom : null)).filter(Boolean);
  const vue = ws.views?.[0] ?? {};
  if (t.figer && (vue.state !== "frozen" || vue.xSplit !== t.colonne - 1 + t.figer.colonnes || vue.ySplit !== t.figer.lignes)) faute(`${classeur} ${t.nom} : volets ${JSON.stringify(vue)}`);
  const fusions = (ws.model.merges ?? []).filter((f) => t.bandeau.some((b) => f.endsWith(String(b.ligne)) && f.includes(`${b.ligne}:`)));
  const attenduesFusions = t.bandeau.flatMap((b) => b.cellules.filter((c) => c.fin > c.debut)).length;
  if (fusions.length !== attenduesFusions) faute(`${classeur} ${t.nom} : ${fusions.length} fusions de bandeau, ${attenduesFusions} attendues`);
  const mfc = ws.conditionalFormattings.flatMap((f) => f.rules.map((r) => r.type));
  if (mfc.length !== t.mfc.length) faute(`${classeur} ${t.nom} : ${mfc.length} règles de MFC, ${t.mfc.length} attendues`);
  const liens = t.liens.filter((l) => ws.getCell(t.ligne + 1 + l.ligne, t.colonne + t.colonnes.findIndex((c) => c.nom === l.colonne)).hyperlink === l.adresse).length;
  if (liens !== t.liens.length) faute(`${classeur} ${t.nom} : ${liens} liens conformes sur ${t.liens.length}`);
  const notes = t.notes.filter((n) => ws.getCell(t.ligne + 1 + n.ligne, t.colonne + t.colonnes.findIndex((c) => c.nom === n.colonne)).note).length;
  if (notes !== t.notes.length) faute(`${classeur} ${t.nom} : ${notes} notes sur ${t.notes.length}`);
  const bandeau = t.bandeau.filter((b) => b.cellules.every((c) => ws.getCell(b.ligne, t.colonne + c.debut - 1).value === c.texte));
  console.log(`  ${t.nom} (${t.feuille}) ${m.tableRef}${m.totalsRow ? ", total" : ""} : ${nl} lignes × ${nc} colonnes ; ${conformes}/${nl * nc} valeurs conformes ; plan ${Math.max(...niveaux) + 1} niveaux, ${masquees} lignes repliées, synthèse ${ws.properties.outlineProperties?.summaryBelow === false ? "au-dessus" : "au-dessous"} ; colonnes groupées [${colonnesGroupees.join(", ")}] ; volets ${vue.state === "frozen" ? `figés x=${vue.xSplit} y=${vue.ySplit}` : "non"} ; bandeau ${bandeau.length} ligne(s), ${fusions.length} fusion(s) ; MFC [${mfc.join(", ")}] ; liens ${liens} ; notes ${notes}`);
}

/** Clés des lignes lues dans le classeur, rangées par occurrence, pour confronter attendu.json aux fichiers. */
function cles(ws, t) {
  const rangs = t.pivot.map((p) => t.colonnes.findIndex((c) => c.nom === p));
  const vus = {};
  return t.saisies.map((_, i) => {
    const cle = rangs.map((k) => { const v = valeurLue(ws.getCell(t.ligne + 1 + i, t.colonne + k).value); return t.colonnes[k].type === "date" ? new Date(Date.UTC(1899, 11, 30) + v.v * 86400000).toISOString().slice(0, 10) : v.v; });
    if (cle.some((x) => x === undefined || x === "")) return `∅${i + 1}`;
    const k = cle.join("¦");
    vus[k] = (vus[k] ?? 0) + 1;
    return `${k}#${vus[k]}`;
  });
}

const lus = {};
if (parties.includes("suivi")) {
  for (const c of plan.suivi) {
    const chemin = join(exemple, c.fichier);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(chemin);
    console.log(`${c.fichier} : feuilles ${wb.worksheets.map((w) => w.name).join(", ")}`);
    lus[c.fichier] = {};
    for (const t of c.tableaux) { const ws = wb.getWorksheet(t.feuille); controlerTableau(ws, t, c.fichier); lus[c.fichier][t.feuille] = cles(ws, t); }
  }
  const dates = plan.suivi.map((c) => new Date(statSync(join(exemple, c.fichier)).mtime));
  console.log(`Dates de modification : ${dates.map((d) => d.toISOString()).join(" < ")}`);
  if (!(dates[0] < dates[1] && dates[1] < dates[2])) faute("dates de modification hors de l'ordre des mois");
  for (const comp of attendu.comparaisons) {
    for (const t of comp.tableaux) {
      const p = new Set(lus[comp.principal][t.feuille]);
      const c = new Set(lus[comp.compare][t.feuille]);
      const ajoutees = [...p].filter((k) => !k.startsWith("∅") && !c.has(k)).sort();
      const supprimees = [...c].filter((k) => !k.startsWith("∅") && !p.has(k)).sort();
      const sansCle = [...p].filter((k) => k.startsWith("∅")).map((k) => Number(k.slice(1)));
      const enAttendu = (l) => l.map((x) => `${x.cle.join("¦")}#${x.occurrence}`).sort();
      const ok = JSON.stringify(ajoutees) === JSON.stringify(enAttendu(t.lignes.ajoutees)) && JSON.stringify(supprimees) === JSON.stringify(enAttendu(t.lignes.supprimees)) && JSON.stringify(sansCle) === JSON.stringify(t.lignes.nonRapprocheesPrincipale.map((x) => x.rang));
      if (!ok) faute(`attendu.json ${comp.compare} ${t.principale} : lignes ajoutées ${ajoutees}, supprimées ${supprimees}, sans pivot ${sansCle}`);
      console.log(`attendu ${comp.compare.slice(-12, -5)} → 10 ${t.principale} : +${ajoutees.length} −${supprimees.length} lignes, ${sansCle.length} sans pivot ${ok ? "conformes aux classeurs" : "NON CONFORMES"} ; ${t.nombreCellules} cellules ${JSON.stringify(t.cellulesParCas)} ; colonnes ${JSON.stringify(t.colonnes)}`);
    }
  }
}

if (parties.includes("volume")) {
  for (const c of plan.volume) {
    const debut = Date.now();
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(join(exemple, "Volume", c.fichier));
    console.log(`${c.fichier} : lu par ExcelJS en ${Date.now() - debut} ms`);
    for (const t of c.tableaux) controlerTableau(wb.getWorksheet(t.feuille), t, c.fichier);
  }
}

if (parties.includes("complet")) {
  const nom = readdirSync(join(exemple, "Complet")).find((f) => f.startsWith("Classeur complet."));
  const octets = readFileSync(join(exemple, "Complet", nom));
  const noms = Object.keys(unzipSync(new Uint8Array(octets))).filter((p) => !p.includes("_rels/"));
  const presentes = { tableaux: noms.filter((p) => p.startsWith("xl/tables/")).length, tcd: noms.filter((p) => p.startsWith("xl/pivotTables/")).length, caches: noms.filter((p) => p.startsWith("xl/pivotCache/")).length, graphiques: noms.filter((p) => p.startsWith("xl/charts/chart")).length, connexions: noms.includes("xl/connections.xml"), requetes: noms.filter((p) => p.startsWith("xl/queryTables/")).length, vba: noms.includes("xl/vbaProject.bin"), customXml: noms.filter((p) => /^customXml\/item\d+\.xml$/.test(p)).length };
  console.log(`${nom} : ${JSON.stringify(presentes)}`);
  if (!presentes.tableaux || !presentes.tcd || !presentes.graphiques || !presentes.connexions || !presentes.requetes || !presentes.customXml) faute(`${nom} : partie manquante`);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(octets);
  console.log(`${nom} : lu par ExcelJS, feuilles ${wb.worksheets.map((w) => `${w.name} [${w.getTables().map((t) => `${t.name} ${t.table.tableRef}`).join(", ")}]`).join(", ")}`);
}

console.log(fautes.length ? `${fautes.length} écart(s)` : "Contrôle : aucun écart");
process.exitCode = fautes.length ? 1 : 0;
