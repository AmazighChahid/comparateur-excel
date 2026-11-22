// Classeur des écarts, créé de zéro pour un destinataire qui n'a pas le classeur principal : onglet Écarts (tableau structuré) et onglet Synthèse.
import * as ExcelJS from "exceljs";
import type { LigneRevue, Revue } from "../types";
import { COLONNES_EXPORT, estEcart, titre, valeurDe } from "./colonnes";

const ENTETES_SYNTHESE = [titre("tableau"), "Écarts", "Significatifs", "Justifiés", "À justifier", titre("suivi")];
const rang = (champ: keyof LigneRevue) => COLONNES_EXPORT.findIndex((c) => c.champ === champ) + 1;

function compter(lignes: LigneRevue[]): number[] {
  const ecarts = lignes.filter(estEcart);
  return [ecarts.length, ecarts.filter((l) => l.significatif).length, ecarts.filter((l) => l.etat === "justifie").length, ecarts.filter((l) => l.etat === "aJustifier").length, ecarts.filter((l) => l.suivi).length];
}

function feuilleEcarts(classeur: ExcelJS.Workbook, lignes: LigneRevue[]): void {
  const feuille = classeur.addWorksheet("Écarts", { views: [{ state: "frozen", ySplit: 1 }] });
  COLONNES_EXPORT.forEach((c, i) => { feuille.getColumn(i + 1).width = c.largeur; });
  // Un tableau structuré sans ligne de données n'est pas valide : une ligne vide le garde ouvrable.
  const rows = lignes.length ? lignes.map((l) => COLONNES_EXPORT.map((c) => valeurDe(l, c.champ))) : [COLONNES_EXPORT.map(() => null)];
  feuille.addTable({ name: "T_Ecarts", ref: "A1", style: { theme: "TableStyleMedium2", showRowStripes: true }, columns: COLONNES_EXPORT.map((c) => ({ name: c.titre, filterButton: true })), rows });
  feuille.getColumn(rang("delta")).numFmt = "#,##0.00";
  feuille.getColumn(rang("relatif")).numFmt = "0.0%";
  feuille.getColumn(rang("commentaire")).alignment = { wrapText: true, vertical: "top" };
}

function feuilleSynthese(classeur: ExcelJS.Workbook, revue: Revue, lignes: LigneRevue[]): void {
  const feuille = classeur.addWorksheet("Synthèse");
  feuille.getColumn(1).width = 28;
  for (let i = 2; i <= ENTETES_SYNTHESE.length; i++) feuille.getColumn(i).width = 14;
  feuille.addRow([revue.titre]).font = { bold: true, size: 14 };
  feuille.addRow([]);
  feuille.addRow([titre("principal"), revue.principal.libelle]);
  feuille.addRow(["Versions comparées", revue.versions.map((v) => v.libelle).join(", ")]);
  feuille.addRow(["Date", new Date().toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })]);
  feuille.addRow([]);
  feuille.addRow(ENTETES_SYNTHESE).font = { bold: true };
  for (const tableau of new Set(lignes.map((l) => l.tableau))) feuille.addRow([tableau, ...compter(lignes.filter((l) => l.tableau === tableau))]);
  feuille.addRow(["Ensemble", ...compter(lignes)]).font = { bold: true };
}

/** Écarts et commentaires dans un classeur à part : onglet « Écarts » aux colonnes de T_Revue, onglet « Synthèse » par tableau. */
export async function classeurDesEcarts(revue: Revue, lignes: LigneRevue[]): Promise<Uint8Array> {
  const classeur = new ExcelJS.Workbook();
  feuilleEcarts(classeur, lignes);
  feuilleSynthese(classeur, revue, lignes);
  return new Uint8Array(await classeur.xlsx.writeBuffer());
}
