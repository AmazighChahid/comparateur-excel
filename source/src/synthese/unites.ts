// Unités des nombres d'une colonne, lues dans son format Excel : unité écrite, graduations sans décimales, montants abrégés dans la bonne unité monétaire.
import { formaterNombre } from "../ui";
import { abreger } from "./graphiques/echelle";

/** Montants : facteur de chaque unité monétaire écrite par un format, pour abréger dans la bonne unité (5 162,9 k€ → 5,16 M€). */
const ECHELLES_EURO: Record<string, number> = { "€": 1, "k€": 1e3, "M€": 1e6, "Md€": 1e9 };

/** Unité écrite en fin de la première section d'un format Excel : texte entre guillemets (« k€ », « h ») ou symbole (« € », « % ») ; vide sans unité. */
export function uniteDe(code: string): string {
  const section = code.split(";")[0].replace(/\[[^\]]*\]/g, "");
  return (/"([^"]+)"\s*$/.exec(section)?.[1] ?? /(k€|M€|€|%)\s*$/.exec(section)?.[1] ?? "").trim();
}

/** Format Excel sans ses décimales (hors texte entre guillemets) : écriture des graduations d'un axe (« 5 400 k€ »). */
export const sansDecimales = (code: string): string => code.split('"').map((morceau, i) => (i % 2 ? morceau : morceau.replace(/\.[0#?]+/g, ""))).join('"');

/** Nombre abrégé dans son unité : un montant passe à l'unité monétaire qui lui va (5 162,9 k€ → 5,16 M€) ; une autre unité garde le nombre entier, milliers séparés (1 200 h, jamais « 1,2 k h ») : k et M ne valent que pour les montants. */
export function abregerAvecUnite(n: number, unite: string): string {
  const echelle = ECHELLES_EURO[unite];
  if (echelle === undefined) return unite ? `${formaterNombre(n, { decimales: Math.abs(n) >= 100 ? 0 : 1 })}\u00a0${unite}` : abreger(n);
  const court = abreger(n * echelle);
  return /[kMd]$/.test(court) ? `${court}€` : `${court}\u00a0€`;
}
