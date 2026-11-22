// Essais de l'écriture de la revue dans un classeur monté en mémoire par ExcelJS : aller-retour, parties intactes, réécriture en place, retouches, noms, styles, contenus difficiles, refus.
import ExcelJS from "exceljs";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import type { Revue } from "../types";
import { COLONNES_REVUE, ecrireRevue, lignesDeRevue, lireRevue, retouchesDeRevue, versJson } from "./index";
import { commentaire, OCTOBRE, RESULTATS, revueEssai, SEPTEMBRE } from "./essai-revue";
import { verifierXml } from "./xml";
import { donnees, lireArchive } from "./zip";

const TOUCHEES = ["xl/workbook.xml", "xl/_rels/workbook.xml.rels", "[Content_Types].xml", "xl/styles.xml"];
const MENTION = /^Onglet écrit par le Comparateur Excel le \d{4}-\d\d-\d\d \d\d:\d\d\. Il est réécrit à chaque enregistrement de la revue : ne pas le modifier, copier ses données pour les retravailler\.$/;

async function classeurEssai(): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  const donneesFeuille = wb.addWorksheet("Données");
  donneesFeuille.addTable({ name: "T_Donnees", ref: "A1", headerRow: true, columns: [{ name: "Code" }, { name: "Montant" }], rows: [["A", 1], ["B", 2]] });
  donneesFeuille.getCell("D1").value = "Texte partagé";
  wb.addWorksheet("Autre").getCell("A1").value = 3;
  wb.definedNames.add("'Données'!$A$1", "Origine");
  return new Uint8Array(await wb.xlsx.writeBuffer());
}

/** Classeur réenregistré par ExcelJS : parties renommées, chaînes passées dans `sharedStrings.xml`, comme après un enregistrement par Excel. */
async function reenregistre(octets: Uint8Array): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(new Uint8Array(octets).buffer);
  return new Uint8Array(await wb.xlsx.writeBuffer());
}

function avecPartie(octets: Uint8Array, chemin: string, remplacer: (texte: string) => string): Uint8Array {
  const parties = unzipSync(octets);
  parties[chemin] = strToU8(remplacer(strFromU8(parties[chemin])));
  return zipSync(parties);
}

const partie = (octets: Uint8Array, chemin: string) => strFromU8(unzipSync(octets)[chemin]);
const onglets = (octets: Uint8Array) => [...partie(octets, "xl/workbook.xml").matchAll(/<sheet\b[^>]*>/g)].map(([b]) => b);
const noms = (octets: Uint8Array) => onglets(octets).map((b) => /name="([^"]*)"/.exec(b)?.[1]);
const tableaux = (octets: Uint8Array) => Object.keys(unzipSync(octets)).filter((c) => c.startsWith("xl/tables/"));
const xfs = (styles: string) => [.../<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/.exec(styles)?.[1].matchAll(/<xf\b[^>]*?(?:\/>|>[\s\S]*?<\/xf>)/g) ?? []].map(([x]) => x);

/** Le texte d'arrivée ne diffère du texte de départ que par une insertion en un seul endroit. */
function insertionSeule(avant: string, apres: string): boolean {
  let debut = 0;
  while (debut < avant.length && avant[debut] === apres[debut]) debut++;
  return avant.slice(debut) === apres.slice(apres.length - (avant.length - debut));
}

