// Lignes qu'on additionne sans double compte : les lignes de détail d'un tableau hiérarchique, toutes les lignes sinon.
import type { TableauLu } from "../types";
import { proposerReglages } from "./reglages";

function nombreDe(tableau: TableauLu, rang: number, j: number): number | null {
  const valeur = tableau.lignes[rang].cellules[j].valeur;
  return valeur.t === "nombre" ? valeur.v : null;
}

/** Lignes de détail directes d'une synthèse : niveau de plan juste au-dessous, du côté du détail (avant elle si la synthèse est dessous). */
function detailDirect(tableau: TableauLu, synthese: number): number[] {
  const pas = tableau.syntheseDessous ? -1 : 1;
  const niveau = tableau.lignes[synthese].niveau;
  const rangs: number[] = [];
  for (let rang = synthese + pas; rang >= 0 && rang < tableau.lignes.length && tableau.lignes[rang].niveau > niveau; rang += pas) if (tableau.lignes[rang].niveau === niveau + 1) rangs.push(rang);
  return rangs;
}

/** Rangs des lignes à additionner. Un tableau est hiérarchique quand il a des niveaux de plan et qu'une synthèse vaut la somme de son détail direct, pour au moins 90 % des couples synthèse-colonne de type nombre renseignés : ses lignes de détail seulement. Sinon : toutes les lignes. */
export function lignesSommables(tableau: TableauLu): number[] {
  const toutes = tableau.lignes.map((_, rang) => rang);
  const pas = tableau.syntheseDessous ? -1 : 1;
  // Une ligne est une synthèse quand sa voisine, du côté du détail, est d'un niveau de plan plus profond.
  const syntheses = new Set(toutes.filter((rang) => (tableau.lignes[rang + pas]?.niveau ?? -1) > tableau.lignes[rang].niveau));
  if (!syntheses.size) return toutes;
  const reglages = proposerReglages(tableau, []);
  const colonnes = tableau.colonnes.flatMap((c, j) => (reglages[c.nom].type === "nombre" ? [j] : []));
  let [couples, sommes] = [0, 0];
  for (const synthese of syntheses) for (const j of colonnes) {
    const valeur = nombreDe(tableau, synthese, j);
    if (valeur === null) continue;
    const detail = detailDirect(tableau, synthese).map((rang) => nombreDe(tableau, rang, j) ?? 0);
    const absolus = detail.reduce((total, v) => total + Math.abs(v), Math.abs(valeur));
    couples++;
    // Même égalité que les totaux : tolérance par défaut, ou arrondi des flottants rapporté aux montants additionnés.
    if (Math.abs(valeur - detail.reduce((total, v) => total + v, 0)) <= Math.max(1e-9, 1e-12 * absolus)) sommes++;
  }
  return couples > 0 && sommes / couples >= 0.9 ? toutes.filter((rang) => !syntheses.has(rang)) : toutes;
}
