import type { BorderStyle, CellValue } from "exceljs";
import { strToU8 } from "fflate";
import { expect, test } from "vitest";
import { teinter, type CouleurXl } from "./couleurs";
import { avecDxfs, monter } from "./essais";
import { lireTableau, ouvrirClasseur } from "./index";

const NBSP = " ";

/** Tableau rendu sans style de tableau : ExcelJS en pose toujours un. */
const sansStyle = { "xl/tables/table1.xml": (xml: string) => xml.replace(/ name="TableStyle\w+"/, "") };

test("la teinte d'une couleur du thème suit les nuanciers d'Excel", () => {
  expect(teinter("#FFFFFF", -0.149998474074526)).toBe("#D9D9D9");
  expect(teinter("#FFFFFF", -0.499984740745262)).toBe("#808080");
  expect(teinter("#000000", 0.349986266670736)).toBe("#595959");
  expect(teinter("#4472C4", 0.3999755851924192)).toBe("#8EA9DB");
  expect(teinter("#4472C4", -0.249977111117893)).toBe("#305496");
  expect(teinter("#ED7D31", -0.249977111117893)).toBe("#C65911");
  expect(teinter("#4F81BD", 0.7999816888943144)).toBe("#DCE6F1");
  expect(teinter("#C0504D", -0.499984740745262)).toBe("#632523");
});

test("valeurs typées, texte affiché, nature, formule, lien et note", async () => {
  const classeur = await monter((c) => {
    const f = c.addWorksheet("Feuille");
    const valeurs: CellValue[] = [1234.5, "texte", true, { error: "#DIV/0!" }, new Date(Date.UTC(2026, 9, 15)), 0.125, 1.5, { formula: "A2*2", result: 2469 }, { formula: "A2-A2", result: 0 }, { formula: "A2<0", result: false }, { richText: [{ text: "en " }, { text: "gras", font: { bold: true } }] }, { text: "site", hyperlink: "https://exemple.fr" }, null, 45945];
    f.addTable({ name: "T", ref: "A1", columns: [{ name: "Valeur" }], rows: valeurs.map((v) => [v]) });
    f.getCell("A2").numFmt = '#,##0.0 "k€"';
    f.getCell("A6").numFmt = "dd/mm/yyyy";
    f.getCell("A7").numFmt = "0.0%";
    f.getCell("A8").numFmt = "[h]:mm";
    f.getCell("A15").numFmt = "mm-dd-yy";
    f.getCell("A3").note = "Une note";
  });
  const [nombre, texte, bool, erreur, date, taux, duree, formule, zero, faux, enrichi, lien, vide, dateCourte] = lireTableau(classeur, "T").lignes.map((l) => l.cellules[0]);
  expect(nombre).toMatchObject({ valeur: { t: "nombre", v: 1234.5 }, nature: "nombre", texte: `1${NBSP}234,5${NBSP}k€`, format: '#,##0.0 "k€"', formule: null });
  expect(texte).toMatchObject({ valeur: { t: "texte", v: "texte" }, nature: "texte", texte: "texte", note: "Une note" });
  expect(bool).toMatchObject({ valeur: { t: "bool", v: true }, nature: "bool", texte: "VRAI" });
  expect(erreur).toMatchObject({ valeur: { t: "erreur", v: "#DIV/0!" }, nature: "erreur", texte: "#DIV/0!" });
  expect(date).toMatchObject({ valeur: { t: "nombre", v: 46310 }, nature: "date", texte: "15/10/2026" });
  expect(taux.nature).toBe("taux");
  expect(taux.texte).toMatch(/^12,5\s?%$/);
  expect(duree).toMatchObject({ valeur: { t: "nombre", v: 1.5 }, nature: "duree", texte: "36:00" });
  expect(formule).toMatchObject({ valeur: { t: "nombre", v: 2469 }, formule: "=A2*2" });
  // ExcelJS perd dans `value` un résultat de formule qui vaut 0 ou FAUX.
  expect(zero).toMatchObject({ valeur: { t: "nombre", v: 0 }, texte: "0", formule: "=A2-A2" });
  expect(faux).toMatchObject({ valeur: { t: "bool", v: false }, texte: "FAUX" });
  expect(enrichi).toMatchObject({ valeur: { t: "texte", v: "en gras" } });
  expect(lien).toMatchObject({ valeur: { t: "texte", v: "site" }, lien: "https://exemple.fr" });
  expect(vide).toMatchObject({ valeur: { t: "vide" }, nature: "vide", texte: "" });
  expect(dateCourte).toMatchObject({ format: "dd/mm/yyyy", texte: "15/10/2025", nature: "date" });
});

