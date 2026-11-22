// Épreuve sur des classeurs faits par Excel (jeu d'essai, classeur complet, grand classeur, onglet retouché) : écriture, ouverture par Excel sans réparation, réenregistrement, relecture, réécriture. Le volet Excel ne tourne qu'avec COMPARATEUR_EXCEL=1.
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import ExcelJS from "exceljs";
import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import type { Revue } from "../types";
import { ecrireRevue, lignesDeRevue, lireRevue, reprendreRevueExcel, retouchesDeRevue } from "./index";
import { commentaire, OCTOBRE, RESULTATS, revueEssai, SEPTEMBRE } from "./essai-revue";
import { contenu, donnees, lireArchive, type Entree } from "./zip";

const PROJET = process.env.COMPARATEUR_PROJET ?? "";
const EXEMPLE = join(PROJET, "essais", "jeu-essai");
const EXCEL = process.env.COMPARATEUR_EXCEL === "1";
const ATELIER = join(process.cwd(), "epreuve");
const TOUCHEES = ["xl/workbook.xml", "xl/_rels/workbook.xml.rels", "[Content_Types].xml", "xl/styles.xml"];

interface Onglet { nom: string; visibilite: string }
interface TableauExcel { onglet: string; nom: string; plage: string; masquees: number }
interface Constat { code: number | null; repare: boolean; journal: string[]; onglets: Onglet[]; tableaux: TableauExcel[]; tcd: { onglet: string; nom: string }[]; connexions: string[]; vba: boolean; enregistre: string | null; erreur: string | null }

/** Ouvre le classeur dans un Excel à soi par `essais\verifier-excel.ps1`. */
function verifier(classeur: string, enregistrer?: string): Constat {
  const args = ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", join(PROJET, "essais", "verifier-excel.ps1"), "-Classeur", classeur, "-Delai", "600", ...(enregistrer ? ["-Enregistrer", enregistrer] : [])];
  const r = spawnSync("powershell.exe", args, { encoding: "utf8", timeout: 700000 });
  if (r.error) throw new Error(`verifier-excel.ps1 sur ${classeur} : ${r.error.message}`);
  const lu: unknown = JSON.parse(r.stdout.replace(/^﻿/, ""));
  if (typeof lu !== "object" || lu === null) throw new Error(`verifier-excel.ps1 sur ${classeur} : sortie illisible ${r.stdout} ${r.stderr}`);
  return { code: r.status, repare: false, journal: [], onglets: [], tableaux: [], tcd: [], connexions: [], vba: false, enregistre: null, erreur: null, ...lu };
}

/** Lance un script PowerShell dans un Excel à soi (`$xl`) ; l'Excel est arrêté par son PID si le script échoue. */
function parExcel(nom: string, corps: string): void {
  const [script, pid] = [join(ATELIER, `${nom}.ps1`), join(ATELIER, `${nom}.pid`)];
  const entete = ["$ErrorActionPreference = \"Stop\"", "Add-Type -Namespace Epreuve -Name Fenetre -MemberDefinition '[DllImport(\"user32.dll\")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint p);'", "$xl = New-Object -ComObject Excel.Application", "$p = [uint32]0", "[Epreuve.Fenetre]::GetWindowThreadProcessId([IntPtr]$xl.Hwnd, [ref]$p) | Out-Null", `Set-Content -LiteralPath '${pid}' $p`, "try {", "$xl.Visible = $false; $xl.DisplayAlerts = $false; $xl.AutomationSecurity = 3"];
  const pied = ["} finally {", "foreach ($w in @($xl.Workbooks)) { $w.Close($false) }", "$xl.Quit()", "[Runtime.InteropServices.Marshal]::ReleaseComObject($xl) | Out-Null", "}"];
  writeFileSync(script, String.fromCharCode(0xfeff) + [...entete, corps, ...pied].join("\r\n"), "utf8");
  const r = spawnSync("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", script], { encoding: "utf8", timeout: 900000 });
  if (r.status !== 0) {
    if (existsSync(pid)) spawnSync("taskkill", ["/PID", readFileSync(pid, "utf8").trim(), "/F"]);
    throw new Error(`Script Excel ${nom} : code ${r.status} ${r.error?.message ?? ""} ${r.stderr}`);
  }
}

