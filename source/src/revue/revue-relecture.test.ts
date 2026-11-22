// Relecture : chaque essai pose la règle attendue et échoue tant que le défaut demeure ; le volet Excel ne tourne qu'avec COMPARATEUR_EXCEL=1.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import ExcelJS from "exceljs";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import type { LigneRevue, Revue } from "../types";
import { ecrireRevue, lignesDeRevue, lireRevue } from "./index";
import { RESULTATS, revueEssai } from "./essai-revue";
import { texteRelu } from "./xml";

const PROJET = process.env.COMPARATEUR_PROJET ?? "";
const EXCEL = process.env.COMPARATEUR_EXCEL === "1";
const ATELIER = join(process.cwd(), "relecture");

async function classeurEssai(): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  wb.addWorksheet("Données").addTable({ name: "T_Donnees", ref: "A1", headerRow: true, columns: [{ name: "Code" }, { name: "Montant" }], rows: [["A", 1], ["B", 2]] });
  return new Uint8Array(await wb.xlsx.writeBuffer());
}

function avecPartie(octets: Uint8Array, chemin: string, remplacer: (texte: string) => string): Uint8Array {
  const parties = unzipSync(octets);
  parties[chemin] = strToU8(remplacer(strFromU8(parties[chemin])));
  return zipSync(parties);
}

/** Longueur, telle qu'Excel la compte, de la plus longue chaîne en ligne d'une feuille. */
const plusLongue = (xml: string) => Math.max(0, ...[...xml.matchAll(/<t xml:space="preserve">([\s\S]*?)<\/t>/g)].map(([, t]) => texteRelu(t).length));

const avecTexte = (revue: Revue, texte: string): Revue => ({ ...revue, commentaires: revue.commentaires.map((c) => (c.id === "k2" ? { ...c, texte } : c)) });

describe("onglet Revue retouché par l'utilisateur", async () => {
  const revue = revueEssai();
  const lignes = lignesDeRevue(revue, RESULTATS);
  const ecrit = ecrireRevue(await classeurEssai(), revue, lignes);

  it("onglet Revue renommé (« Revue octobre ») : l'écriture suivante passe", () => {
    const renomme = avecPartie(ecrit, "xl/workbook.xml", (t) => t.replace("name=\"Revue\"", "name=\"Revue octobre\""));
    expect(() => ecrireRevue(renomme, revue, lignes)).not.toThrow();
  });

  it("mise en page posée sur Revue (relation printerSettings) : le conseil du message, renommer l'onglet, débloque l'écriture", () => {
    const imprime = avecPartie(ecrit, "xl/worksheets/_rels/sheet2.xml.rels", (t) => t.replace("</Relationships>", "<Relationship Id=\"rId2\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/printerSettings\" Target=\"../printerSettings/printerSettings1.bin\"/></Relationships>"));
    expect(() => ecrireRevue(imprime, revue, lignes)).not.toThrow();
    const renomme = avecPartie(imprime, "xl/workbook.xml", (t) => t.replace("name=\"Revue\"", "name=\"Revue imprimée\""));
    expect(() => ecrireRevue(renomme, revue, lignes)).not.toThrow();
  });
});

describe("textes difficiles", async () => {
  const origine = await classeurEssai();

  it("« _x005F_x0041_ » littéral : relu à l'identique", () => {
    const revue = avecTexte(revueEssai(), "code _x005F_x0041_ fin");
    expect(lireRevue(ecrireRevue(origine, revue, lignesDeRevue(revue, RESULTATS)))).toEqual(revue);
  });

  it("U+FFFE et U+FFFF dans un commentaire : gardés dans Revue_Param", () => {
    const revue = avecTexte(revueEssai(), String.fromCharCode(97, 0xfffe, 98, 0xffff, 99));
    expect(lireRevue(ecrireRevue(origine, revue, lignesDeRevue(revue, RESULTATS)))).toEqual(revue);
  });

  it("commentaire de 40 000 caractères, écart de texte de 40 000 caractères : aucune cellule de T_Revue au-delà de 32 767", () => {
    const revue = avecTexte(revueEssai(), "a".repeat(40000));
    const lignes: LigneRevue[] = [...lignesDeRevue(revue, RESULTATS), { ...lignesDeRevue(revue, RESULTATS)[3], ecart: `${"b".repeat(20000)} → ${"c".repeat(20000)}` }];
    const feuille = strFromU8(unzipSync(ecrireRevue(origine, revue, lignes))["xl/worksheets/sheet2.xml"]);
    expect(plusLongue(feuille)).toBeLessThanOrEqual(32767);
  });
});

