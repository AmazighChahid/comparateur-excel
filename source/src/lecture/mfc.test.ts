import type { CellValue } from "exceljs";
import { expect, test } from "vitest";
import { avecDxfs, avecMfc, fondDxf, monter } from "./essais";
import { lireTableau } from "./index";

// Tableau T en A1:C11 ; F1 = 50 hors du tableau ; A15 = 1000 hors du tableau, sous lui.
const VALEURS: CellValue[] = [5, 15, 25, 50, 60, 100, 120, -10, null, 40];
const STATUTS = ["Ouvert", "Clos", "clos", "En cours", "Ouvert", "Abandonné", "Clos", "Ouvert", "En cours", "Suspendu"];
const NOTES: CellValue[] = ["a", null, { error: "#N/A" }, "  ", "b", "c", "d", "e", "f", "g"];
const DXFS = [fondDxf("FF0000"), "<font><b/></font>", fondDxf("00FF00")];

async function lire(regles: string, ext = "", limite?: number) {
  const classeur = await monter((c) => {
    const f = c.addWorksheet("F");
    f.addTable({ name: "T", ref: "A1", columns: [{ name: "Valeur" }, { name: "Statut" }, { name: "Note" }], rows: VALEURS.map((v, i) => [v, STATUTS[i], NOTES[i]]) });
    f.getCell("F1").value = 50;
    f.getCell("A15").value = 1000;
  }, { "xl/worksheets/sheet1.xml": avecMfc(regles, ext), "xl/styles.xml": avecDxfs(DXFS) });
  return lireTableau(classeur, "T", limite);
}

/** Rangs des lignes de données dont la cellule de la colonne porte un effet de MFC. */
const marquees = async (regle: string, colonne = 0) => (await lire(regle)).lignes.flatMap((l, i) => (l.cellules[colonne].mfc ? [i] : []));
const regle = (sqref: string, attributs: string, contenu = "") => `<conditionalFormatting sqref="${sqref}"><cfRule ${attributs}>${contenu}</cfRule></conditionalFormatting>`;

test("valeur de cellule : priorités, stopIfTrue, entre deux bornes, texte sans casse", async () => {
  const t = await lire([
    regle("A2:A11", 'type="cellIs" dxfId="0" priority="1" stopIfTrue="1" operator="greaterThan"', "<formula>50</formula>"),
    regle("A2:A11", 'type="cellIs" dxfId="1" priority="2" operator="greaterThan"', "<formula>0</formula>"),
    regle("A2:A11", 'type="cellIs" dxfId="2" priority="3" operator="between"', "<formula>30</formula><formula>10</formula>"),
    regle("B2:B11", 'type="cellIs" dxfId="2" priority="4" operator="equal"', '<formula>"Clos"</formula>'),
  ].join(""));
  const rouge = { fond: "#FF0000" }, gras = { gras: true }, vert = { fond: "#00FF00" };
  expect(t.lignes.map((l) => l.cellules[0].mfc)).toEqual([gras, { ...gras, ...vert }, { ...gras, ...vert }, gras, rouge, rouge, rouge, null, null, gras]);
  expect(t.lignes.map((l) => l.cellules[1].mfc)).toEqual([null, vert, vert, null, null, null, vert, null, null, null]);
  expect(t.colonnes[0].entete.mfc).toBeNull();
});

test("texte contenu, début, fin, absent ; cellules vides ; erreurs", async () => {
  expect(await marquees(regle("B2:B11", 'type="containsText" dxfId="0" priority="1" operator="containsText" text="COURS"', '<formula>NOT(ISERROR(SEARCH("COURS",B2)))</formula>'), 1)).toEqual([3, 8]);
  expect(await marquees(regle("B2:B11", 'type="beginsWith" dxfId="0" priority="1" operator="beginsWith" text="ou"', '<formula>LEFT(B2,LEN("ou"))="ou"</formula>'), 1)).toEqual([0, 4, 7]);
  expect(await marquees(regle("B2:B11", 'type="endsWith" dxfId="0" priority="1" operator="endsWith" text="os"', '<formula>RIGHT(B2,LEN("os"))="os"</formula>'), 1)).toEqual([1, 2, 6]);
  expect(await marquees(regle("B2:B11", 'type="notContainsText" dxfId="0" priority="1" operator="notContains" text="o"', '<formula>ISERROR(SEARCH("o",B2))</formula>'), 1)).toEqual([9]);
  expect(await marquees(regle("C2:C11", 'type="containsBlanks" dxfId="0" priority="1"', "<formula>LEN(TRIM(C2))=0</formula>"), 2)).toEqual([1, 3]);
  expect(await marquees(regle("C2:C11", 'type="containsErrors" dxfId="0" priority="1"', "<formula>ISERROR(C2)</formula>"), 2)).toEqual([2]);
});