function revueLourde(): Revue {
  const base = revueEssai();
  const difficile = { ...base.commentaires[1], texte: "Coût < budget & délai\nrevu 👍 _x0041_ « fin »" };
  const nombreux = Array.from({ length: 300 }, (_, i) => commentaire(`g${i}`, `L${i}`, "CAT", OCTOBRE, SEPTEMBRE, "2026-11-12T10:00:00", "Justification détaillée ".repeat(12)));
  return { ...base, commentaires: [base.commentaires[0], difficile, ...base.commentaires.slice(2), ...nombreux] };
}

const lire = (chemin: string) => new Uint8Array(readFileSync(chemin));
/** Vue `Buffer` sans copie, pour comparer de grandes parties. */
const vue = (o: Uint8Array) => Buffer.from(o.buffer, o.byteOffset, o.length);
const horsRevue = (o: { nom?: string; onglet?: string }) => !["Revue", "Revue_Param"].includes(o.nom ?? "") && !["Revue", "Revue octobre"].includes(o.onglet ?? "");
const ressemble = (a: Constat) => ({ onglets: a.onglets.filter(horsRevue), tableaux: a.tableaux.filter(horsRevue), tcd: a.tcd, connexions: a.connexions, vba: a.vba });

const classeurComplet = existsSync(join(EXEMPLE, "Complet")) ? readdirSync(join(EXEMPLE, "Complet")).find((f) => /\.xls[xm]$/.test(f) && !f.startsWith("~$")) : undefined;
/** Nom de la copie dans l'atelier et classeur source ; null = classeur monté par ExcelJS puis enregistré par Excel. */
const SOURCES: [string, string | null][] = [["atlas-10.xlsx", join(EXEMPLE, "Suivi coûts projet ATLAS - 2026-10.xlsx")], [`complet${classeurComplet?.slice(-5) ?? ".xlsx"}`, join(EXEMPLE, "Complet", classeurComplet ?? "Classeur complet.xlsx")], ["gros.xlsx", join(process.cwd(), "relecture", "gros.xlsx")], ["exceljs.xlsx", null]];

