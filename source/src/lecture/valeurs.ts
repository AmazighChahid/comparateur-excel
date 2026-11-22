// Contenu d'une cellule lue par ExcelJS : valeur typée, formule, lien, note, format et texte affiché.
import type { Cell, CellValue } from "exceljs";
import { formater, natureDuFormat, serieDeDate } from "../formats";
import type { Nature, Valeur } from "../types";
import { decoderCaracteres } from "./xml";

const VIDE: Valeur = { t: "vide" };

/** Valeur d'une cellule ou du résultat d'une formule ; `enSerie` : numéro de série d'une date d'ExcelJS. Un texte vide (formule qui rend "") vaut une cellule vide, comme à l'écran. */
function valeurDe(v: CellValue, enSerie: (d: Date) => number): Valeur {
  if (v === null || v === undefined || v === "") return VIDE;
  if (typeof v === "number") return { t: "nombre", v };
  // Caractères codés d'OOXML laissés par ExcelJS (« _x000a_ ») : un vrai saut de ligne, rendu dans une cellule renvoyée à la ligne.
  if (typeof v === "string") return { t: "texte", v: decoderCaracteres(v) };
  if (typeof v === "boolean") return { t: "bool", v };
  if (v instanceof Date) return { t: "nombre", v: enSerie(v) };
  if ("hyperlink" in v) return valeurDe(v.text, enSerie);
  if ("error" in v) return { t: "erreur", v: v.error };
  return "richText" in v ? valeurDe(v.richText.map((r) => r.text).join(""), enSerie) : valeurDe(v.result, enSerie);
}

/** Valeur d'une cellule ; le résultat d'une formule se lit dans `result`, que `value` perd quand il vaut 0 ou FAUX (ExcelJS 4.4). */
export function valeurCellule(cellule: Cell, date1904: boolean): Valeur {
  const v = cellule.value;
  // ExcelJS met en date tout nombre au format de date, d'heure ou de durée, décalage 1904 compris : une heure ou une durée le retire et se compte à la milliseconde comme Excel ; une date garde le calendrier 1900.
  const enSerie = (d: Date) => (/^(heure|duree)$/.test(natureDuFormat(formatDe(cellule.numFmt))) ? (d.getTime() + (date1904 ? 25569 - 1462 : 25569) * 86400000) / 86400000 : serieDeDate(d));
  return v !== null && typeof v === "object" && ("formula" in v || "sharedFormula" in v) ? valeurDe(cellule.result, enSerie) : valeurDe(v, enSerie);
}

export interface Contenu { valeur: Valeur; formule: string | null; lien: string | null; note: string | null }

/** Contenu d'une cellule ; `formulesLiens` rend la formule d'une cellule à lien, qu'ExcelJS perd. */
export function contenu(cellule: Cell, date1904: boolean, formulesLiens: Map<string, string>): Contenu {
  const v = cellule.value, note = cellule.note, formule = cellule.formula || formulesLiens.get(cellule.address);
  return {
    valeur: valeurCellule(cellule, date1904),
    formule: formule ? `=${formule}` : null,
    lien: v !== null && typeof v === "object" && "hyperlink" in v ? v.hyperlink : null,
    note: !note ? null : decoderCaracteres(typeof note === "string" ? note : (note.texts ?? []).map((t) => t.text).join("")),
  };
}

/** Code de format ; les formats intégrés de date (14 et 22) suivent la date courte française, comme Excel en français. */
export function formatDe(numFmt: string | undefined): string {
  if (numFmt === "mm-dd-yy") return "dd/mm/yyyy";
  if (numFmt === 'm/d/yy "h":mm') return "dd/mm/yyyy hh:mm";
  return numFmt || "General";
}

export const natureDe = (valeur: Valeur, format: string): Nature => (valeur.t === "nombre" ? natureDuFormat(format) : valeur.t);

export function texteDe(valeur: Valeur, format: string): string {
  if (valeur.t === "vide") return "";
  if (valeur.t === "bool") return valeur.v ? "VRAI" : "FAUX";
  if (valeur.t === "erreur") return valeur.v;
  return formater(valeur.v, format);
}