test("calendrier 1904 : une date rend le numéro de série du calendrier 1900, une heure et une durée gardent leur valeur", async () => {
  const classeur = await monter((c) => {
    c.properties.date1904 = true;
    const f = c.addWorksheet("Feuille");
    f.addTable({ name: "T", ref: "A1", columns: [{ name: "Date" }, { name: "Heure" }, { name: "Durée" }, { name: "Date et heure" }], rows: [[0, 0.5, 1.5, 0.75]] });
    f.getCell("A2").numFmt = "dd/mm/yyyy";
    f.getCell("B2").numFmt = "hh:mm";
    f.getCell("C2").numFmt = "[h]:mm";
    f.getCell("D2").numFmt = "dd/mm/yyyy hh:mm";
  });
  const [date, heure, duree, dateHeure] = lireTableau(classeur, "T").lignes[0].cellules;
  expect(date).toMatchObject({ valeur: { t: "nombre", v: 1462 }, texte: "01/01/1904" });
  expect(heure).toMatchObject({ valeur: { t: "nombre", v: 0.5 }, nature: "heure", texte: "12:00" });
  expect(duree).toMatchObject({ valeur: { t: "nombre", v: 1.5 }, nature: "duree", texte: "36:00" });
  expect(dateHeure).toMatchObject({ valeur: { t: "nombre", v: 1462.75 }, texte: `01/01/1904${NBSP}18:00` });
});

test("une durée garde la valeur exacte d'Excel, sans l'arrondi d'une date d'ExcelJS", async () => {
  const classeur = await monter((c) => {
    const f = c.addWorksheet("Feuille");
    f.addTable({ name: "T", ref: "A1", columns: [{ name: "Délai" }], rows: [[70.75 / 24]] });
    f.getCell("A2").numFmt = "[h]:mm";
  });
  expect(lireTableau(classeur, "T").lignes[0].cellules[0]).toMatchObject({ valeur: { t: "nombre", v: 70.75 / 24 }, texte: "70:45" });
});

test("couleurs : automatique, directe, thème teinté, palette indexée, motif mélangé avec avertissement", async () => {
  // La déclaration d'ExcelJS ignore tint et indexed, que son écriture porte.
  const blancTeinte: CouleurXl = { theme: 0, tint: -0.149998474074526 }, accentTeinte: CouleurXl = { theme: 4, tint: 0.3999755851924192 }, palette: CouleurXl = { indexed: 10 };
  const classeur = await monter((c) => {
    const f = c.addWorksheet("Feuille");
    f.addTable({ name: "T", ref: "A1", columns: [{ name: "C" }], rows: [[1], [2], [3], [4], [5]] });
    f.getCell("A3").font = { color: { argb: "FF000000" } };
    f.getCell("A4").fill = { type: "pattern", pattern: "solid", fgColor: blancTeinte };
    f.getCell("A4").font = { color: accentTeinte };
    f.getCell("A5").font = { color: palette };
    f.getCell("A6").fill = { type: "pattern", pattern: "darkGray", fgColor: { argb: "FFFF0000" }, bgColor: { argb: "FFFFFFFF" } };
  }, sansStyle);
  const tableau = lireTableau(classeur, "T");
  const [auto, noir, teinte, indexee, motif] = tableau.lignes.map((l) => l.cellules[0].style);
  expect(auto.couleur).toBeNull();
  expect(auto.fond).toBeNull();
  expect(noir.couleur).toBe("#000000");
  expect(teinte.fond).toBe("#D9D9D9");
  expect(teinte.couleur).toBe("#95B3D7");
  expect(indexee.couleur).toBe("#FF0000");
  expect(motif.fond).toBe("#FF4040");
  expect(tableau.avertissements).toEqual(["Fond à motif rendu par un mélange approché de ses deux couleurs."]);
});