describe.each(SOURCES)("épreuve %s", (nom, source) => {
  const present = source === null || existsSync(source);

  it.skipIf(!present || source === null)("en mémoire : revue relue, parties inchangées identiques octet pour octet (données compressées comprises), durées", { timeout: 300000 }, () => {
    const origine = lire(source ?? "");
    const revue = revueLourde();
    const lignes = lignesDeRevue(revue, RESULTATS);
    const t0 = performance.now();
    const ecrit = ecrireRevue(origine, revue, lignes);
    const t1 = performance.now();
    expect(lireRevue(ecrit)).toEqual(revue);
    const t2 = performance.now();
    console.log(`${nom} : ${(origine.length / 1e6).toFixed(1)} Mo ; ecrireRevue ${Math.round(t1 - t0)} ms, lireRevue ${Math.round(t2 - t1)} ms`);
    expect([t1 - t0 < 2000, t2 - t1 < 500]).toEqual([true, true]);
    const [a, b] = [lireArchive(origine), lireArchive(ecrit)];
    // Un classeur du jeu d'essai peut déjà porter une revue : ses deux onglets et son tableau sont réécrits ; toute autre partie à contenu inchangé garde ses octets compressés.
    const paire = (e: Entree): [Entree, Entree] => [e, b.entrees.find((f) => f.nom === e.nom) ?? e];
    const reecrites = a.entrees.filter((e) => !TOUCHEES.includes(e.nom) && Buffer.compare(vue(contenu(a, e)), vue(contenu(b, paire(e)[1]))) !== 0);
    expect(reecrites.length).toBeLessThanOrEqual(3);
    const recompressees = a.entrees.filter((e) => !TOUCHEES.includes(e.nom) && !reecrites.includes(e) && Buffer.compare(vue(donnees(a, e)), vue(donnees(b, paire(e)[1]))) !== 0);
    expect(recompressees.map((e) => e.nom)).toEqual([]);
  });

  it.skipIf(!EXCEL || !present)("dans Excel : sans réparation, réenregistré, relu, réécrit sans réparation ni doublon ; TCD, connexions et VBA gardés", { timeout: 1800000 }, async () => {
    mkdirSync(ATELIER, { recursive: true });
    const depart = join(ATELIER, nom);
    if (source) copyFileSync(source, depart);
    else {
      const wb = new ExcelJS.Workbook();
      wb.addWorksheet("Données").addTable({ name: "T_Donnees", ref: "A1", headerRow: true, columns: [{ name: "Code" }, { name: "Montant" }], rows: [["A", 1], ["B", 2]] });
      writeFileSync(join(ATELIER, "exceljs-brut.xlsx"), new Uint8Array(await wb.xlsx.writeBuffer()));
      expect(verifier(join(ATELIER, "exceljs-brut.xlsx"), depart).code).toBe(0);
    }
    const reference = verifier(depart);
    expect(reference.code, JSON.stringify(reference)).toBe(0);

    const revue = revueLourde();
    const lignes = lignesDeRevue(revue, RESULTATS);
    const premier = join(ATELIER, nom.replace(/\./, "-1."));
    writeFileSync(premier, ecrireRevue(lire(depart), revue, lignes));
    const resauve = join(ATELIER, nom.replace(/\./, "-1-excel."));
    const apres = verifier(premier, resauve);
    expect(apres.code, JSON.stringify(apres)).toBe(0);
    expect(ressemble(apres)).toEqual(ressemble(reference));
    // Un classeur qui porte déjà une revue garde ses deux onglets tels quels (visibilité comprise) ; sinon ils sont ajoutés à la fin.
    const deja = reference.onglets.filter((o) => ["Revue", "Revue_Param"].includes(o.nom));
    expect(apres.onglets.slice(-2)).toEqual(deja.length ? deja : [{ nom: "Revue", visibilite: "visible" }, { nom: "Revue_Param", visibilite: "masque" }]);
    expect(apres.tableaux.filter((t) => t.onglet === "Revue")).toEqual([{ onglet: "Revue", nom: "T_Revue", plage: `A3:T${lignes.length + 3}`, masquees: 0 }]);

    const parExcelResauve = lire(resauve);
    expect(strFromU8(unzipSync(parExcelResauve)["xl/sharedStrings.xml"])).toContain("Comparateur Excel");
    expect(lireRevue(parExcelResauve)).toEqual(revue);

    const suite: Revue = { ...revue, titre: "Revue ATLAS, seconde passe" };
    const second = join(ATELIER, nom.replace(/\./, "-2."));
    writeFileSync(second, ecrireRevue(parExcelResauve, suite, lignes.slice(0, 3)));
    const encore = verifier(second);
    expect(encore.code, JSON.stringify(encore)).toBe(0);
    expect(encore.onglets).toEqual(apres.onglets);
    expect(ressemble(encore)).toEqual(ressemble(reference));
    expect(encore.tableaux.filter((t) => t.onglet === "Revue")).toEqual([{ onglet: "Revue", nom: "T_Revue", plage: "A3:T6", masquees: 0 }]);
    expect(lireRevue(lire(second))).toEqual(suite);
  });
});

/** Revue écrite avant le drapeau « à suivre » (18 colonnes, statut `aSuivre`) puis enregistrée par Excel ; gardée dans l'atelier. */
const ANCIENNE = join(process.cwd(), "relecture", "ancienne-revue.xlsx");