test("premiers et derniers, moyenne et écart type, doublons et valeurs uniques", async () => {
  expect(await marquees(regle("A2:A11", 'type="top10" dxfId="0" priority="1" rank="2"'))).toEqual([5, 6]);
  expect(await marquees(regle("A2:A11", 'type="top10" dxfId="0" priority="1" percent="1" bottom="1" rank="20"'))).toEqual([7]);
  expect(await marquees(regle("A2:A11", 'type="aboveAverage" dxfId="0" priority="1"'))).toEqual([3, 4, 5, 6]);
  expect(await marquees(regle("A2:A11", 'type="aboveAverage" dxfId="0" priority="1" aboveAverage="0" equalAverage="1"'))).toEqual([0, 1, 2, 7, 9]);
  expect(await marquees(regle("A2:A11", 'type="aboveAverage" dxfId="0" priority="1" stdDev="1"'))).toEqual([5, 6]);
  expect(await marquees(regle("B2:B11", 'type="duplicateValues" dxfId="0" priority="1"'), 1)).toEqual([0, 1, 2, 3, 4, 6, 7, 8]);
  expect(await marquees(regle("B2:B11", 'type="uniqueValues" dxfId="0" priority="1"'), 1)).toEqual([5, 9]);
});

test("échelles de couleurs à deux et trois couleurs", async () => {
  const deux = await lire(regle("A2:A11", 'type="colorScale" priority="1"', '<colorScale><cfvo type="min"/><cfvo type="max"/><color rgb="FFF8696B"/><color rgb="FF63BE7B"/></colorScale>'));
  expect([7, 6, 2, 8].map((i) => deux.lignes[i].cellules[0].mfc)).toEqual([{ fond: "#F8696B" }, { fond: "#63BE7B" }, { fond: "#D0806F" }, null]);
  const trois = await lire(regle("A2:A11", 'type="colorScale" priority="1"', '<colorScale><cfvo type="min"/><cfvo type="percentile" val="50"/><cfvo type="max"/><color rgb="FFF8696B"/><color rgb="FFFFEB84"/><color rgb="FF63BE7B"/></colorScale>'));
  expect(trois.lignes[9].cellules[0].mfc).toEqual({ fond: "#FFEB84" });
});

test("barre de données : part, négatifs et dégradé du complément x14, seuil calculé par une référence", async () => {
  const id = "{00000000-0000-0000-0000-000000000001}";
  const t = await lire(regle("A2:A11", 'type="dataBar" priority="1"', `<dataBar><cfvo type="min"/><cfvo type="max"/><color rgb="FF638EC6"/></dataBar><extLst><ext uri="{B025F937-C7B1-47D3-B67F-A62EFF666E3E}" xmlns:x14="http://schemas.microsoft.com/office/spreadsheetml/2009/9/main"><x14:id>${id}</x14:id></ext></extLst>`), `<x14:conditionalFormatting xmlns:xm="http://schemas.microsoft.com/office/excel/2006/main"><x14:cfRule type="dataBar" id="${id}"><x14:dataBar minLength="0" maxLength="100" gradient="0" negativeBarColorSameAsPositive="0"><x14:cfvo type="min"/><x14:cfvo type="max"/><x14:negativeFillColor rgb="FFC00000"/><x14:axisColor rgb="FF000000"/></x14:dataBar></x14:cfRule><xm:sqref>A2:A11</xm:sqref></x14:conditionalFormatting>`);
  expect([4, 6, 7].map((i) => t.lignes[i].cellules[0].mfc)).toEqual([
    { barreDonnees: { part: 0.5, couleur: "#638EC6", negatif: false, degrade: false } },
    { barreDonnees: { part: 1, couleur: "#638EC6", negatif: false, degrade: false } },
    { barreDonnees: { part: 1, couleur: "#C00000", negatif: true, degrade: false } },
  ]);
  const reference = await lire(regle("A2:A11", 'type="dataBar" priority="1"', '<dataBar><cfvo type="num" val="0"/><cfvo type="formula" val="$F$1"/><color rgb="FF638EC6"/></dataBar>'));
  expect([2, 4].map((i) => reference.lignes[i].cellules[0].mfc?.barreDonnees?.part)).toEqual([0.5, 1]);
});

test("jeux d'icônes : seuils en %, ordre inversé, seuil strict (gte=0)", async () => {
  const icones = (inverse: string) => lire(regle("A2:A11", 'type="iconSet" priority="1"', `<iconSet iconSet="3Arrows"${inverse}><cfvo type="percent" val="0"/><cfvo type="percent" val="33"/><cfvo type="percent" val="67"/></iconSet>`));
  const t = await icones("");
  expect([2, 3, 5].map((i) => t.lignes[i].cellules[0].mfc?.icone)).toEqual([{ jeu: "3Arrows", rang: 0, sur: 3 }, { jeu: "3Arrows", rang: 1, sur: 3 }, { jeu: "3Arrows", rang: 2, sur: 3 }]);
  expect((await icones(' reverse="1"')).lignes[2].cellules[0].mfc?.icone?.rang).toBe(2);
  const strict = await lire(regle("A2:A11", 'type="iconSet" priority="1"', '<iconSet><cfvo type="percent" val="0"/><cfvo type="num" val="50" gte="0"/><cfvo type="num" val="100"/></iconSet>'));
  expect([3, 4, 5].map((i) => strict.lignes[i].cellules[0].mfc?.icone)).toEqual([0, 1, 2].map((rang) => ({ jeu: "3TrafficLights1", rang, sur: 3 })));
});

