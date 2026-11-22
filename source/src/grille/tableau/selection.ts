// Sélection de cellules : plage rectangulaire en rangs d'affichage, déplacements au clavier, texte copié, statistiques de la barre d'état.
import type { Position, LigneAffichee } from "./contrat";
import { texteDe } from "./modele";

/** Sélection gardée par clé et nom de colonne, pour survivre au tri et au filtre : `ancre` et `bout` bornent la plage, `active` est la cellule encadrée. */
export interface Selection { ancre: Position; bout: Position; active: Position }
/** Plage en rangs d'affichage : lignes dans l'ordre affiché, colonnes parmi les visibles. */
export interface Plage { l1: number; l2: number; c1: number; c2: number }
export interface Rangs { lignes: Map<string, number>; colonnes: Map<string, number> }

/** Plage de la sélection ; null si une de ses bornes n'est plus affichée. */
export function plageDe(sel: Selection | null, rangs: Rangs): Plage | null {
  if (!sel) return null;
  const la = rangs.lignes.get(sel.ancre.cle), lb = rangs.lignes.get(sel.bout.cle), ca = rangs.colonnes.get(sel.ancre.colonne), cb = rangs.colonnes.get(sel.bout.colonne);
  if (la === undefined || lb === undefined || ca === undefined || cb === undefined) return null;
  return { l1: Math.min(la, lb), l2: Math.max(la, lb), c1: Math.min(ca, cb), c2: Math.max(ca, cb) };
}

export interface Case { l: number; c: number }

/** Case atteinte par une touche de déplacement ; Ctrl va au bord, Page saute de `page` lignes ; null pour une autre touche. */
export function deplacer(depuis: Case, touche: string, ctrl: boolean, page: number, nombre: Case): Case | null {
  const borne = (l: number, c: number): Case => ({ l: Math.max(0, Math.min(nombre.l - 1, l)), c: Math.max(0, Math.min(nombre.c - 1, c)) });
  const { l, c } = depuis;
  switch (touche) {
    case "ArrowUp": return borne(ctrl ? 0 : l - 1, c);
    case "ArrowDown": return borne(ctrl ? nombre.l - 1 : l + 1, c);
    case "ArrowLeft": return borne(l, ctrl ? 0 : c - 1);
    case "ArrowRight": return borne(l, ctrl ? nombre.c - 1 : c + 1);
    case "Home": return borne(ctrl ? 0 : l, 0);
    case "End": return borne(ctrl ? nombre.l - 1 : l, nombre.c - 1);
    case "PageUp": return borne(l - page, c);
    case "PageDown": return borne(l + page, c);
    default: return null;
  }
}

/** Texte tabulé d'une plage, tel qu'Excel le colle : textes affichés, un texte à tabulation, saut de ligne ou guillemet entre guillemets doublés. */
export function texteCopie(plage: Plage, ordre: number[], lignes: LigneAffichee[], visibles: number[]): string {
  const rangees: string[] = [];
  for (let l = plage.l1; l <= plage.l2; l++) {
    const cellules = lignes[ordre[l]].cellules, champs: string[] = [];
    for (let c = plage.c1; c <= plage.c2; c++) {
      const texte = texteDe(cellules[visibles[c]]);
      champs.push(/[\t\n\r"]/.test(texte) ? `"${texte.replace(/"/g, '""')}"` : texte);
    }
    rangees.push(champs.join("\t"));
  }
  return rangees.join("\r\n");
}

/** Statistiques de la barre d'état : cellules non vides, nombres, leur somme, et le format du premier nombre (Excel affiche somme et moyenne à ce format). */
export function statistiques(plage: Plage, ordre: number[], lignes: LigneAffichee[], visibles: number[]): { cellules: number; remplies: number; nombres: number; somme: number; format: string | null } {
  let remplies = 0, nombres = 0, somme = 0, format: string | null = null;
  for (let l = plage.l1; l <= plage.l2; l++) {
    const cellules = lignes[ordre[l]].cellules;
    for (let c = plage.c1; c <= plage.c2; c++) {
      const cellule = cellules[visibles[c]];
      if (!cellule || cellule.valeur.t === "vide") continue;
      remplies++;
      if (cellule.valeur.t !== "nombre") continue;
      nombres++;
      somme += cellule.valeur.v;
      format ??= cellule.format;
    }
  }
  return { cellules: (plage.l2 - plage.l1 + 1) * (plage.c2 - plage.c1 + 1), remplies, nombres, somme, format };
}

/** Positions de toutes les cellules d'une plage, ligne après ligne. */
export function positionsDe(plage: Plage, ordre: number[], lignes: LigneAffichee[], noms: string[]): Position[] {
  const positions: Position[] = [];
  for (let l = plage.l1; l <= plage.l2; l++) for (let c = plage.c1; c <= plage.c2; c++) positions.push({ cle: lignes[ordre[l]].cle, colonne: noms[c] });
  return positions;
}