describe.skipIf(!EXCEL || !existsSync(ANCIENNE))("épreuve d'une revue écrite avant le drapeau « à suivre »", () => {
  it("relue au modèle actuel, réécrite avec la colonne « À suivre » sans réparation, réenregistrée, relue, réécrite", { timeout: 1800000 }, () => {
    mkdirSync(ATELIER, { recursive: true });
    const chemin = (n: string) => join(ATELIER, n);
    const ancienne = lire(ANCIENNE);
    const relue = lireRevue(ancienne);
    expect(relue?.commentaires.filter((c) => c.suivi).map((c) => [c.id, c.statut, c.accepte])).toEqual([["k2", "justifie", false]]);
    expect(retouchesDeRevue(ancienne)).toEqual([]);
    const revue = relue ?? revueLourde();
    const lignes = lignesDeRevue(revue, RESULTATS);
    expect(lignes.filter((l) => l.suivi).map((l) => [l.pivot, l.statut])).toEqual([["1.1", "Justifié"]]);
    writeFileSync(chemin("ancienne-1.xlsx"), ecrireRevue(ancienne, revue, lignes));
    const apres = verifier(chemin("ancienne-1.xlsx"), chemin("ancienne-1-excel.xlsx"));
    expect({ code: apres.code, journal: apres.journal }).toEqual({ code: 0, journal: [] });
    expect(apres.tableaux.filter((t) => t.nom === "T_Revue")).toEqual([{ onglet: "Revue", nom: "T_Revue", plage: `A3:T${lignes.length + 3}`, masquees: 0 }]);
    expect(apres.onglets).toEqual(verifier(ANCIENNE).onglets);
    const resauve = lire(chemin("ancienne-1-excel.xlsx"));
    expect(lireRevue(resauve)).toEqual(revue);
    writeFileSync(chemin("ancienne-2.xlsx"), ecrireRevue(resauve, revue, lignes.slice(0, 3)));
    expect(verifier(chemin("ancienne-2.xlsx")).code).toBe(0);
  });
});

