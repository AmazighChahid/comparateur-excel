// Relecture : cas qui mettent un défaut en évidence, chacun confronté à ce qu'Excel affiche (relevé par COM).
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { avecMfc, monter } from "./essais";
import { lireTableau, ouvrirClasseur } from "./index";

test("calendrier 1904 : une heure et une durée gardent leur valeur (Excel : 0,5 « 12:00 » et 1,5 « 36:00 »)", async () => {
  const classeur = await monter((c) => {
    c.properties.date1904 = true;
    const f = c.addWorksheet("F");
    f.addTable({ name: "T", ref: "A1", columns: [{ name: "Heure" }, { name: "Durée" }], rows: [[0.5, 1.5]] });
    f.getCell("A2").numFmt = "hh:mm";
    f.getCell("B2").numFmt = "[h]:mm";
  });
  const [heure, duree] = lireTableau(classeur, "T").lignes[0].cellules;
  expect(heure).toMatchObject({ valeur: { t: "nombre", v: 0.5 }, texte: "12:00" });
  expect(duree).toMatchObject({ valeur: { t: "nombre", v: 1.5 }, texte: "36:00" });
});

test("bandes de lignes comptées sur les lignes visibles, comme Excel (filtre ou ligne masquée)", async () => {
  const classeur = await monter((c) => {
    const f = c.addWorksheet("F");
    f.addTable({ name: "T", ref: "A1", style: { theme: "TableStyleMedium2", showRowStripes: true }, columns: [{ name: "C" }], rows: [[1], [2], [3], [4], [5]] });
    f.getRow(2).hidden = true;
  });
  // Excel : la première ligne visible porte la première bande. Contrat révisé (I1) : les bandes sortent du style des cellules et la grille les pose sur les lignes visibles.
  const t = lireTableau(classeur, "T");
  expect(t.bandes).toEqual({ impaire: "#DCE6F1", paire: null });
  expect(t.lignes.map((l) => l.cellules[0].style.fond)).toEqual([null, null, null, null, null]);
  expect(t.lignes.map((l) => l.masquee)).toEqual([true, false, false, false, false]);
});

test("tableau sans ligne de données (insertRow, ListRows.Count = 0 dans Excel) : aucune ligne", async () => {
  const classeur = await monter((c) => c.addWorksheet("F").addTable({ name: "T", ref: "A1", columns: [{ name: "Clé" }, { name: "Montant" }], rows: [[null, null]] }), { "xl/tables/table1.xml": (xml) => xml.replace(/ ref="A1:B2"/, ' ref="A1:B2" insertRow="1"') });
  expect(classeur.tableaux[0].lignes).toBe(0);
  expect(lireTableau(classeur, "T").lignes).toEqual([]);
});

test("MFC du complément x14 (formule vers une autre feuille, dxf en ligne) : évaluée ou signalée, jamais perdue en silence", async () => {
  const ext = '<x14:conditionalFormatting xmlns:xm="http://schemas.microsoft.com/office/excel/2006/main"><x14:cfRule type="expression" priority="1" stopIfTrue="1" id="{A8686F7F-6FE7-4E41-BD40-DE0E89FD9D33}"><xm:f>B2&gt;Seuils!$A$1</xm:f><x14:dxf><fill><patternFill><bgColor rgb="FF00FF00"/></patternFill></fill></x14:dxf></x14:cfRule><xm:sqref>B2:B9</xm:sqref></x14:conditionalFormatting>';
  const classeur = await monter((c) => {
    c.addWorksheet("F").addTable({ name: "T", ref: "A1", columns: [{ name: "Clé" }, { name: "Montant" }], rows: [2, 3, 4, 5, 6, 7, 8, 9].map((i) => [`k${i}`, i]) });
    c.addWorksheet("Seuils").getCell("A1").value = 4;
  }, { "xl/worksheets/sheet1.xml": avecMfc("", ext) });
  const t = lireTableau(classeur, "T");
  // Excel affiche B5 à B9 (5 à 9 > 4) en vert.
  expect(t.lignes[3].cellules[1].mfc?.fond === "#00FF00" || t.avertissements.length > 0).toBe(true);
});

test("bandeau de T_Provisions : titres des lignes 1 et 2 repris malgré la ligne vide qui les sépare du tableau (LISEZ-MOI du jeu d'essai)", async () => {
  const nom = "Suivi coûts projet ATLAS - 2026-10.xlsx";
  const classeur = await ouvrirClasseur(nom, new Uint8Array(readFileSync(`${process.env.COMPARATEUR_PROJET}\\essais\\jeu-essai\\${nom}`)));
  const textes = lireTableau(classeur, "T_Provisions").bandeau.flatMap((l) => l.cellules.map((c) => c?.texte ?? ""));
  expect(textes).toContain("Provisions calendaires — Projet ATLAS");
});
