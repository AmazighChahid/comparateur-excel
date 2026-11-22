// Montage de classeurs en mémoire pour les essais du module : ExcelJS écrit le classeur, des retouches du XML posent ce qu'il n'écrit pas.
import * as ExcelJS from "exceljs";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import type { ClasseurOuvert } from "../types";
import { ouvrirClasseur } from "./index";

/** Retouche d'une partie de l'archive, par son chemin (« xl/styles.xml »). */
export type Retouches = Record<string, (xml: string) => string>;

export async function monter(construire: (c: ExcelJS.Workbook) => void, retouches: Retouches = {}): Promise<ClasseurOuvert> {
  const classeur = new ExcelJS.Workbook();
  construire(classeur);
  const parties = unzipSync(new Uint8Array(await classeur.xlsx.writeBuffer()));
  for (const [chemin, retoucher] of Object.entries(retouches)) {
    if (!parties[chemin]) throw new Error(`Retouche d'une partie absente : ${chemin}`);
    parties[chemin] = strToU8(retoucher(strFromU8(parties[chemin])));
  }
  return ouvrirClasseur("essai.xlsx", zipSync(parties));
}

/** Formats différentiels posés à la place des dxfs vides qu'écrit ExcelJS ; `stylesTableau` remplace ses styles de tableau vides. */
export const avecDxfs = (dxfs: string[], stylesTableau?: string) => (xml: string) => {
  const avec = xml.replace('<dxfs count="0"/>', `<dxfs count="${dxfs.length}">${dxfs.map((d) => `<dxf>${d}</dxf>`).join("")}</dxfs>`);
  return stylesTableau ? avec.replace(/<tableStyles count="0"[^>]*\/>/, stylesTableau) : avec;
};

/** Blocs de mise en forme conditionnelle et complément x14 ajoutés à une feuille. */
export const avecMfc = (blocs: string, ext = "") => (xml: string) => xml.replace("<pageMargins", `${blocs}<pageMargins`).replace("</worksheet>", ext ? `<extLst><ext uri="{78C0D931-6437-407d-A8EE-F0AAD7539E65}" xmlns:x14="http://schemas.microsoft.com/office/spreadsheetml/2009/9/main" xmlns:xm="http://schemas.microsoft.com/office/excel/2006/main"><x14:conditionalFormattings>${ext}</x14:conditionalFormattings></ext></extLst></worksheet>` : "</worksheet>");

/** Remplissage uni d'un dxf. */
export const fondDxf = (rgb: string) => `<fill><patternFill><bgColor rgb="FF${rgb}"/></patternFill></fill>`;