describe.skipIf(!EXCEL || !existsSync(join(EXEMPLE, "Suivi coûts projet ATLAS - 2026-10.xlsx")))("épreuve de l'onglet retouché dans Excel", () => {
  it("colonne ajoutée, formule, orientation de page, onglet renommé : retouches listées, réécriture en place sans réparation, réenregistrée, relue, réécrite", { timeout: 1800000 }, () => {
    mkdirSync(ATELIER, { recursive: true });
    const revue = revueLourde();
    const lignes = lignesDeRevue(revue, RESULTATS);
    const chemin = (n: string) => join(ATELIER, n);
    writeFileSync(chemin("retouche-1.xlsx"), ecrireRevue(lire(join(EXEMPLE, "Suivi coûts projet ATLAS - 2026-10.xlsx")), revue, lignes));
    parExcel("retouche", [`$wb = $xl.Workbooks.Open('${chemin("retouche-1.xlsx")}')`, "$ws = $wb.Worksheets.Item(\"Revue\")", "$col = $ws.ListObjects.Item(1).ListColumns.Add(); $col.Name = \"Suivi\"; $col.DataBodyRange.Formula = \"=1+1\"", "$ws.Range(\"W5\").Formula = \"=2+2\"", "$ws.PageSetup.Orientation = 2", "$ws.Name = \"Revue octobre\"", `$wb.SaveAs('${chemin("retouche-2.xlsx")}', 51)`].join("\r\n"));
    const retouche = lire(chemin("retouche-2.xlsx"));
    expect(Object.keys(unzipSync(retouche)).filter((p) => /calcChain|printerSettings/.test(p))).toHaveLength(2);
    expect(retouchesDeRevue(retouche)).toEqual(["colonne « Suivi » ajoutée à T_Revue", `${lignes.length + 1} formules`, "1 cellule remplie hors du tableau"]);
    writeFileSync(chemin("retouche-3.xlsx"), ecrireRevue(retouche, revue, lignes));
    const apres = verifier(chemin("retouche-3.xlsx"), chemin("retouche-3-excel.xlsx"));
    expect({ code: apres.code, journal: apres.journal }).toEqual({ code: 0, journal: [] });
    expect(apres.onglets.slice(-2).map((o) => o.nom)).toEqual(["Revue octobre", "Revue_Param"]);
    expect(apres.tableaux.filter((t) => t.nom === "T_Revue")).toEqual([{ onglet: "Revue octobre", nom: "T_Revue", plage: `A3:T${lignes.length + 3}`, masquees: 0 }]);
    expect(Object.keys(unzipSync(lire(chemin("retouche-3.xlsx")))).filter((p) => p.includes("printerSettings"))).toHaveLength(1);
    expect(retouchesDeRevue(lire(chemin("retouche-3.xlsx")))).toEqual([]);
    expect(lireRevue(lire(chemin("retouche-3-excel.xlsx")))).toEqual(revue);
    const suite: Revue = { ...revue, titre: "Après retouche" };
    writeFileSync(chemin("retouche-4.xlsx"), ecrireRevue(lire(chemin("retouche-3-excel.xlsx")), suite, lignes.slice(0, 3)));
    const encore = verifier(chemin("retouche-4.xlsx"));
    expect({ code: encore.code, onglets: encore.onglets }).toEqual({ code: 0, onglets: apres.onglets });
    expect(lireRevue(lire(chemin("retouche-4.xlsx")))).toEqual(suite);
  });

  it("filtre et tri posés dans T_Revue, en-tête renommé, fusion sous le tableau : réécrit avec plus puis moins de lignes, toutes visibles, sans réparation", { timeout: 1800000 }, () => {
    mkdirSync(ATELIER, { recursive: true });
    const chemin = (n: string) => join(ATELIER, n);
    const revue = revueLourde();
    const lignes = lignesDeRevue(revue, RESULTATS);
    writeFileSync(chemin("filtre-1.xlsx"), ecrireRevue(lire(join(EXEMPLE, "Suivi coûts projet ATLAS - 2026-10.xlsx")), revue, lignes));
    const fin = lignes.length + 3;
    parExcel("filtre", [`$wb = $xl.Workbooks.Open('${chemin("filtre-1.xlsx")}')`, "$ws = $wb.Worksheets.Item(\"Revue\")", "$lo = $ws.ListObjects.Item(\"T_Revue\")", "$lo.Range.AutoFilter(6, \"Commentaire\") | Out-Null", "$lo.Sort.SortFields.Clear(); $lo.Sort.SortFields.Add($lo.ListColumns.Item(2).Range, 0, 2) | Out-Null; $lo.Sort.Header = 1; $lo.Sort.Apply()", "$lo.ListColumns.Item(14).Name = \"Origine\"", `$ws.Range("A${fin + 5}:C${fin + 6}").Merge(); $ws.Range("W5:X6").Merge()`, `$wb.SaveAs('${chemin("filtre-2.xlsx")}', 51)`].join("\r\n"));
    const filtre = lire(chemin("filtre-2.xlsx"));
    const partieDe = (o: Uint8Array, motif: RegExp) => Object.entries(unzipSync(o)).filter(([n, d]) => /^xl\/(worksheets\/sheet|tables\/table)\d+\.xml$/.test(n) && motif.test(strFromU8(d))).map(([n]) => n);
    // Le suivi porte déjà des lignes masquées (groupes repliés) et des fusions (bandeaux) dans ses autres onglets : on compte ce que le filtre, le tri et la fusion ajoutent.
    const motifs = [/<filterColumn\b/, /<sortState\b/, /<row [^>]*hidden="1"/, /<mergeCell\b/];
    const depart = motifs.map((m) => partieDe(lire(chemin("filtre-1.xlsx")), m).length);
    expect(motifs.map((m, i) => partieDe(filtre, m).length - depart[i])).toEqual([1, 1, 1, 1]);
    expect(retouchesDeRevue(filtre)).toEqual(["colonne « Cause » de T_Revue renommée en « Origine »", `cellules fusionnées A${fin + 5}:C${fin + 6} sur la zone du tableau`]);
    const ongletsAvant = verifier(chemin("filtre-2.xlsx")).onglets;

    const plus: Revue = { ...revue, commentaires: [...revue.commentaires, ...Array.from({ length: 50 }, (_, i) => commentaire(`p${i}`, `P${i}`, "CAT", OCTOBRE, SEPTEMBRE, "2026-11-13T10:00:00", "Ajout"))] };
    const lignesPlus = lignesDeRevue(plus, RESULTATS);
    writeFileSync(chemin("filtre-3.xlsx"), ecrireRevue(filtre, plus, lignesPlus));
    const ecritPlus = lire(chemin("filtre-3.xlsx"));
    expect(motifs.map((m) => partieDe(ecritPlus, m).length)).toEqual([0, 0, depart[2], depart[3] + 1]);
    expect([partieDe(ecritPlus, /filterMode="1"/), partieDe(ecritPlus, new RegExp(`ref="A${fin + 5}:C${fin + 6}"`)), partieDe(ecritPlus, /<mergeCell ref="W5:X6"\/>/).length]).toEqual([[], [], 1]);
    expect(retouchesDeRevue(ecritPlus)).toEqual([]);
    const apresPlus = verifier(chemin("filtre-3.xlsx"), chemin("filtre-3-excel.xlsx"));
    expect({ code: apresPlus.code, journal: apresPlus.journal, onglets: apresPlus.onglets }).toEqual({ code: 0, journal: [], onglets: ongletsAvant });
    expect(apresPlus.tableaux.filter((t) => t.nom === "T_Revue")).toEqual([{ onglet: "Revue", nom: "T_Revue", plage: `A3:T${lignesPlus.length + 3}`, masquees: 0 }]);
    expect(lireRevue(lire(chemin("filtre-3-excel.xlsx")))).toEqual(plus);

    writeFileSync(chemin("filtre-4.xlsx"), ecrireRevue(filtre, revue, lignes.slice(0, 3)));
    const apresMoins = verifier(chemin("filtre-4.xlsx"), chemin("filtre-4-excel.xlsx"));
    expect({ code: apresMoins.code, journal: apresMoins.journal, onglets: apresMoins.onglets }).toEqual({ code: 0, journal: [], onglets: ongletsAvant });
    expect(apresMoins.tableaux.filter((t) => t.nom === "T_Revue")).toEqual([{ onglet: "Revue", nom: "T_Revue", plage: "A3:T6", masquees: 0 }]);
    expect(lireRevue(lire(chemin("filtre-4-excel.xlsx")))).toEqual(revue);
  });
});

