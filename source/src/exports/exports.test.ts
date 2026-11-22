// Exports sur une revue montée dans l'essai : compte rendu Markdown, classeur des écarts relu par ExcelJS.
import * as ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { COLONNES_REVUE } from "../revue";

/** Colonnes du classeur des écarts : celles de T_Revue sans la Réf. */
const COLONNES = COLONNES_REVUE.filter((c) => c.champ !== "ref");
import type { LigneRevue, Revue, VersionRef } from "../types";
import { classeurDesEcarts, compteRendu } from "./index";

const version = (id: string, libelle: string): VersionRef => ({ id, classeur: `Suivi ${libelle}.xlsx`, libelle, regle: null });
const REVUE: Revue = { format: 1, titre: "Revue ATLAS d'octobre", auteur: "JB", enregistree: null, principal: version("v10", "Octobre"), versions: [version("v09", "Septembre"), version("v08", "Août")], comparaisons: [], commentaires: [], pages: [] };
const ligne = (partiel: Partial<LigneRevue>): LigneRevue => ({ tableau: "T_Couts", pivot: "L01", colonne: "CAT", principal: "Octobre", version: "Septembre", sorte: "ecart", etat: "aJustifier", nature: "Écart", avant: "100 €", apres: "120 €", ecart: "+20 €", delta: 20, relatif: 0.2, lecture: "Défavorable", significatif: true, cause: "", statut: "À justifier", commentaire: "", auteur: "", suivi: false, date: "", ref: "", ...partiel });
const SANS_VALEUR = { colonne: "", avant: "", apres: "", ecart: "", delta: null, relatif: null, lecture: "" };
const LIGNES = [
  ligne({ etat: "justifie", statut: "Justifié", cause: "Prix", commentaire: "Hausse | matière\nvoir devis", auteur: "JB", date: "2026-11-18T09:30:00Z" }),
  ligne({ pivot: "L02", colonne: "Risque", significatif: false }),
  ligne({ pivot: "L03", sorte: "ajoutee", nature: "Ligne ajoutée", ...SANS_VALEUR, etat: "justifie", statut: "Justifié", commentaire: "Nouveau lot" }),
  ligne({ pivot: "L04", sorte: "supprimee", nature: "Ligne supprimée", ...SANS_VALEUR, suivi: true }),
  ligne({ pivot: "L05", sorte: "commentaire", nature: "Commentaire", etat: "justifie", statut: "Justifié", commentaire: "Sans écart" }),
  ligne({ pivot: "L06", sorte: "anterieur", nature: "Commentaire antérieur", etat: null, statut: "", commentaire: "Septembre" }),
  ligne({ tableau: "T_Risques", pivot: "R01", colonne: "Probabilité", version: "Août", etat: "justifie", statut: "Justifié (accepté)", suivi: true }),
];