test("bordures : fin, moyen, épais, pointillé, tirets, double ; couleur automatique noire", async () => {
  const traits: BorderStyle[] = ["thin", "medium", "thick", "dotted", "hair", "dashed", "mediumDashDot", "double"];
  const classeur = await monter((c) => {
    const f = c.addWorksheet("Feuille");
    f.addTable({ name: "T", ref: "A1", columns: [{ name: "C" }], rows: traits.map(() => [1]) });
    traits.forEach((style, i) => (f.getCell(`A${i + 2}`).border = { bottom: { style, color: { argb: "FF00B050" } }, left: { style: "thin" } }));
  }, sansStyle);
  const bordures = lireTableau(classeur, "T").lignes.map((l) => l.cellules[0].style.bordures);
  expect(bordures.map((b) => b.bas?.trait)).toEqual(["fin", "moyen", "epais", "pointille", "pointille", "tirets", "tirets", "double"]);
  expect(bordures[0].bas?.couleur).toBe("#00B050");
  expect(bordures[0].gauche).toEqual({ trait: "fin", couleur: "#000000" });
  expect(bordures[0].haut).toBeNull();
});

/** Tableau de suivi : bandeau fusionné plus large que le tableau, groupes, volets, total, style intégré. */
const suivi = () => monter((c) => {
  const f = c.addWorksheet("CAT");
  f.getCell("A1").value = "Suivi ATLAS";
  f.mergeCells("A1:H2");
  f.getCell("B3").value = "Période : octobre 2026";
  f.getCell("C4").value = "Budget";
  f.mergeCells("C4:D4");
  f.getCell("E4").value = "Réalisé";
  f.mergeCells("E4:F4");
  f.addTable({ name: "T_CAT", ref: "B5", totalsRow: true, style: { theme: "TableStyleMedium2", showRowStripes: true }, columns: [{ name: "Code", totalsRowLabel: "Total" }, { name: "Lot" }, { name: "Budget", totalsRowFunction: "sum" }, { name: "Engagé" }, { name: "Dépensé" }], rows: [["A", "Études", 10, 4, 2], ["A.1", "Plans", 6, 3, 1], ["A.2", "Calculs", 4, 1, 1], ["B", "Travaux", 20, 8, 5]] });
  f.getCell("C7").fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFFF00" } };
  f.getRow(7).outlineLevel = 1;
  f.getRow(8).outlineLevel = 1;
  f.getRow(8).hidden = true;
  f.getRow(6).height = 30;
  f.getColumn("B").width = 12;
  f.getColumn("E").outlineLevel = 1;
  f.getColumn("F").outlineLevel = 1;
  f.getColumn("F").hidden = true;
  f.views = [{ state: "frozen", xSplit: 3, ySplit: 5 }];
  f.properties.outlineProperties = { summaryBelow: false, summaryRight: true };
  f.properties.defaultRowHeight = 14.4;
});

test("structure : colonnes, largeurs (règle d'Excel), hauteurs (défaut de la feuille), groupes, volets, ligne de total", async () => {
  const classeur = await suivi();
  expect(classeur.tableaux).toEqual([{ nom: "T_CAT", feuille: "CAT", plage: "B5:F10", lignes: 4, colonnes: ["Code", "Lot", "Budget", "Engagé", "Dépensé"] }]);
  const t = lireTableau(classeur, "T_CAT");
  expect(t.colonnes.map((c) => [c.lettre, c.largeur, c.niveau, c.masquee])).toEqual([["B", 86.4, 0, false], ["C", 64, 0, false], ["D", 64, 0, false], ["E", 64.8, 1, false], ["F", 64.8, 1, true]]);
  expect(t.lignes.map((l) => [l.numero, l.hauteur, l.niveau, l.masquee])).toEqual([[6, 40, 0, false], [7, 19, 1, false], [8, 19, 1, true], [9, 19, 0, false]]);
  expect(t.colonnesFigees).toBe(2);
  expect([t.syntheseDessous, t.syntheseDroite]).toEqual([false, true]);
  expect(t.colonnes[0].total?.texte).toBe("Total");
  expect(t.colonnes[2].total?.formule).toBe("=SUBTOTAL(109,T_CAT[Budget])");
  expect(t.hauteurTotal).toBe(19);
  expect(lireTableau(classeur, "T_CAT", 2).lignes).toHaveLength(2);
});

