// Formats de nombre d'Excel, en français : texte affiché d'une valeur et nature d'un format.
import { format, getFormatInfo } from "numfmt";
import type { Nature } from "./types";

/** Espace fine insécable des milliers : Excel la relit comme un nombre non groupé, elle devient une espace insécable. */
const insecable = (texte: string) => texte.replace(/ /g, " ");

/** Texte d'une valeur au format Excel donné, tel qu'Excel l'affiche en français ; un format illisible rend « ###### ». */
export const formater = (valeur: number | string | boolean, code: string): string => insecable(format(code || "General", valeur, { locale: "fr", nbsp: true, throws: false }));

/** Nature d'une valeur numérique selon son format : nombre, taux, date, heure ou durée. */
export function natureDuFormat(code: string): Nature {
  if (/\[(h+|m+|s+)\]/i.test(code)) return "duree";
  const info = getFormatInfo(code || "General");
  if (info.isPercent) return "taux";
  if (info.type === "time") return "heure";
  if (info.isDate) return "date";
  return info.isText ? "texte" : "nombre";
}

/** Date d'un numéro de série d'Excel (jours depuis le 30/12/1899), en temps universel. */
export const dateDeSerie = (serie: number): Date => new Date(Math.round((serie - 25569) * 86400000));

/** Numéro de série d'Excel d'une date en temps universel. */
export const serieDeDate = (date: Date): number => date.getTime() / 86400000 + 25569;
