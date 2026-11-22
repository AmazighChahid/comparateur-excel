// Segments, sans React : tuiles d'une colonne, état d'une tuile, textes retenus après un clic ou un Ctrl+clic, nombre de lignes d'une tuile, résumé d'un segment replié, liste des segments.
import type { Affichage, SegmentColonne } from "../../types";
import type { LigneAffichee } from "../tableau";
// Modules purs importés directement : l'index de tableau\ charge les composants et leurs feuilles de style.
import { texteDe, valeursDistinctes } from "../tableau/modele";
import { groupesDates, ordonner, type NiveauDate } from "../tableau/valeurs";

/** Tuile d'un segment : textes affichés qu'elle retient, un seul, ou ceux des cellules d'un groupe de dates. */
export interface Tuile { cle: string; libelle: string; textes: string[] }
export type EtatTuile = "oui" | "non" | "partiel";

/** Tuiles de la colonne `j` : groupes de dates au niveau `dates` pour une colonne de dates ; sinon une par texte affiché, dans l'ordre d'Excel, catégories dans leur ordre réglé. */
export function tuilesDe(lignes: LigneAffichee[], j: number, dates: NiveauDate | null, ordre: string[]): Tuile[] {
  if (dates) return groupesDates(lignes, j, dates);
  return ordonner(valeursDistinctes(lignes, j), (v) => v.texte, ordre).map((v) => ({ cle: v.texte, libelle: v.texte || "(Vides)", textes: [v.texte] }));
}

/** État d'une tuile face aux textes retenus de la colonne ; sans filtre (null), toutes sont retenues, comme dans Excel. */
export function etatTuile(t: Tuile, retenus: ReadonlySet<string> | null): EtatTuile {
  const n = retenus ? t.textes.filter((x) => retenus.has(x)).length : t.textes.length;
  return n === 0 ? "non" : n === t.textes.length ? "oui" : "partiel";
}

/** Textes retenus après un clic sur une tuile ; null : filtre effacé. Clic : cette tuile seule, ou plus de filtre si elle était déjà la seule retenue. Ctrl+clic (`ajout`) : la tuile s'ajoute ou se retire ; tout retenu ou plus rien : filtre effacé. */
export function apresClic(t: Tuile, tuiles: Tuile[], retenus: ReadonlySet<string> | null, ajout: boolean): Set<string> | null {
  const etat = etatTuile(t, retenus);
  if (!ajout) return retenus && etat === "oui" && [...retenus].every((x) => t.textes.includes(x)) ? null : new Set(t.textes);
  const suivants = new Set(retenus ?? tuiles.flatMap((x) => x.textes));
  for (const x of t.textes) if (etat === "oui") suivants.delete(x); else suivants.add(x);
  return suivants.size === 0 || tuiles.every((x) => x.textes.every((y) => suivants.has(y))) ? null : suivants;
}

/** Nombre de lignes de chaque texte affiché de la colonne `j`, parmi les rangs donnés (ceux qui passent les filtres des autres colonnes). */
export function comptesParTexte(lignes: LigneAffichee[], rangs: number[], j: number): Map<string, number> {
  const comptes = new Map<string, number>();
  for (const r of rangs) { const t = texteDe(lignes[r].cellules[j]); comptes.set(t, (comptes.get(t) ?? 0) + 1); }
  return comptes;
}
export const compteTuile = (t: Tuile, comptes: Map<string, number>): number => t.textes.reduce((s, x) => s + (comptes.get(x) ?? 0), 0);

/** Sélection d'un segment pour le bandeau replié : « tout » sans filtre, le libellé d'une seule tuile retenue, sinon « n valeurs ». */
export function resumeSegment(tuiles: Tuile[], retenus: ReadonlySet<string> | null): string {
  if (!retenus) return "tout";
  const prises = tuiles.filter((t) => etatTuile(t, retenus) !== "non");
  return prises.length === 1 ? prises[0].libelle : prises.length === 0 ? "aucune" : `${prises.length} valeurs`;
}

const sans = <T>(parColonne: Record<string, T> | undefined, colonne: string): Record<string, T> => Object.fromEntries(Object.entries(parColonne ?? {}).filter(([c]) => c !== colonne));
/** Changement d'affichage qui pose les textes retenus d'une colonne (null : aucun) et lui ôte sa règle : segment, pastille et en-tête sont un même filtre. */
export const poserTextes = (a: Affichage, colonne: string, retenus: ReadonlySet<string> | null): Pick<Affichage, "filtres" | "regles"> => ({ filtres: { ...sans(a.filtres, colonne), ...(retenus ? { [colonne]: [...retenus] } : {}) }, regles: sans(a.regles, colonne) });

/** Segment ajouté au bout de la liste ou retiré. */
export const basculerSegment = (segments: SegmentColonne[], colonne: string): SegmentColonne[] => (segments.some((s) => s.colonne === colonne) ? segments.filter((s) => s.colonne !== colonne) : [...segments, { colonne }]);