describe.skipIf(!EXCEL || !existsSync(join(EXEMPLE, "Suivi coûts projet ATLAS - 2026-10.xlsx")))("épreuve de la reprise d'un onglet Revue modifié dans Excel", () => {
  it("statut posé sur toutes les lignes, un commentaire changé, tri posé, enregistré par Excel : repris ; réécrit sain et conforme", { timeout: 1800000 }, () => {
    mkdirSync(ATELIER, { recursive: true });
    const chemin = (n: string) => join(ATELIER, n);
    const revue = revueLourde();
    const lignes = lignesDeRevue(revue, RESULTATS);
    writeFileSync(chemin("reprise-1.xlsx"), ecrireRevue(lire(join(EXEMPLE, "Suivi coûts projet ATLAS - 2026-10.xlsx")), revue, lignes));
    parExcel("reprise", [`$wb = $xl.Workbooks.Open('${chemin("reprise-1.xlsx")}')`, "$lo = $wb.Worksheets.Item(\"Revue\").ListObjects.Item(\"T_Revue\")", "$lo.ListColumns.Item(\"Statut\").DataBodyRange.Value2 = \"Justifié\"", "$lo.ListColumns.Item(\"Commentaire\").DataBodyRange.Cells.Item(2).Value2 = \"Repris d'Excel\"", "$lo.Sort.SortFields.Clear(); $lo.Sort.SortFields.Add($lo.ListColumns.Item(\"Pivot\").Range, 0, 2) | Out-Null; $lo.Sort.Header = 1; $lo.Sort.Apply()", `$wb.SaveAs('${chemin("reprise-2.xlsx")}', 51)`].join("\r\n"));
    const modifie = lire(chemin("reprise-2.xlsx"));
    expect(strFromU8(unzipSync(modifie)["xl/sharedStrings.xml"])).toContain("Repris d'Excel");
    const { revue: reprise, changements } = reprendreRevueExcel(modifie, revue);
    // À justifier avant : la ligne supprimée 1.3, l'écart 1.2 face à septembre, l'écart 1.1 face à août ; le commentaire changé est celui de la 2e ligne (1.4, ligne ajoutée).
    expect(changements).toEqual(["3 écarts passés à justifié, 1 commentaire modifié."]);
    const relues = lignesDeRevue(reprise, RESULTATS);
    expect(relues.filter((l) => l.etat !== null && l.etat !== "justifie")).toEqual([]);
    expect(relues.find((l) => l.pivot === "1.4")?.commentaire).toBe("Repris d'Excel");
    expect(relues.filter((l) => l.statut === "Justifié (accepté)").map((l) => l.pivot)).toEqual(["1.3", "1.2", "1.1"]);
    writeFileSync(chemin("reprise-3.xlsx"), ecrireRevue(modifie, reprise, relues));
    const apres = verifier(chemin("reprise-3.xlsx"), chemin("reprise-3-excel.xlsx"));
    expect({ code: apres.code, journal: apres.journal }).toEqual({ code: 0, journal: [] });
    expect(apres.tableaux.filter((x) => x.nom === "T_Revue")).toEqual([{ onglet: "Revue", nom: "T_Revue", plage: `A3:T${relues.length + 3}`, masquees: 0 }]);
    const resauve = lire(chemin("reprise-3-excel.xlsx"));
    expect(lireRevue(resauve)).toEqual(reprise);
    expect(reprendreRevueExcel(resauve, reprise).changements).toEqual([]);
  });
});

