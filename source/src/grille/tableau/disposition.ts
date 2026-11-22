// Disposition du tableau au zoom donné : marges du plan, repères, largeurs et positions des colonnes, colonnes figées.
import type { TableauLu } from "../../types";
import { cumuls } from "./modele";

export interface Disposition {
  zoom: number;
  /** Pas d'un niveau dans les marges du plan, en px. */
  pas: number;
  /** Marge du plan des lignes (à gauche) et des colonnes (en haut) ; 0 sans groupe. */
  margeLignes: number; margeColonnes: number;
  /** Repères d'Excel affichés : colonne des numéros et lettres des colonnes ; le plan (marges et boutons de niveau) ne dépend pas d'eux. */
  reperes: boolean; largeurNumeros: number; hauteurLettres: number;
  /** Abscisse de la première colonne du tableau. */
  origine: number;
  /** Par colonne du tableau : largeur affichée (0 si cachée), abscisse depuis `origine`, position collante (colonne figée) ou null. */
  largeurs: number[]; gauches: number[]; collantes: (number | null)[];
  /** Colonnes visibles, dans l'ordre ; rang visible de chaque colonne (−1 si cachée) ; dernière colonne figée visible (−1 sans volet). */
  visibles: number[]; rangs: number[]; derniereFigee: number;
  largeurTotale: number;
  /** Alignement de chaque colonne dans la vue lisible ; posé par le tableau après la disposition. */
  alignements?: ("gauche" | "centre" | "droite")[];
}

export interface Reglages { zoom: number; largeurs: Record<string, number>; cachees: boolean[]; figees: boolean[]; reperes: boolean; niveauxLignes: number; niveauxColonnes: number; dernierNumero: number; lisible: boolean }

/** Largeur d'une colonne en vue lisible : celle d'Excel, bornée (px à 100 %). */
const LARGEUR_LISIBLE = { min: 64, max: 320 };

export function disposer(tableau: TableauLu, r: Reglages): Disposition {
  const z = r.zoom, pas = 16 * z;
  // Plan comme Excel dès qu'il y a des groupes, repères affichés ou non : une piste par niveau, plus une pour les boutons de niveau (coin), à gauche pour les lignes, en haut pour les colonnes.
  const margeLignes = r.niveauxLignes ? (r.niveauxLignes + 1) * pas : 0;
  const margeColonnes = r.niveauxColonnes ? (r.niveauxColonnes + 1) * pas : 0;
  // Numéros : largeur selon leur nombre de chiffres, comme Excel.
  const largeurNumeros = r.reperes ? (Math.max(2, String(r.dernierNumero).length) * 7 + 14) * z : 0;
  // Ligne des lettres ; repères masqués, une piste de plan seule pour les boutons de niveau des lignes.
  const hauteurLettres = r.reperes ? 20 * z : r.niveauxLignes ? pas : 0;
  const origine = margeLignes + largeurNumeros;
  const largeurs = tableau.colonnes.map((c, j) => (r.cachees[j] ? 0 : (r.largeurs[c.nom] ?? (r.lisible ? Math.min(LARGEUR_LISIBLE.max, Math.max(LARGEUR_LISIBLE.min, c.largeur)) : c.largeur)) * z));
  const gauches = cumuls(largeurs);
  const visibles = largeurs.flatMap((l, j) => (l > 0 ? [j] : []));
  const rangs = largeurs.map(() => -1);
  visibles.forEach((j, p) => { rangs[j] = p; });
  // Une colonne figée colle au bord gauche, après les figées qui la précèdent.
  let bord = origine, derniereFigee = -1;
  const collantes = tableau.colonnes.map((_, j) => {
    if (!r.figees[j] || r.cachees[j]) return null;
    const position = bord;
    bord += largeurs[j];
    derniereFigee = j;
    return position;
  });
  return { zoom: z, pas, margeLignes, margeColonnes, reperes: r.reperes, largeurNumeros, hauteurLettres, origine, largeurs, gauches, collantes, visibles, rangs, derniereFigee, largeurTotale: origine + gauches[gauches.length - 1] };
}