describe("compte rendu", () => {
  const texte = compteRendu(REVUE, LIGNES, false);

  it("pose le titre, les versions et la date", () => {
    expect(texte).toMatch(/^# Revue ATLAS d'octobre\n\n- Version principale : Octobre\n- Versions comparées : Septembre, Août\n- Date : \d{2}\/\d{2}\/\d{4}\n/);
  });

  it("dresse un tableau des écarts par tableau et version, barres et sauts de ligne échappés", () => {
    expect(texte).toContain("## T_Couts — Octobre comparée à Septembre\n\n| Pivot | Colonne | Valeur comparée | Valeur principale | Écart | Lecture | Cause | Statut | À suivre | Commentaire | Auteur | Date |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |\n");
    expect(texte).toContain(`| L01 | CAT | 100 € | 120 € | +20 € | Défavorable | Prix | Justifié |  | Hausse \\| matière<br>voir devis | JB | ${new Date("2026-11-18T09:30:00Z").toLocaleDateString("fr-FR")} |\n| L02 | Risque |`);
    expect(texte).toContain("## T_Risques — Octobre comparée à Août\n\n| Pivot");
    expect(texte).toContain("| R01 | Probabilité | 100 € | 120 € | +20 € | Défavorable |  | Justifié (accepté) | Oui |");
  });

  it("liste les lignes ajoutées et supprimées ; écarte les commentaires sans écart", () => {
    expect(texte).toContain("**Lignes ajoutées**\n\n- L03 — Justifié : Nouveau lot\n\n**Lignes supprimées**\n\n- L04 — À justifier, à suivre\n");
    expect(texte).not.toMatch(/L05|L06/);
  });

  it("ne garde que les écarts justifiés sur demande", () => {
    const justifies = compteRendu(REVUE, LIGNES, true);
    expect(justifies).toContain("- Écarts justifiés seulement");
    expect(justifies.match(/^\| (L|R)\d\d /gm)).toEqual(["| L01 ", "| R01 "]);
    expect(justifies).toContain("- L03 — Justifié");
    expect(justifies).not.toMatch(/L02|L04|Lignes supprimées/);
  });

  it("filtre sur les codes, pas sur les libellés", () => {
    const relibelle = LIGNES.map((l) => ({ ...l, statut: l.statut === "Justifié" ? "Validé" : l.statut, nature: "?" }));
    expect(compteRendu(REVUE, relibelle, true).match(/^\| (L|R)\d\d /gm)).toEqual(["| L01 ", "| R01 "]);
  });

  it("échappe barre oblique inverse, retour chariot seul et chevrons", () => {
    const [rangee] = compteRendu(REVUE, [ligne({ commentaire: String.raw`C:\|D` + "\rsuite <ancien lot>" })], false).split("\n").filter((l) => l.startsWith("| L01"));
    expect(rangee).toContain(String.raw`| C:\\\|D<br>suite &lt;ancien lot&gt; |`);
  });

  it("refuse une date de commentaire illisible", () => {
    expect(() => compteRendu(REVUE, [ligne({ date: "hier" })], false)).toThrow("Date de commentaire illisible : « hier »");
  });

  it("dit qu'il n'y a rien", () => {
    expect(compteRendu(REVUE, [], true)).toMatch(/\n\nAucun écart justifié\.\n$/);
  });
});

async function relire(octets: Uint8Array): Promise<ExcelJS.Workbook> {
  const classeur = new ExcelJS.Workbook();
  await classeur.xlsx.load(octets.slice().buffer);
  return classeur;
}

describe("classeur des écarts", () => {
  it("range les lignes dans un tableau structuré aux colonnes de T_Revue, en-tête figé, filtre, largeurs", async () => {
    const classeur = await relire(await classeurDesEcarts(REVUE, LIGNES));
    expect(classeur.worksheets.map((f) => f.name)).toEqual(["Écarts", "Synthèse"]);
    const feuille = classeur.getWorksheet("Écarts");
    if (!feuille) throw new Error("onglet Écarts absent");
    expect(feuille.getRow(1).values).toEqual([undefined, ...COLONNES.map((c) => c.titre)]);
    expect(feuille.rowCount).toBe(LIGNES.length + 1);
    const premiere = feuille.getRow(2);
    expect([premiere.getCell(10).value, premiere.getCell(11).value, premiere.getCell(13).value, premiere.getCell(16).value]).toEqual([20, 0.2, "Oui", "Hausse | matière\nvoir devis"]);
    expect(premiere.getCell(18).value).toMatch(/^2026-11-18 \d{2}:30$/);
    expect([premiere.getCell(19).value, feuille.getRow(5).getCell(19).value]).toEqual([null, "Oui"]);
    expect(feuille.getRow(4).getCell(10).value).toBeNull();
    expect(COLONNES.map((_, i) => feuille.getColumn(i + 1).width)).toEqual(COLONNES.map((c) => c.largeur));
    expect(feuille.views[0]).toMatchObject({ state: "frozen", ySplit: 1 });
    const plage = `A1:S${LIGNES.length + 1}`;
    expect(feuille.getTable("T_Ecarts")).toMatchObject({ model: { tableRef: plage, autoFilterRef: plage, style: { theme: "TableStyleMedium2" }, columns: Array.from({ length: COLONNES.length }, () => ({ filterButton: true })) } });
  });

  it("compte écarts, significatifs, justifiés, à justifier et à suivre par tableau", async () => {
    const classeur = await relire(await classeurDesEcarts(REVUE, LIGNES));
    const feuille = classeur.getWorksheet("Synthèse");
    if (!feuille) throw new Error("onglet Synthèse absent");
    const valeurs = feuille.getSheetValues().filter((r) => Array.isArray(r)).map((r) => r.slice(1));
    expect(valeurs.slice(0, 3)).toEqual([["Revue ATLAS d'octobre"], ["Version principale", "Octobre"], ["Versions comparées", "Septembre, Août"]]);
    expect(valeurs.slice(4)).toEqual([["Tableau", "Écarts", "Significatifs", "Justifiés", "À justifier", "À suivre"], ["T_Couts", 4, 3, 2, 2, 1], ["T_Risques", 1, 1, 1, 0, 1], ["Ensemble", 5, 4, 3, 2, 2]]);
  });

  it("compte sur les codes de statut, pas sur les libellés", async () => {
    const relibelle = LIGNES.map((l) => ({ ...l, statut: "?", nature: "?" }));
    const valeurs = (await relire(await classeurDesEcarts(REVUE, relibelle))).getWorksheet("Synthèse")?.getSheetValues().filter((r) => Array.isArray(r)).map((r) => r.slice(1));
    expect(valeurs?.at(-1)).toEqual(["Ensemble", 5, 4, 3, 2, 2]);
  });

  it("reste un tableau valide sans aucune ligne", async () => {
    const feuille = (await relire(await classeurDesEcarts(REVUE, []))).getWorksheet("Écarts");
    expect(feuille?.getTable("T_Ecarts")).toMatchObject({ model: { tableRef: "A1:S2" } });
  });
});