test("icône seule et barre seule : valeur masquée", async () => {
  const icones = await lire(regle("A2:A11", 'type="iconSet" priority="1"', '<iconSet iconSet="3Arrows" showValue="0"><cfvo type="percent" val="0"/><cfvo type="percent" val="33"/><cfvo type="percent" val="67"/></iconSet>'));
  expect(icones.lignes[5].cellules[0].mfc).toEqual({ icone: { jeu: "3Arrows", rang: 2, sur: 3 }, valeurMasquee: true });
  const barres = await lire(regle("A2:A11", 'type="dataBar" priority="1"', '<dataBar showValue="0"><cfvo type="min"/><cfvo type="max"/><color rgb="FF638EC6"/></dataBar>'));
  expect(barres.lignes[6].cellules[0].mfc?.valeurMasquee).toBe(true);
  expect((await lire(regle("A2:A11", 'type="iconSet" priority="1"', '<iconSet><cfvo type="percent" val="0"/><cfvo type="percent" val="33"/><cfvo type="percent" val="67"/></iconSet>'))).lignes[5].cellules[0].mfc?.valeurMasquee).toBeUndefined();
});

test("règle x14 à format en ligne vers une autre feuille évaluée ; règle sans format lisible signalée", async () => {
  const ext = (format: string) => `<x14:conditionalFormatting xmlns:xm="http://schemas.microsoft.com/office/excel/2006/main"><x14:cfRule type="expression" priority="1" id="{A8686F7F-6FE7-4E41-BD40-DE0E89FD9D33}"><xm:f>A2&gt;'F'!$F$1</xm:f>${format}</x14:cfRule><xm:sqref>A2:A11</xm:sqref></x14:conditionalFormatting>`;
  const t = await lire("", ext(`<x14:dxf>${fondDxf("00FF00")}</x14:dxf>`));
  expect(t.lignes.flatMap((l, i) => (l.cellules[0].mfc?.fond === "#00FF00" ? [i] : []))).toEqual([4, 5, 6]);
  expect((await lire("", ext('<x14:dxf><border><left style="thin"/></border></x14:dxf>'))).avertissements).toEqual(["Mise en forme conditionnelle non évaluée : règle « expression » sur A2:A11 (A2>'F'!$F$1)."]);
});

test("formule réduite à des références et des constantes ; règle non évaluée signalée", async () => {
  expect(await marquees(regle("A2:C11", 'type="expression" dxfId="0" priority="1"', '<formula>$B2="Clos"</formula>'))).toEqual([1, 2, 6]);
  expect(await marquees(regle("A2:A11", 'type="expression" dxfId="0" priority="1"', "<formula>$A2&gt;$F$1</formula>"))).toEqual([4, 5, 6]);
  const t = await lire(regle("A2:A11", 'type="expression" dxfId="0" priority="1"', '<formula>AND($A2&gt;0,$B2="Clos")</formula>') + regle("A2:A11", 'type="timePeriod" dxfId="0" priority="2" timePeriod="today"', "<formula>FLOOR(A2,1)=TODAY()</formula>"));
  expect(t.avertissements).toEqual(['Mise en forme conditionnelle non évaluée : règle « expression » sur A2:A11 (AND($A2>0,$B2="Clos")).', "Mise en forme conditionnelle non évaluée : règle « timePeriod » sur A2:A11 (FLOOR(A2,1)=TODAY())."]);
  expect(t.lignes.every((l) => l.cellules[0].mfc === null)).toBe(true);
});

test("seuils calculés sur toute la plage de la règle, au-delà du tableau et des lignes lues", async () => {
  const echelle = regle("A2:A20", 'type="colorScale" priority="1"', '<colorScale><cfvo type="min"/><cfvo type="max"/><color rgb="FFF8696B"/><color rgb="FF63BE7B"/></colorScale>');
  const complet = await lire(echelle), apercu = await lire(echelle, "", 2);
  // A15 = 1000 est le maximum : 120 n'a pas la couleur du maximum.
  expect(complet.lignes[6].cellules[0].mfc?.fond).not.toBe("#63BE7B");
  expect(apercu.lignes).toHaveLength(2);
  expect(apercu.lignes[0].cellules[0].mfc).toEqual(complet.lignes[0].cellules[0].mfc);
});