test("bandeau : lignes de titres au-dessus de l'en-tête, fusions coupées aux colonnes du tableau", async () => {
  const t = lireTableau(await suivi(), "T_CAT");
  const resume = t.bandeau.map((l) => l.cellules.map((c) => (c ? `${c.texte}|${c.etendue}x${c.lignes}` : null)));
  expect(resume).toEqual([
    ["Suivi ATLAS|5x2", null, null, null, null],
    [null, null, null, null, null],
    ["Période : octobre 2026|1x1", "|1x1", "|1x1", "|1x1", "|1x1"],
    ["|1x1", "Budget|2x1", null, "Réalisé|2x1", null],
  ]);
});

test("style de tableau intégré approché avec les couleurs du thème, mise en forme directe par-dessus, bandes à part", async () => {
  const t = lireTableau(await suivi(), "T_CAT");
  // Thème Office 2007 écrit par ExcelJS : accentuation 1 = 4F81BD.
  expect(t.colonnes[0].entete.style).toMatchObject({ fond: "#4F81BD", couleur: "#FFFFFF", gras: true });
  // Les bandes ne sont pas dans le style des cellules : la grille les pose sur les lignes visibles.
  expect(t.bandes).toEqual({ impaire: "#DCE6F1", paire: null });
  expect(t.lignes.map((l) => l.cellules[0].style.fond)).toEqual([null, null, null, null]);
  expect(t.lignes[1].cellules[1].style.fond).toBe("#FFFF00");
  expect(t.colonnes[2].total?.style).toMatchObject({ gras: true, bordures: { haut: { trait: "double", couleur: "#4F81BD" } } });
});

test("bandes de colonnes : dans le style sans bandes de lignes, abandonnées et signalées avec ; traits des bandes de lignes rendus en haut et en bas de chaque ligne", async () => {
  const lire = (style: string, lignes: boolean) => monter((c) => c.addWorksheet("F").addTable({ name: "T", ref: "A1", columns: [{ name: "A" }, { name: "B" }, { name: "C" }], rows: [[1, 2, 3], [4, 5, 6]] }), { "xl/tables/table1.xml": (xml) => xml.replace(/<tableStyleInfo[^>]*\/>/, `<tableStyleInfo name="${style}" showFirstColumn="0" showLastColumn="0" showRowStripes="${Number(lignes)}" showColumnStripes="1"/>`) }).then((c) => lireTableau(c, "T"));
  const colonnes = await lire("TableStyleMedium2", false);
  expect(colonnes.lignes[0].cellules.map((x) => x.style.fond)).toEqual(["#DCE6F1", null, "#DCE6F1"]);
  expect([colonnes.bandes, colonnes.avertissements]).toEqual([null, []]);
  const deux = await lire("TableStyleMedium2", true);
  expect(deux.lignes[0].cellules.map((x) => x.style.fond)).toEqual([null, null, null]);
  expect(deux.bandes).toEqual({ impaire: "#DCE6F1", paire: null });
  expect(deux.avertissements).toEqual(["Bandes de colonnes non reprises : le tableau a aussi des bandes de lignes, qui l'emportent comme dans Excel."]);
  const clair = await lire("TableStyleLight9", true);
  expect(clair.avertissements.some((a) => a.includes("traits"))).toBe(false);
  expect(clair.lignes.map((l) => [l.cellules[1].style.bordures?.haut?.trait ?? null, l.cellules[1].style.bordures?.bas?.trait ?? null].every((t) => t !== null))).toEqual([true, true]);
});

test("style de tableau du classeur lu dans ses dxfs ; style inconnu signalé", async () => {
  const perso = '<tableStyles count="1"><tableStyle name="Perso" pivot="0" count="2"><tableStyleElement type="wholeTable" dxfId="1"/><tableStyleElement type="headerRow" dxfId="0"/></tableStyle></tableStyles>';
  const construire = (style: string) => monter((c) => c.addWorksheet("F").addTable({ name: "T", ref: "A1", columns: [{ name: "A" }, { name: "B" }], rows: [[1, 2]] }), { "xl/tables/table1.xml": (xml) => xml.replace(/name="TableStyle\w+"/, `name="${style}"`), "xl/styles.xml": avecDxfs(['<font><b/><color rgb="FFFFFFFF"/></font><fill><patternFill><bgColor rgb="FFC00000"/></patternFill></fill>', '<border><left style="thin"><color rgb="FF0000FF"/></left><vertical style="dotted"/></border>'], perso) });
  const t = lireTableau(await construire("Perso"), "T");
  expect(t.colonnes[0].entete.style).toMatchObject({ fond: "#C00000", couleur: "#FFFFFF", gras: true });
  expect(t.lignes[0].cellules[0].style.bordures).toMatchObject({ gauche: { trait: "fin", couleur: "#0000FF" }, droite: { trait: "pointille" } });
  expect(t.lignes[0].cellules[1].style.bordures.gauche?.trait).toBe("pointille");
  expect(lireTableau(await construire("Inconnu"), "T").avertissements).toEqual(["Style de tableau « Inconnu » introuvable : le tableau est rendu sans son style."]);
});

