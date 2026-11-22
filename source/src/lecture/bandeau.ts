// Bandeau de titres : lignes au-dessus de l'en-tête qui portent, dans les colonnes du tableau, une valeur ou une fusion.
import type { Worksheet } from "exceljs";
import type { CelluleLue, LigneBandeau } from "../types";
import { dansPlage, type Plage } from "./adresses";
import { valeurCellule } from "./valeurs";

/** Au plus 6 lignes au-dessus du tableau `p` ; une seule ligne vide est franchie, gardée si des titres sont au-dessus. Fusions coupées aux colonnes du tableau et aux lignes du bandeau. */
export function lireBandeau(feuille: Worksheet, p: Plage, fusions: Plage[], date1904: boolean, cellule: (l: number, c: number) => CelluleLue, hauteur: (l: number) => number): LigneBandeau[] {
  const colonnes = Array.from({ length: p.c2 - p.c1 + 1 }, (_, j) => p.c1 + j);
  const porte = (l: number) => fusions.some((f) => f.l1 <= l && f.l2 >= l && f.c1 <= p.c2 && f.c2 >= p.c1) || colonnes.some((c) => valeurCellule(feuille.getCell(l, c), date1904).t !== "vide");
  const numeros: number[] = [];
  let vide: number | null = null, franchie = false;
  for (let l = p.l1 - 1; l >= Math.max(1, p.l1 - 6); l--) {
    if (porte(l)) {
      numeros.unshift(...(vide === null ? [l] : [l, vide]));
      vide = null;
      continue;
    }
    if (franchie) break;
    franchie = true;
    vide = l;
  }
  return numeros.map((l) => ({
    hauteur: hauteur(l),
    cellules: colonnes.map((c) => {
      const f = fusions.find((x) => dansPlage(x, l, c));
      if (!f) return { ...cellule(l, c), etendue: 1, lignes: 1 };
      // Première case visible d'une fusion coupée : elle porte la cellule maîtresse.
      const l1 = Math.max(f.l1, numeros[0]), c1 = Math.max(f.c1, p.c1);
      return l === l1 && c === c1 ? { ...cellule(f.l1, f.c1), etendue: Math.min(f.c2, p.c2) - c1 + 1, lignes: Math.min(f.l2, p.l1 - 1) - l1 + 1 } : null;
    }),
  }));
}