const RETOUCHE = join(PROJET, "Exemple", "Suivi coûts projet ATLAS - 2026-10.xlsx");

describe.skipIf(!existsSync(RETOUCHE))("reprise sur une copie du classeur d'octobre retouché dans Excel", () => {
  it("onglet Revue écrit avant la Réf., statuts passés à « Justifié » dans Excel : repris", () => {
    mkdirSync(ATELIER, { recursive: true });
    // Copie dans l'atelier ; l'original de Exemple\ n'est que lu.
    const copie = join(ATELIER, "octobre-retouche.xlsx");
    copyFileSync(RETOUCHE, copie);
    const octets = lire(copie);
    const revue = lireRevue(octets);
    if (!revue) throw new Error(`La copie de ${RETOUCHE} (${octets.length} octets) ne porte pas de revue.`);
    const { revue: reprise, changements } = reprendreRevueExcel(octets, revue);
    console.log(`reprise octobre : ${JSON.stringify(changements)}`);
    expect(changements[0]).toMatch(/^\d+ écarts? passés? à justifié/);
    expect(changements.some((x) => /absente|aucune ancre/.test(x))).toBe(false);
    const justifies = (r: Revue) => r.commentaires.filter((c) => c.periode === r.principal.id && c.statut === "justifie").length;
    expect(justifies(reprise)).toBeGreaterThan(justifies(revue));
  });
});