describe("archives particulières", async () => {
  const origine = await classeurEssai();

  it("archive en mode « stored » : écrite et relue", () => {
    const stockee = zipSync(unzipSync(origine), { level: 0 });
    const revue = revueEssai();
    expect(lireRevue(ecrireRevue(stockee, revue, []))).toEqual(revue);
  });

  it("fichier qui n'est pas une archive (classeur chiffré) : erreur en français", () => {
    const chiffre = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0, 0, 0]);
    expect(() => lireRevue(chiffre)).toThrow(/classeur/i);
  });

  it("classeur OOXML strict sans revue : lireRevue rend null", () => {
    const strict = avecPartie(origine, "xl/workbook.xml", (t) => t.replace("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "http://purl.oclc.org/ooxml/officeDocument/relationships"));
    expect(lireRevue(strict)).toBeNull();
  });

  it("feuille nommée en capitales par son générateur (xl/worksheets/Sheet2.xml) : aucune partie neuve ne la double", () => {
    expect(doublesDeCasse(ecrireRevue(enCapitales(origine), revueEssai(), []))).toEqual([]);
  });
});

/** Classeur dont l'unique feuille est rangée sous `xl/worksheets/Sheet2.xml` : les noms de partie OPC ne distinguent pas la casse. */
function enCapitales(octets: Uint8Array): Uint8Array {
  const { "xl/worksheets/sheet1.xml": feuille, "xl/worksheets/_rels/sheet1.xml.rels": liens, ...reste } = unzipSync(octets);
  const parties = { ...reste, "xl/worksheets/Sheet2.xml": feuille, "xl/worksheets/_rels/Sheet2.xml.rels": liens };
  return avecPartie(avecPartie(zipSync(parties), "xl/_rels/workbook.xml.rels", (t) => t.replace("worksheets/sheet1.xml", "worksheets/Sheet2.xml")), "[Content_Types].xml", (t) => t.replace("/xl/worksheets/sheet1.xml", "/xl/worksheets/Sheet2.xml"));
}

const doublesDeCasse = (octets: Uint8Array) => Object.keys(unzipSync(octets)).filter((n, i, tous) => tous.findIndex((m) => m.toLowerCase() === n.toLowerCase()) !== i);

/* ───────── Volet Excel ───────── */

interface Onglet { nom: string; visibilite: string }
interface Constat { code: number | null; repare: boolean; journal: string[]; onglets: Onglet[]; tableaux: { onglet: string; nom: string; plage: string }[]; erreur: string | null }

function verifier(classeur: string, enregistrer?: string): Constat {
  const args = ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", join(PROJET, "essais", "verifier-excel.ps1"), "-Classeur", classeur, "-Delai", "500", ...(enregistrer ? ["-Enregistrer", enregistrer] : [])];
  const r = spawnSync("powershell.exe", args, { encoding: "utf8", timeout: 600000 });
  if (r.error) throw new Error(`verifier-excel.ps1 sur ${classeur} : ${r.error.message}`);
  const lu: unknown = JSON.parse(r.stdout.trimStart());
  if (typeof lu !== "object" || lu === null) throw new Error(`verifier-excel.ps1 sur ${classeur} : sortie illisible ${r.stdout} ${r.stderr}`);
  return { code: r.status, repare: false, journal: [], onglets: [], tableaux: [], erreur: null, ...lu };
}