describe("ecrireRevue puis lireRevue, classeur monté par ExcelJS", async () => {
  const origine = await classeurEssai();
  const revue = revueEssai();
  const lignes = lignesDeRevue(revue, RESULTATS);
  const ecrit = ecrireRevue(origine, revue, lignes);

  it("lireRevue rend la même revue ; null sur un classeur sans revue", () => {
    expect(lireRevue(ecrit)).toEqual(revue);
    expect(lireRevue(origine)).toBeNull();
  });

  it("parties inchangées copiées octet pour octet, données compressées comprises, dans le même ordre ; parties neuves à la fin", () => {
    const [a, b] = [lireArchive(origine), lireArchive(ecrit)];
    const inchangees = a.entrees.filter((e) => !TOUCHEES.includes(e.nom));
    for (const e of inchangees) expect(donnees(b, b.entrees.find((f) => f.nom === e.nom) ?? e), e.nom).toEqual(donnees(a, e));
    expect(b.entrees.slice(0, a.entrees.length).map((e) => e.nom)).toEqual(a.entrees.map((e) => e.nom));
    expect(b.entrees.slice(a.entrees.length).map((e) => e.nom)).toEqual(["xl/worksheets/sheet3.xml", "xl/worksheets/_rels/sheet3.xml.rels", "xl/tables/table2.xml", "xl/worksheets/sheet4.xml"]);
    for (const c of Object.keys(unzipSync(ecrit))) if (/\.(xml|rels)$/.test(c)) verifierXml(partie(ecrit, c), c);
  });

  it("workbook.xml, ses liens et les types complétés par insertion seule ; styles.xml : trois formats ajoutés en fin de cellXfs, les autres inchangés", () => {
    for (const c of TOUCHEES.slice(0, 3)) expect(insertionSeule(partie(origine, c), partie(ecrit, c)), c).toBe(true);
    const [avant, apres] = [xfs(partie(origine, "xl/styles.xml")), xfs(partie(ecrit, "xl/styles.xml"))];
    expect(apres.slice(0, avant.length)).toEqual(avant);
    expect(apres.slice(avant.length).map((x) => /numFmtId="(\d+)"/.exec(x)?.[1])).toEqual(["4", "10", "0", "0"]);
    expect(partie(ecrit, "xl/styles.xml")).toContain(`<cellXfs count="${apres.length}">`);
  });

  it("onglets ajoutés à la fin, Revue_Param masqué ; tableau T_Revue de la ligne 3", () => {
    expect(onglets(ecrit).slice(2)).toEqual(["<sheet name=\"Revue\" sheetId=\"3\" r:id=\"rId6\"/>", "<sheet name=\"Revue_Param\" sheetId=\"4\" state=\"hidden\" r:id=\"rId7\"/>"]);
    expect(partie(ecrit, "xl/tables/table2.xml")).toMatch(/^<\?xml[^>]*>\r\n<table [^>]* id="2" name="T_Revue" displayName="T_Revue" ref="A3:T10"/);
  });

  it("ExcelJS relit le classeur : mention en A1, en-têtes en ligne 3, nombres, % et renvoi à la ligne, date lisible", async () => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(new Uint8Array(ecrit).buffer);
    expect(wb.worksheets.map((w) => [w.name, w.state])).toEqual([["Données", "visible"], ["Autre", "visible"], ["Revue", "visible"], ["Revue_Param", "hidden"]]);
    const feuille = wb.getWorksheet("Revue");
    expect(String(feuille?.getCell("A1").value)).toMatch(MENTION);
    expect(feuille?.getRow(3).values).toEqual([undefined, ...COLONNES_REVUE.map((k) => k.titre)]);
    expect([2, 10, 11, 13, 18].map((c) => feuille?.getRow(4).getCell(c).value)).toEqual(["1.1", 12, 0.12, "Oui", "2026-11-12 09:30"]);
    expect([feuille?.getCell("J4").numFmt, feuille?.getCell("K4").numFmt, feuille?.getCell("P4").alignment]).toEqual(["#,##0.00", "0.00%", { vertical: "top", wrapText: true }]);
    expect(feuille?.getColumn(16).width).toBe(60);
    expect(wb.getWorksheet("Revue_Param")?.getCell("A1").value).toBe("Comparateur Excel — revue (ne pas modifier)");
  });

  it("seconde écriture : données remplacées en place, sans doublon ; styles non ajoutés deux fois", () => {
    const modifiee: Revue = { ...revue, titre: "Revue ATLAS, seconde passe" };
    const encore = ecrireRevue(ecrit, modifiee, lignes.slice(0, 2));
    expect(onglets(encore)).toEqual(onglets(ecrit));
    expect(tableaux(encore)).toEqual(tableaux(ecrit));
    expect(Object.keys(unzipSync(encore))).toEqual(Object.keys(unzipSync(ecrit)));
    expect(lireRevue(encore)).toEqual(modifiee);
    expect(partie(encore, "xl/tables/table2.xml")).toContain("ref=\"A3:T5\"");
    expect(partie(encore, "xl/styles.xml")).toBe(partie(ecrit, "xl/styles.xml"));
    expect(partie(encore, "xl/workbook.xml")).toBe(partie(ecrit, "xl/workbook.xml"));
  });

  it("après réenregistrement (parties renommées, chaînes partagées) : relue à l'identique, réécrite sans doublon", async () => {
    const resauve = await reenregistre(ecrit);
    expect(partie(resauve, "xl/sharedStrings.xml")).toContain("Comparateur Excel");
    expect(lireRevue(resauve)).toEqual(revue);
    const encore = ecrireRevue(resauve, revue, lignes);
    expect(noms(encore)).toEqual(noms(resauve));
    expect(tableaux(encore)).toEqual(tableaux(resauve));
    expect(xfs(partie(encore, "xl/styles.xml"))).toHaveLength(xfs(partie(resauve, "xl/styles.xml")).length);
    expect(lireRevue(encore)).toEqual(revue);
  });

  it("sans ligne : une ligne vide, le tableau reste valide", () => {
    const vide = ecrireRevue(origine, revue, []);
    expect(partie(vide, "xl/tables/table2.xml")).toContain("ref=\"A3:T4\"");
    expect(lireRevue(vide)).toEqual(revue);
  });

  it("COLONNES_REVUE : les 20 colonnes de T_Revue dans l'ordre", () => {
    expect(COLONNES_REVUE.map((k) => k.titre)).toEqual(["Tableau", "Pivot", "Colonne", "Version principale", "Version comparée", "Nature", "Valeur comparée", "Valeur principale", "Écart", "Écart (valeur)", "Écart (%)", "Lecture", "Significatif", "Cause", "Statut", "Commentaire", "Auteur", "Date", "À suivre", "Réf. (outil, ne pas modifier)"]);
  });
});

