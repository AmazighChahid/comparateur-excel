// Modèle d'affichage, sans React : groupes du plan, lignes et colonnes visibles, filtre, tri, positions, débordement du texte, recherche.
import type { CelluleLue, ColonneLue, Valeur } from "../../types";
import type { LigneAffichee } from "./contrat";
import type { Testeur } from "./regles";

/** Groupe du plan : rangs `debut` à `fin` de niveau ≥ `niveau` ; `synthese` : rang de la ligne ou colonne de synthèse, null quand elle sort du tableau. */
export interface Groupe<T> { id: T; niveau: number; debut: number; fin: number; synthese: number | null }

/** Groupes d'une suite de niveaux de plan, du niveau 1 au plus profond ; `id` : premier identifiant non nul du groupe (groupe sans identifiant écarté). */
export function groupesDe<T>(niveaux: number[], syntheseApres: boolean, idDe: (rang: number) => T | null): Groupe<T>[] {
  const groupes: Groupe<T>[] = [];
  const profondeur = niveaux.reduce((max, n) => Math.max(max, n), 0);
  for (let niveau = 1; niveau <= profondeur; niveau++) {
    for (let i = 0; i < niveaux.length; i++) {
      if (niveaux[i] < niveau) continue;
      const debut = i;
      while (i + 1 < niveaux.length && niveaux[i + 1] >= niveau) i++;
      let id: T | null = null;
      for (let k = debut; k <= i && id === null; k++) id = idDe(k);
      const synthese = syntheseApres ? (i + 1 < niveaux.length ? i + 1 : null) : debut > 0 ? debut - 1 : null;
      if (id !== null) groupes.push({ id, niveau, debut, fin: i, synthese });
    }
  }
  return groupes;
}

/** Groupes repliés dans le classeur : ceux dont tous les éléments sont masqués. */
export function repliesDuClasseur<T>(groupes: Groupe<T>[], masque: (rang: number) => boolean): T[] {
  return groupes.filter((g) => Array.from({ length: g.fin - g.debut + 1 }, (_, k) => g.debut + k).every(masque)).map((g) => g.id);
}

/** Éléments cachés : dans un groupe replié, ou masqués hors de tout groupe. */
export function caches<T>(niveaux: number[], masquees: boolean[], groupes: Groupe<T>[], replies: Set<T>): boolean[] {
  const cache = niveaux.map((n, i) => masquees[i] && n === 0);
  for (const g of groupes) if (replies.has(g.id)) for (let i = g.debut; i <= g.fin; i++) cache[i] = true;
  return cache;
}

/** Marques de la marge du plan pour un élément : traits par niveau, crochet fermé au début ou à la fin, boutons + et −. */
export interface MarquePlan<T> { traits: number[]; debuts: number[]; fins: number[]; boutons: { niveau: number; ouvert: boolean; id: T }[] }

export function marquesPlan<T>(nombre: number, groupes: Groupe<T>[], replies: Set<T>, syntheseApres: boolean): MarquePlan<T>[] {
  const marques: MarquePlan<T>[] = Array.from({ length: nombre }, () => ({ traits: [], debuts: [], fins: [], boutons: [] }));
  for (const g of groupes) {
    const ouvert = !replies.has(g.id);
    if (g.synthese !== null) marques[g.synthese].boutons.push({ niveau: g.niveau, ouvert, id: g.id });
    if (!ouvert) continue;
    for (let i = g.debut; i <= g.fin; i++) marques[i].traits.push(g.niveau);
    // Le crochet se ferme du côté opposé à la synthèse ; sans synthèse, des deux côtés.
    if (g.synthese === null || syntheseApres) marques[g.debut].debuts.push(g.niveau);
    if (g.synthese === null || !syntheseApres) marques[g.fin].fins.push(g.niveau);
  }
  return marques;
}

/** Groupes repliés pour afficher le niveau `niveau` du plan (1 = synthèse seule) : tous ceux de niveau ≥ `niveau`. */
export const repliesAuNiveau = <T>(groupes: Groupe<T>[], niveau: number): T[] => groupes.filter((g) => g.niveau >= niveau).map((g) => g.id);

/** Texte d'une cellule pour le filtre et la recherche ; une case sans cellule vaut un texte vide. */
export const texteDe = (cellule: CelluleLue | null | undefined): string => cellule?.texte ?? "";

/** Rangs qui passent les filtres : par colonne, textes affichés retenus ou règle (`testeur` de regles.ts). */
export function filtrer(rangs: number[], lignes: LigneAffichee[], filtres: Map<number, Set<string>>, regles: Map<number, Testeur> = new Map()): number[] {
  if (!filtres.size && !regles.size) return rangs;
  const textes = [...filtres], tests = [...regles];
  return rangs.filter((r) => textes.every(([j, retenus]) => retenus.has(texteDe(lignes[r].cellules[j]))) && tests.every(([j, passe]) => passe(lignes[r].cellules[j])));
}