/** Lance un script PowerShell dans un Excel à soi (`$xl`) ; l'Excel est arrêté par son PID si le script n'aboutit pas. */
function parExcel(nom: string, corps: string): void {
  mkdirSync(ATELIER, { recursive: true });
  const [script, pid] = [join(ATELIER, `${nom}.ps1`), join(ATELIER, `${nom}.pid`)];
  const entete = ["$ErrorActionPreference = \"Stop\"", "Add-Type -Namespace Relecture -Name Fenetre -MemberDefinition '[DllImport(\"user32.dll\")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint p);'", "$xl = New-Object -ComObject Excel.Application", "$p = [uint32]0", "[Relecture.Fenetre]::GetWindowThreadProcessId([IntPtr]$xl.Hwnd, [ref]$p) | Out-Null", `Set-Content -LiteralPath '${pid}' $p`, "try {", "$xl.Visible = $false; $xl.DisplayAlerts = $false; $xl.AutomationSecurity = 3"];
  const pied = ["} finally {", "foreach ($w in @($xl.Workbooks)) { $w.Close($false) }", "$xl.Quit()", "[Runtime.InteropServices.Marshal]::ReleaseComObject($xl) | Out-Null", "}"];
  writeFileSync(script, String.fromCharCode(0xfeff) + [...entete, corps, ...pied].join("\r\n"), "utf8");
  const r = spawnSync("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", script], { encoding: "utf8", timeout: 900000 });
  if (r.status !== 0) {
    if (existsSync(pid)) spawnSync("taskkill", ["/PID", readFileSync(pid, "utf8").trim(), "/F"]);
    throw new Error(`Script Excel ${nom} : code ${r.status} ${r.error?.message ?? ""} ${r.stderr}`);
  }
}

const chemin = (nom: string) => join(ATELIER, nom);
const donnees = "$ws = $wb.Worksheets.Item(1); $ws.Name = \"Données\"; $ws.Range(\"A1\").Value2 = \"Code\"; $ws.Range(\"B1\").Value2 = \"Montant\"; $ws.Range(\"A2\").Value2 = \"A\"; $ws.Range(\"B2\").Value2 = 1; $ws.Range(\"A3\").Value2 = \"B\"; $ws.Range(\"B3\").Value2 = 2; $ws.Range(\"B4\").Formula = \"=SUM(B2:B3)\"";

/** Classeurs d'épreuve faits par Excel : sans tableau (feuilles masquée, très masquée, de graphique, nom local), vue personnalisée, structure protégée, OOXML strict. */
const SOURCES: Record<string, string> = {
  "sans-tableau.xlsx": [donnees, "while ($wb.Worksheets.Count -lt 4) { $wb.Worksheets.Add([Type]::Missing, $wb.Worksheets.Item($wb.Worksheets.Count)) | Out-Null }", "$wb.Worksheets.Item(2).Name = \"Masquée\"; $wb.Worksheets.Item(2).Visible = 0", "$wb.Worksheets.Item(3).Name = \"TresMasquee\"; $wb.Worksheets.Item(3).Visible = 2", "$wb.Worksheets.Item(4).Name = \"Calcul\"; $wb.Worksheets.Item(4).Range(\"A1\").Formula = \"=Données!B4*2\"", "$wb.Worksheets.Item(4).Names.Add(\"Local\", \"=Calcul!`$A`$1\") | Out-Null", "$wb.Names.Add(\"Global\", \"=Données!`$B`$2\") | Out-Null", "$ch = $wb.Charts.Add(); $ch.SetSourceData($ws.Range(\"A1:B3\")); $ch.Name = \"Graphique\""].join("\r\n"),
  "vues.xlsx": [donnees, "$wb.CustomViews.Add(\"Vue1\", $true, $true) | Out-Null"].join("\r\n"),
  "protege.xlsx": [donnees, "$wb.Protect(\"mdp\", $true, $false)"].join("\r\n"),
};