test("bandeau : une ligne vide entre les titres et l'en-tête est franchie et gardée ; deux l'arrêtent", async () => {
  const bandeau = async (vides: number) => {
    const classeur = await monter((c) => {
      const f = c.addWorksheet("F");
      f.getCell("A1").value = "Titre";
      f.getCell("A2").value = "Période";
      f.getRow(3).height = 6;
      f.addTable({ name: "T", ref: `A${3 + vides}`, columns: [{ name: "C" }], rows: [[1]] });
    });
    return lireTableau(classeur, "T").bandeau.map((l) => `${l.cellules[0]?.texte}|${l.hauteur}`);
  };
  expect(await bandeau(1)).toEqual(["Titre|20", "Période|20", "|8"]);
  expect(await bandeau(2)).toEqual([]);
});

test("filtre actif, même de dates groupées par mois (inconnu d'ExcelJS) : lignes filtrées affichées et signalées ; ligne d'un groupe replié masquée", async () => {
  const classeur = await monter((c) => {
    const f = c.addWorksheet("F");
    f.addTable({ name: "T", ref: "A1", columns: [{ name: "C" }], rows: [[1], [2], [3]] });
    f.getRow(2).hidden = true;
    f.getRow(4).outlineLevel = 1;
    f.getRow(4).hidden = true;
  }, { "xl/tables/table1.xml": (xml) => xml.replace('<filterColumn colId="0" hiddenButton="1"/>', '<filterColumn colId="0"><filters><filter val="2"/><dateGroupItem year="2026" month="10" dateTimeGrouping="month"/><dateGroupItem year="2026" month="11" dateTimeGrouping="month"/></filters></filterColumn>') });
  const t = lireTableau(classeur, "T");
  expect(t.lignes.map((l) => l.masquee)).toEqual([false, false, true]);
  expect(t.avertissements).toEqual(["Le filtre posé dans Excel n'est pas repris : toutes les lignes sont affichées."]);
});

test("formule d'une cellule à lien gardée", async () => {
  const classeur = await monter((c) => c.addWorksheet("F").addTable({ name: "T", ref: "A1", columns: [{ name: "Lien" }], rows: [[{ text: "site", hyperlink: "https://exemple.fr" }]] }), { "xl/worksheets/sheet1.xml": (xml) => xml.replace(/<c r="A2"[^>]*>.*?<\/c>/, '<c r="A2" t="str"><f>"si"&amp;"te"</f><v>site</v></c>') });
  expect(lireTableau(classeur, "T").lignes[0].cellules[0]).toMatchObject({ valeur: { t: "texte", v: "site" }, lien: "https://exemple.fr", formule: '="si"&"te"' });
});

test("classeur protégé par un mot de passe signalé comme tel", async () => {
  await expect(ouvrirClasseur("protege.xlsx", new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]))).rejects.toThrow("Classeur illisible : protege.xlsx — il est protégé par un mot de passe");
});

test("tableaux listés dans l'ordre des feuilles ; tableau absent et classeur illisible signalés", async () => {
  const classeur = await monter((c) => {
    c.addWorksheet("Premiere").addTable({ name: "T2", ref: "C3", columns: [{ name: "X" }], rows: [[1], [2]] });
    c.addWorksheet("Seconde").addTable({ name: "T1", ref: "A1", columns: [{ name: "Y" }], rows: [[1]] });
  });
  expect(classeur.tableaux.map((t) => `${t.nom}@${t.feuille}:${t.plage}:${t.lignes}`)).toEqual(["T2@Premiere:C3:C5:2", "T1@Seconde:A1:A2:1"]);
  expect(() => lireTableau(classeur, "T3")).toThrow("Tableau « T3 » absent du classeur essai.xlsx ; tableaux présents : T2, T1.");
  await expect(ouvrirClasseur("faux.xlsx", strToU8("pas un classeur"))).rejects.toThrow(/^Classeur illisible : faux\.xlsx — ./);
});