const comparateur = new Intl.Collator("fr", { sensitivity: "base", numeric: true });
const ORDRE: Record<Valeur["t"], number> = { nombre: 0, texte: 1, bool: 2, erreur: 3, vide: 4 };

/** Ordre d'Excel : nombres, textes, booléens, erreurs ; les vides restent à la fin dans les deux sens. */
export function comparerValeurs(a: Valeur, b: Valeur, sens: 1 | -1): number {
  if (a.t === "vide" || b.t === "vide") return a.t === b.t ? 0 : a.t === "vide" ? 1 : -1;
  if (a.t !== b.t) return sens * (ORDRE[a.t] - ORDRE[b.t]);
  if (a.t === "nombre" && b.t === "nombre") return sens * (a.v - b.v);
  return sens * comparateur.compare(String(a.v), String(b.v));
}

export interface Tri { colonne: string; sens: "croissant" | "decroissant" }

/** Rangs triés sur la colonne `j`, stable. */
export function trier(rangs: number[], lignes: LigneAffichee[], j: number, sens: Tri["sens"]): number[] {
  const s = sens === "croissant" ? 1 : -1;
  const vide: Valeur = { t: "vide" };
  return rangs.map((r, k) => ({ r, k, v: lignes[r].cellules[j]?.valeur ?? vide })).sort((a, b) => comparerValeurs(a.v, b.v, s) || a.k - b.k).map((x) => x.r);
}

/** Débuts cumulés d'une suite de tailles ; le dernier élément est la taille totale. */
export function cumuls(tailles: number[]): number[] {
  const debuts = [0];
  for (const t of tailles) debuts.push(debuts[debuts.length - 1] + t);
  return debuts;
}

/** Largeur sur laquelle le texte de chaque cellule s'étend : un texte aligné à gauche et non renvoyé déborde sur les cellules vides qui le suivent, comme dans Excel. */
export function debordements(cellules: (CelluleLue | null)[], largeurs: number[]): number[] {
  return cellules.map((c, j) => {
    if (!c || c.nature !== "texte" || c.style.renvoi || (c.style.alignH !== "auto" && c.style.alignH !== "gauche")) return largeurs[j];
    let largeur = largeurs[j];
    for (let k = j + 1; k < cellules.length; k++) {
      const voisine = cellules[k];
      if (voisine && voisine.valeur.t !== "vide") break;
      largeur += largeurs[k];
    }
    return largeur;
  });
}

/** Texte sans accents ni casse, pour la recherche. */
export const normaliser = (texte: string): string => texte.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("fr");

/** Cellules dont le texte affiché contient `cherche`, dans l'ordre d'affichage : rang de la ligne et indice de la colonne. */
export function rechercher(ordre: number[], lignes: LigneAffichee[], colonnes: number[], cherche: string): { rang: number; j: number }[] {
  const aiguille = normaliser(cherche.trim());
  if (!aiguille) return [];
  const trouves: { rang: number; j: number }[] = [];
  for (const r of ordre) for (const j of colonnes) if (normaliser(texteDe(lignes[r].cellules[j])).includes(aiguille)) trouves.push({ rang: r, j });
  return trouves;
}

/** Valeurs distinctes d'une colonne pour le filtre : texte affiché, nombre de lignes, dans l'ordre d'Excel. */
export function valeursDistinctes(lignes: LigneAffichee[], j: number): { texte: string; nombre: number }[] {
  const parTexte = new Map<string, { valeur: Valeur; nombre: number }>();
  for (const l of lignes) {
    const c = l.cellules[j], texte = texteDe(c), deja = parTexte.get(texte);
    if (deja) deja.nombre++;
    else parTexte.set(texte, { valeur: texte === "" ? { t: "vide" } : c?.valeur ?? { t: "vide" }, nombre: 1 });
  }
  return [...parTexte].sort((a, b) => comparerValeurs(a[1].valeur, b[1].valeur, 1)).map(([texte, { nombre }]) => ({ texte, nombre }));
}

/** Ligne de la feuille où commence et finit la plage « B4:K38 ». */
export function lignesDePlage(plage: string): { premiere: number; derniere: number } {
  const m = /^\$?[A-Z]+\$?(\d+):\$?[A-Z]+\$?(\d+)$/.exec(plage);
  if (!m) throw new Error(`Plage de tableau illisible : « ${plage} »`);
  return { premiere: Number(m[1]), derniere: Number(m[2]) };
}

/** Colonnes figées : celles du volet d'Excel, puis celles demandées en plus. */
export const figeesDe = (colonnes: ColonneLue[], volet: number, enPlus: string[] | undefined): boolean[] => colonnes.map((c, j) => j < volet || !!enPlus?.includes(c.nom));