describe.skipIf(!EXCEL)("dans Excel", () => {
  it("classeurs d'épreuve : revue écrite sans réparation, onglets d'origine inchangés", { timeout: 1800000 }, () => {
    for (const [nom, corps] of Object.entries(SOURCES)) parExcel(nom.replace(/\..*/, ""), `$wb = $xl.Workbooks.Add()\r\n${corps}\r\n$wb.SaveAs('${chemin(nom)}', 51)`);
    const revue = revueEssai();
    expect(() => ecrireRevue(new Uint8Array(readFileSync(chemin("protege.xlsx"))), revue, [])).toThrow("La structure du classeur est protégée : la revue ne peut pas y être ajoutée.");
    const ecrits = Object.keys(SOURCES).filter((nom) => nom !== "protege.xlsx");
    const constats = ecrits.map((nom) => {
      const reference = verifier(chemin(nom));
      const ecrit = chemin(nom.replace(".", "-revue."));
      writeFileSync(ecrit, ecrireRevue(new Uint8Array(readFileSync(chemin(nom))), revue, lignesDeRevue(revue, RESULTATS)));
      const apres = verifier(ecrit);
      return { nom, reference: reference.code, code: apres.code, journal: apres.journal, origine: apres.onglets.slice(0, -2).length === reference.onglets.length && apres.onglets.slice(0, -2).every((o, i) => o.nom === reference.onglets[i].nom && o.visibilite === reference.onglets[i].visibilite) };
    });
    expect(constats).toEqual(ecrits.map((nom) => ({ nom, reference: 0, code: 0, journal: [], origine: true })));
  });

  it("colonne calculée ajoutée à T_Revue et formule posée dans Revue par Excel : réécriture sans réparation", { timeout: 1800000 }, () => {
    const revue = revueEssai();
    const lignes = lignesDeRevue(revue, RESULTATS);
    const premier = chemin("calc-1.xlsx");
    writeFileSync(premier, ecrireRevue(new Uint8Array(readFileSync(chemin("sans-tableau.xlsx"))), revue, lignes));
    parExcel("calc", [`$wb = $xl.Workbooks.Open('${premier}')`, "$ws = $wb.Worksheets.Item(\"Revue\")", "$col = $ws.ListObjects.Item(1).ListColumns.Add(); $col.Name = \"Action\"; $col.DataBodyRange.Formula = \"=1+1\"", "$ws.Range(\"U5\").Formula = \"=2+2\"", `$wb.SaveAs('${chemin("calc-2.xlsx")}', 51)`].join("\r\n"));
    expect(Object.keys(unzipSync(new Uint8Array(readFileSync(chemin("calc-2.xlsx")))))).toContain("xl/calcChain.xml");
    writeFileSync(chemin("calc-3.xlsx"), ecrireRevue(new Uint8Array(readFileSync(chemin("calc-2.xlsx"))), revue, lignes));
    const constat = verifier(chemin("calc-3.xlsx"));
    expect({ code: constat.code, journal: constat.journal }).toEqual({ code: 0, journal: [] });
  });

  it("mise en page de l'onglet Revue par Excel : la revue s'écrit encore", { timeout: 1800000 }, () => {
    const revue = revueEssai();
    const lignes = lignesDeRevue(revue, RESULTATS);
    writeFileSync(chemin("page-1.xlsx"), ecrireRevue(new Uint8Array(readFileSync(chemin("sans-tableau.xlsx"))), revue, lignes));
    parExcel("page", [`$wb = $xl.Workbooks.Open('${chemin("page-1.xlsx")}')`, "$wb.Worksheets.Item(\"Revue\").PageSetup.Orientation = 2", `$wb.SaveAs('${chemin("page-2.xlsx")}', 51)`].join("\r\n"));
    const parties = Object.keys(unzipSync(new Uint8Array(readFileSync(chemin("page-2.xlsx")))));
    expect(parties.filter((p) => p.includes("printerSettings"))).not.toEqual([]);
    expect(() => ecrireRevue(new Uint8Array(readFileSync(chemin("page-2.xlsx"))), revue, lignes)).not.toThrow();
  });

  it("commentaire de 32 767 caractères accepté par Excel ; de 32 768, classeur réparé : à borner avant l'écriture", { timeout: 1800000 }, () => {
    const origine = new Uint8Array(readFileSync(chemin("sans-tableau.xlsx")));
    const codes = [32767, 32768].map((n) => {
      const revue = avecTexte(revueEssai(), "a".repeat(n));
      writeFileSync(chemin(`long-${n}.xlsx`), ecrireRevue(origine, revue, lignesDeRevue(revue, RESULTATS)));
      const constat = verifier(chemin(`long-${n}.xlsx`));
      return { n, code: constat.code, journal: constat.journal };
    });
    expect(codes).toEqual([{ n: 32767, code: 0, journal: [] }, { n: 32768, code: 0, journal: [] }]);
  });

  it("feuille nommée en capitales : sain avant la revue, sain après", { timeout: 1800000 }, async () => {
    const depart = enCapitales(await classeurEssai());
    writeFileSync(chemin("capitales.xlsx"), depart);
    writeFileSync(chemin("capitales-revue.xlsx"), ecrireRevue(depart, revueEssai(), []));
    expect([verifier(chemin("capitales.xlsx")).code, verifier(chemin("capitales-revue.xlsx")).code]).toEqual([0, 0]);
  });

  it("OOXML strict fait par Excel : lireRevue rend null, ecrireRevue refuse en français", { timeout: 1800000 }, () => {
    parExcel("strict", [`$wb = $xl.Workbooks.Add()`, donnees, `$wb.SaveAs('${chemin("strict.xlsx")}', 61)`].join("\r\n"));
    const octets = new Uint8Array(readFileSync(chemin("strict.xlsx")));
    expect(() => ecrireRevue(octets, revueEssai(), [])).toThrow(/Partie/);
    expect(lireRevue(octets)).toBeNull();
  });

  it("grand classeur (environ 50 Mo) : durées d'écriture et de relecture, ouverture sans réparation", { timeout: 3600000 }, () => {
    const gros = chemin("gros.xlsx");
    if (!existsSync(gros)) parExcel("gros", ["$wb = $xl.Workbooks.Add()", "$ws = $wb.Worksheets.Item(1)", "$xl.Calculation = -4135", "for ($d = 1; $d -le 600000; $d += 50000) { $r = $ws.Range(\"A$d\").Resize(50000, 10); $r.Formula = \"=RAND()*1000000\"; $r.Calculate(); $r.Value2 = $r.Value2 }", "$ws.ListObjects.Add(1, $ws.Range(\"A1:J600000\"), $null, 1).Name = \"T_Gros\"", `$wb.SaveAs('${gros}', 51)`].join("\r\n"));
    const octets = new Uint8Array(readFileSync(gros));
    const revue = revueEssai();
    const t0 = performance.now();
    const ecrit = ecrireRevue(octets, revue, lignesDeRevue(revue, RESULTATS));
    const t1 = performance.now();
    expect(lireRevue(ecrit)).toEqual(revue);
    const t2 = performance.now();
    writeFileSync(chemin("gros-revue.xlsx"), ecrit);
    console.log(`grand classeur : ${(octets.length / 1e6).toFixed(1)} Mo, écrit ${(ecrit.length / 1e6).toFixed(1)} Mo ; ecrireRevue ${((t1 - t0) / 1000).toFixed(1)} s, lireRevue ${((t2 - t1) / 1000).toFixed(1)} s`);
    expect(verifier(chemin("gros-revue.xlsx")).code).toBe(0);
  });
});