describe("onglets retouchés, renommés, supprimés ; noms pris", async () => {
  const origine = await classeurEssai();
  const revue = revueEssai();
  const lignes = lignesDeRevue(revue, RESULTATS);
  const ecrit = ecrireRevue(origine, revue, lignes);
  const feuille = "xl/worksheets/sheet3.xml";

  it("colonne ajoutée à T_Revue, formules, cellule hors du tableau : listées par retouchesDeRevue, retirées par l'écriture", () => {
    const table = avecPartie(ecrit, "xl/tables/table2.xml", (t) => t.replace(/A3:T10/g, "A3:U10").replace("count=\"20\"", "count=\"21\"").replace("</tableColumns>", "<tableColumn id=\"21\" name=\"Suivi\"/></tableColumns>"));
    const retouche = avecPartie(table, feuille, (t) => t.replace("</row><row r=\"4\">", "<c r=\"U3\" t=\"inlineStr\"><is><t>Suivi</t></is></c></row><row r=\"4\">").replace("</row><row r=\"5\">", "<c r=\"U4\"><f>1+1</f><v>2</v></c></row><row r=\"5\">").replace("</sheetData>", "<row r=\"20\"><c r=\"U20\"><f>2+2</f><v>4</v></c></row></sheetData>"));
    expect(retouchesDeRevue(retouche)).toEqual(["colonne « Suivi » ajoutée à T_Revue", "2 formules", "1 cellule remplie hors du tableau"]);
    expect(retouchesDeRevue(ecrit)).toEqual([]);
    expect(retouchesDeRevue(origine)).toEqual([]);
    const reecrit = ecrireRevue(retouche, revue, lignes);
    expect(partie(reecrit, "xl/tables/table2.xml")).toMatch(/ref="A3:T10"[\s\S]*<tableColumns count="20">/);
    expect(retouchesDeRevue(reecrit)).toEqual([]);
  });

  it("en-tête renommé, colonne retirée : tableau reconnu, renommage annoncé, en-têtes remis ; moins de la moitié de nos en-têtes (11 renommés sur 20) : plus le nôtre", () => {
    const renomme = avecPartie(ecrit, "xl/tables/table2.xml", (t) => t.replace("name=\"Cause\"", "name=\"Origine\"").replace("<tableColumn id=\"18\" name=\"Date\"/>", "").replace("count=\"20\"", "count=\"19\""));
    expect(retouchesDeRevue(renomme)).toEqual(["colonne « Cause » de T_Revue renommée en « Origine »", "colonne « Date » retirée de T_Revue"]);
    const reecrit = ecrireRevue(renomme, revue, lignes);
    expect(noms(reecrit)).toEqual(noms(ecrit));
    expect(partie(reecrit, "xl/tables/table2.xml")).toContain("<tableColumn id=\"14\" name=\"Cause\"/>");
    expect(retouchesDeRevue(reecrit)).toEqual([]);
    const meconnaissable = avecPartie(ecrit, "xl/tables/table2.xml", (t) => COLONNES_REVUE.slice(0, 11).reduce((x, k, i) => x.replace(`name="${k.titre}"`, `name="Autre ${i}"`), t));
    expect(noms(ecrireRevue(meconnaissable, revue, lignes))).toEqual(["Données", "Autre", "Revue", "Revue_Param", "Revue des écarts"]);
  });

  it("fusions sur la zone du tableau et marque de filtre : annoncées, retirées ; fusion hors zone gardée", () => {
    const fusionne = avecPartie(ecrit, feuille, (t) => t.replace("<dimension", "<sheetPr filterMode=\"1\"/><dimension").replace("</sheetData>", "</sheetData><mergeCells count=\"2\"><mergeCell ref=\"A20:C21\"/><mergeCell ref=\"W5:X6\"/></mergeCells>"));
    expect(retouchesDeRevue(fusionne)).toEqual(["cellules fusionnées A20:C21 sur la zone du tableau"]);
    const reecrit = partie(ecrireRevue(fusionne, revue, lignes), feuille);
    expect(reecrit).toContain("<sheetPr/><dimension");
    expect(reecrit).toContain("<mergeCells count=\"1\"><mergeCell ref=\"W5:X6\"/></mergeCells>");
  });

  it("valeurs retouchées dans les colonnes calculées (Écart, Écart (valeur)) : listées par colonne ; un nombre réécrit autrement par Excel n'en est pas une", () => {
    const remplacer = (xml: string, ref: string, cellule: string) => xml.replace(new RegExp(`<c r="${ref}"[^>]*?(?:/>|>[\\s\\S]*?</c>)`), () => cellule);
    const retouche = avecPartie(ecrit, feuille, (t) => [["I4", "<c r=\"I4\" t=\"inlineStr\"><is><t>+15 k€</t></is></c>"], ["I7", "<c r=\"I7\" t=\"inlineStr\"><is><t>Clos</t></is></c>"], ["J4", "<c r=\"J4\"><v>13</v></c>"], ["K4", "<c r=\"K4\"><v>0.12000000000000001</v></c>"]].reduce((x, [ref, c]) => remplacer(x, ref, c), t));
    expect(retouchesDeRevue(retouche)).toEqual(["2 valeurs retouchées dans la colonne « Écart » : elles seront réécrites", "1 valeur retouchée dans la colonne « Écart (valeur) » : elle sera réécrite"]);
    expect(retouchesDeRevue(ecrireRevue(retouche, revue, lignes))).toEqual([]);
  });

  it("mise en page et relation printerSettings gardées : seule la zone des données change", () => {
    const imprime = avecPartie(avecPartie(ecrit, `xl/worksheets/_rels/sheet3.xml.rels`, (t) => t.replace("</Relationships>", "<Relationship Id=\"rId2\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/printerSettings\" Target=\"../printerSettings/printerSettings1.bin\"/></Relationships>")), feuille, (t) => t.replace("<tableParts", "<pageSetup orientation=\"landscape\" r:id=\"rId2\"/><tableParts"));
    const reecrit = ecrireRevue(imprime, revue, lignes.slice(0, 1));
    expect(partie(reecrit, "xl/worksheets/_rels/sheet3.xml.rels")).toBe(partie(imprime, "xl/worksheets/_rels/sheet3.xml.rels"));
    const horsDonnees = (t: string) => t.replace(/<dimension[^>]*\/>/, "").replace(/<sheetData>[\s\S]*<\/sheetData>/, "");
    expect(horsDonnees(partie(reecrit, feuille))).toBe(horsDonnees(partie(imprime, feuille)));
  });

  it("calcChain : renvois vers l'onglet réécrit retirés, les autres gardés avec leur feuille ; partie vide retirée avec sa relation et son type", () => {
    const avecChaine = (cellules: string) => {
      const parties = unzipSync(ecrit);
      parties["xl/calcChain.xml"] = strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n<calcChain xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${cellules}</calcChain>`);
      parties["xl/_rels/workbook.xml.rels"] = strToU8(strFromU8(parties["xl/_rels/workbook.xml.rels"]).replace("</Relationships>", "<Relationship Id=\"rId99\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/calcChain\" Target=\"calcChain.xml\"/></Relationships>"));
      parties["[Content_Types].xml"] = strToU8(strFromU8(parties["[Content_Types].xml"]).replace("</Types>", "<Override PartName=\"/xl/calcChain.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.calcChain+xml\"/></Types>"));
      return zipSync(parties);
    };
    const melange = ecrireRevue(avecChaine("<c r=\"S4\" i=\"3\"/><c r=\"U20\"/><c r=\"B4\" i=\"1\" l=\"1\"/><c r=\"B5\"/>"), revue, lignes);
    expect(partie(melange, "xl/calcChain.xml")).toContain("<calcChain xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\"><c r=\"B4\" i=\"1\" l=\"1\"/><c i=\"1\" r=\"B5\"/></calcChain>");
    const seul = ecrireRevue(avecChaine("<c r=\"S4\" i=\"3\"/><c r=\"U20\"/>"), revue, lignes);
    expect(Object.keys(unzipSync(seul))).not.toContain("xl/calcChain.xml");
    expect(partie(seul, "xl/_rels/workbook.xml.rels")).not.toContain("calcChain");
    expect(partie(seul, "[Content_Types].xml")).not.toContain("calcChain");
  });

  it("onglets renommés : reconnus par T_Revue et par A1, réécrits en place sous leur nom", () => {
    const renomme = avecPartie(ecrit, "xl/workbook.xml", (t) => t.replace("name=\"Revue\"", "name=\"Revue octobre\"").replace("name=\"Revue_Param\"", "name=\"Mémoire\""));
    const reecrit = ecrireRevue(renomme, { ...revue, titre: "Renommée" }, lignes);
    expect(noms(reecrit)).toEqual(["Données", "Autre", "Revue octobre", "Mémoire"]);
    expect(lireRevue(reecrit)?.titre).toBe("Renommée");
  });

  it("onglet supprimé : seul ce qui manque est recréé", () => {
    const sansParam = avecPartie(ecrit, "xl/workbook.xml", (t) => t.replace(/<sheet name="Revue_Param"[^>]*\/>/, ""));
    const reecrit = ecrireRevue(sansParam, revue, lignes);
    expect(noms(reecrit)).toEqual(["Données", "Autre", "Revue", "Revue_Param"]);
    expect(tableaux(reecrit)).toEqual(tableaux(ecrit));
    expect(lireRevue(reecrit)).toEqual(revue);
    const sansLisible = avecPartie(ecrit, "xl/workbook.xml", (t) => t.replace(/<sheet name="Revue"[^>]*\/>/, ""));
    expect(noms(ecrireRevue(sansLisible, revue, lignes))).toEqual(["Données", "Autre", "Revue_Param", "Revue"]);
  });

  it("onglet « Revue » et tableau « T_Revue » de l'utilisateur : la revue prend « Revue des écarts », « Revue des écarts (2) », « T_Revue_2 »", async () => {
    const wb = new ExcelJS.Workbook();
    wb.addWorksheet("revue").addTable({ name: "T_Revue", ref: "A1", headerRow: true, columns: [{ name: "Code" }], rows: [["A"]] });
    wb.addWorksheet("Revue des écarts").getCell("A1").value = 1;
    const ecritUtilisateur = ecrireRevue(new Uint8Array(await wb.xlsx.writeBuffer()), revue, lignes);
    expect(noms(ecritUtilisateur)).toEqual(["revue", "Revue des écarts", "Revue des écarts (2)", "Revue_Param"]);
    expect(partie(ecritUtilisateur, "xl/tables/table2.xml")).toContain("name=\"T_Revue_2\"");
    expect(partie(ecritUtilisateur, "xl/tables/table1.xml")).toContain("name=\"T_Revue\"");
    expect(noms(ecrireRevue(ecritUtilisateur, revue, lignes))).toEqual(noms(ecritUtilisateur));
  });

  it("structure protégée : ajout refusé ; réécriture d'onglets déjà présents permise", () => {
    const proteger = (o: Uint8Array) => avecPartie(o, "xl/workbook.xml", (t) => t.replace("<sheets>", "<workbookProtection lockStructure=\"1\"/><sheets>"));
    expect(() => ecrireRevue(proteger(origine), revue, lignes)).toThrow("La structure du classeur est protégée : la revue ne peut pas y être ajoutée.");
    expect(lireRevue(ecrireRevue(proteger(ecrit), { ...revue, titre: "Protégée" }, lignes))?.titre).toBe("Protégée");
  });
});

describe("contenus difficiles", async () => {
  const origine = await classeurEssai();

  it("revue de plus de 100 000 caractères, émoji à cheval sur une coupe de tranche", () => {
    const base = revueEssai();
    const repere = "§§";
    const json = versJson({ ...base, titre: repere });
    const titre = "x".repeat(30000 - 1 - json.indexOf(repere)) + "😀 fin";
    const commentaires = Array.from({ length: 300 }, (_, i) => commentaire(`g${i}`, `L${i}`, "CAT", OCTOBRE, SEPTEMBRE, "2026-11-12T10:00:00", "Justification détaillée ".repeat(12)));
    const revue: Revue = { ...base, titre, commentaires: [...base.commentaires, ...commentaires] };
    expect(versJson(revue).length).toBeGreaterThan(100000);
    expect(versJson(revue).slice(29999, 30001)).toBe("😀");
    const ecrit = ecrireRevue(origine, revue, lignesDeRevue(revue, RESULTATS));
    const cellules = [...partie(ecrit, "xl/worksheets/sheet4.xml").matchAll(/<c r="A\d+"[^>]*><is><t xml:space="preserve">([\s\S]*?)<\/t>/g)].map(([, t]) => t);
    expect(cellules.length).toBeGreaterThanOrEqual(5);
    expect(cellules[1].endsWith("x")).toBe(true);
    expect(cellules[2].startsWith("😀")).toBe(true);
    expect(lireRevue(ecrit)).toEqual(revue);
  });

  it("commentaire avec <, &, saut de ligne, émoji, « _x0041_ » et caractère de contrôle", () => {
    const base = revueEssai();
    const texte = "Coût < budget & délai\nrevu 👍 _x0041_ fin\u0001";
    const revue: Revue = { ...base, commentaires: [{ ...base.commentaires[1], texte }] };
    const ecrit = ecrireRevue(origine, revue, lignesDeRevue(revue, RESULTATS));
    expect(lireRevue(ecrit)?.commentaires[0].texte).toBe(texte);
    expect(partie(ecrit, "xl/worksheets/sheet3.xml")).toContain("Coût &lt; budget &amp; délai\nrevu 👍 _x005F_x0041_ fin</t>");
  });

  it("commentaire de 40 000 caractères : coupé à 32 000 dans T_Revue avec la marque de suite, entier dans Revue_Param", () => {
    const base = revueEssai();
    const revue: Revue = { ...base, commentaires: base.commentaires.map((c) => (c.id === "k2" ? { ...c, texte: "a".repeat(39999) + "😀" } : c)) };
    const ecrit = ecrireRevue(origine, revue, lignesDeRevue(revue, RESULTATS));
    expect(partie(ecrit, "xl/worksheets/sheet3.xml")).toContain(`>${"a".repeat(32000)}… (suite dans l'outil)</t>`);
    expect(lireRevue(ecrit)).toEqual(revue);
  });
});

describe("refus", async () => {
  const origine = await classeurEssai();
  const revue = revueEssai();

  it("partie touchée mal formée : erreur, rien n'est rendu", () => {
    const casse = avecPartie(origine, "xl/workbook.xml", (t) => t.replace("<sheets>", "<sheets><x>"));
    expect(() => ecrireRevue(casse, revue, [])).toThrow(/Partie xl\/workbook\.xml mal formée/);
  });

  it("fichier qui n'est pas une archive : erreur en français", () => {
    expect(() => ecrireRevue(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0, 0, 0, 0]), revue, [])).toThrow(/n'est pas un classeur Excel lisible/);
  });

  it("lireRevue : JSON tronqué dans Revue_Param, erreur lisible", () => {
    const ecrit = ecrireRevue(origine, revue, []);
    const tronque = avecPartie(ecrit, "xl/worksheets/sheet4.xml", (t) => t.replace(/(<c r="A2" t="inlineStr"><is><t xml:space="preserve">[\s\S]{200})[\s\S]*?(<\/t>)/, "$1$2"));
    expect(() => lireRevue(tronque)).toThrow(/Onglet Revue_Param du classeur : Revue illisible : JSON tronqué ou invalide/);
  });
});
