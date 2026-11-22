// Valeurs d'une colonne pour les filtres et les segments, sans React : famille de filtres du type, ordre des catégories, arbre des dates, groupes de dates, étendue d'une période, textes qui passent une règle.
import type { SegmentColonne, TypeDonnee, UnitePeriode } from "../../types";
import type { LigneAffichee } from "./contrat";
import { texteDe } from "./modele";
import { bornesPeriode, isoDe, type Testeur } from "./regles";

/** Filtres offerts par le type d'une colonne : date, nombre (nombre, taux, durée), texte (le reste). */
export type Famille = "date" | "nombre" | "texte";
export const familleDe = (type: TypeDonnee | undefined): Famille => (type === "date" ? "date" : type === "nombre" || type === "taux" || type === "duree" ? "nombre" : "texte");

/** Textes rangés selon l'ordre réglé d'une catégorie ; les textes hors de l'ordre suivent, dans leur ordre reçu. */
export function ordonner<T>(valeurs: T[], texte: (v: T) => string, ordre: string[]): T[] {
  if (!ordre.length) return valeurs;
  const rang = (v: T) => { const k = ordre.indexOf(texte(v)); return k < 0 ? ordre.length : k; };
  return valeurs.map((v, k) => ({ v, k })).sort((a, b) => rang(a.v) - rang(b.v) || a.k - b.k).map((x) => x.v);
}

/** Textes affichés de la colonne `j` dont au moins une cellule passe la règle : une règle lue comme des valeurs cochées. */
export const textesQuiPassent = (lignes: LigneAffichee[], j: number, passe: Testeur): Set<string> => new Set(lignes.flatMap((l) => (passe(l.cellules[j]) ? [texteDe(l.cellules[j])] : [])));

const MOIS_COURT = new Intl.DateTimeFormat("fr-FR", { month: "short", timeZone: "UTC" });
const MOIS_LONG = new Intl.DateTimeFormat("fr-FR", { month: "long", timeZone: "UTC" });
/** Nom court d'un mois de 1 à 12 : « janv. », « nov. ». */
const moisCourt = (m: number): string => MOIS_COURT.format(Date.UTC(2026, m - 1, 1));
const moisLong = (m: number) => { const nom = MOIS_LONG.format(Date.UTC(2026, m - 1, 1)); return nom.charAt(0).toUpperCase() + nom.slice(1); };
/** Date ISO d'une cellule d'une colonne de dates : sa série d'Excel ; null sans nombre. */
const isoCellule = (l: LigneAffichee, j: number): string | null => { const v = l.cellules[j]?.valeur; return v?.t === "nombre" ? isoDe(v.v) : null; };

/** Nœud de l'arbre des dates : textes affichés des cellules qu'il couvre, nombre de lignes, enfants (mois d'une année, jours d'un mois). */
export interface NoeudDate { cle: string; libelle: string; textes: string[]; nombre: number; enfants: NoeudDate[] }

/** Arbre année › mois › jour de la colonne `j`, dans l'ordre des dates ; les cellules sans date suivent, une feuille par texte (« (Vides) » pour une case vide). */
export function arbreDates(lignes: LigneAffichee[], j: number): NoeudDate[] {
  const jours = new Map<string, { textes: Set<string>; nombre: number }>(), autres = new Map<string, number>();
  for (const l of lignes) {
    const iso = isoCellule(l, j), texte = texteDe(l.cellules[j]);
    if (iso === null) { autres.set(texte, (autres.get(texte) ?? 0) + 1); continue; }
    const jour = jours.get(iso) ?? { textes: new Set<string>(), nombre: 0 };
    jour.textes.add(texte);
    jour.nombre++;
    jours.set(iso, jour);
  }
  const parent = (cle: string, libelle: string, enfants: NoeudDate[]): NoeudDate => ({ cle, libelle, textes: [...new Set(enfants.flatMap((e) => e.textes))], nombre: enfants.reduce((s, e) => s + e.nombre, 0), enfants });
  const annees = new Map<string, Map<string, NoeudDate[]>>();
  for (const iso of [...jours.keys()].sort()) {
    const { textes, nombre } = jours.get(iso) ?? { textes: new Set<string>(), nombre: 0 };
    const mois = annees.get(iso.slice(0, 4)) ?? new Map<string, NoeudDate[]>();
    mois.set(iso.slice(0, 7), [...(mois.get(iso.slice(0, 7)) ?? []), { cle: iso, libelle: String(Number(iso.slice(8, 10))), textes: [...textes], nombre, enfants: [] }]);
    annees.set(iso.slice(0, 4), mois);
  }
  const datees = [...annees].map(([a, mois]) => parent(a, a, [...mois].map(([m, js]) => parent(m, moisLong(Number(m.slice(5, 7))), js))));
  // Vides en dernier, comme dans le filtre d'Excel.
  const sansDate = [...autres].sort((x, y) => Number(x[0] === "") - Number(y[0] === "")).map(([texte, nombre]): NoeudDate => ({ cle: `autre:${texte}`, libelle: texte || "(Vides)", textes: [texte], nombre, enfants: [] }));
  return [...datees, ...sansDate];
}

export type NiveauDate = NonNullable<SegmentColonne["niveau"]>;

/** Groupe d'une date ISO au niveau voulu : clé triable et libellé (« 2026 », « T4 2026 », « nov. 2026 »). */
function groupeDate(iso: string, niveau: NiveauDate): { cle: string; libelle: string } {
  const a = iso.slice(0, 4), m = Number(iso.slice(5, 7));
  if (niveau === "annee") return { cle: a, libelle: a };
  if (niveau === "trimestre") return { cle: `${a}-T${Math.ceil(m / 3)}`, libelle: `T${Math.ceil(m / 3)} ${a}` };
  return { cle: iso.slice(0, 7), libelle: `${moisCourt(m)} ${a}` };
}

/** Groupes de dates de la colonne `j` au niveau voulu, dans l'ordre des dates, chacun avec les textes affichés de ses cellules ; les cellules sans date suivent, un groupe par texte. */
export function groupesDates(lignes: LigneAffichee[], j: number, niveau: NiveauDate): { cle: string; libelle: string; textes: string[] }[] {
  const groupes = new Map<string, { libelle: string; textes: Set<string> }>();
  for (const l of lignes) {
    const iso = isoCellule(l, j), texte = texteDe(l.cellules[j]);
    const { cle, libelle } = iso === null ? { cle: `~${texte}`, libelle: texte || "(Vides)" } : groupeDate(iso, niveau);
    const groupe = groupes.get(cle) ?? { libelle, textes: new Set<string>() };
    groupe.textes.add(texte);
    groupes.set(cle, groupe);
  }
  // « ~ » range les cellules sans date après les dates ; les vides en dernier.
  return [...groupes].sort(([a], [b]) => Number(a === "~") - Number(b === "~") || (a < b ? -1 : a > b ? 1 : 0)).map(([cle, g]) => ({ cle, libelle: g.libelle, textes: [...g.textes] }));
}

/** Étendue courte d'une période autour de `jour` : « 19/11 », « 16-22 nov. », « 30 nov.-6 déc. », « nov. 2026 », « T4 2026 », « 2026 ». */
export function etenduePeriode(unite: UnitePeriode, decalage: number, jour = new Date()): string {
  const [debut, fin] = bornesPeriode(unite, decalage, jour);
  const m = Number(debut.slice(5, 7)), a = debut.slice(0, 4), jd = Number(debut.slice(8, 10)), jf = Number(fin.slice(8, 10)), mf = Number(fin.slice(5, 7));
  if (unite === "jour") return `${debut.slice(8, 10)}/${debut.slice(5, 7)}`;
  if (unite === "semaine") return m === mf ? `${jd}-${jf} ${moisCourt(m)}` : `${jd} ${moisCourt(m)}-${jf} ${moisCourt(mf)}`;
  if (unite === "mois") return `${moisCourt(m)} ${a}`;
  if (unite === "trimestre") return `T${Math.ceil(m / 3)} ${a}`;
  return a;
}
