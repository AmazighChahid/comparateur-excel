// Pivot : clé de rapprochement d'une ligne, clés d'un tableau (doublons, pivots vides), candidats proposés dans l'ordre de préférence.
import { dateDeSerie } from "../formats";
import type { CandidatPivot, CelluleLue, Correspondance, TableauLu } from "../types";
import { enteteDeCode, natureDominante } from "./colonnes";

/** Rangs des colonnes nommées ; une colonne absente du tableau est une erreur de l'appelant. */
export function indicesDe(tableau: TableauLu, colonnes: string[]): number[] {
  return colonnes.map((nom) => {
    const indice = tableau.colonnes.findIndex((c) => c.nom === nom);
    if (indice < 0) throw new Error(`Colonne « ${nom} » absente du tableau « ${tableau.nom} » (${tableau.classeur}, feuille ${tableau.feuille}).`);
    return indice;
  });
}

/** Texte affiché sans bords ni espaces multiples, casse ignorée (minuscules sans locale : seuls le turc et le lituanien en diffèrent). */
export const texteNormalise = (texte: string): string => texte.replace(/\s+/g, " ").trim().toLowerCase();

/** Jour d'une date d'Excel, « 15/10/2025 » ; écrit à la main, numfmt étant trop lent pour une clé par ligne. */
const jour = (serie: number): string => dateDeSerie(Math.floor(serie)).toISOString().slice(0, 10).split("-").reverse().join("/");

/** Clé d'une cellule : nombre par sa valeur, date par son jour, sinon texte affiché normalisé, « # » doublé pour ne pas se confondre avec le suffixe d'un doublon ; "" pour une cellule vide. */
function cleDeCellule(cellule: CelluleLue): string {
  const valeur = cellule.valeur;
  if (valeur.t === "vide") return "";
  if (valeur.t === "nombre") return cellule.nature === "date" ? jour(valeur.v) : String(valeur.v);
  return texteNormalise(cellule.texte).replace(/#/g, "##");
}

/** Clé brute d'une ligne : clés des colonnes du pivot jointes par « ¦ » ; "" si toutes sont vides. */
function cleDeCellules(cellules: CelluleLue[], indices: number[]): string {
  // Pivot simple, cas courant : sans tableau intermédiaire, le calcul des candidats passe de 665 à 353-441 ms sur 10 000 × 25.
  if (indices.length === 1) return cleDeCellule(cellules[indices[0]]);
  const morceaux = indices.map((i) => cleDeCellule(cellules[i]));
  return morceaux.every((m) => m === "") ? "" : morceaux.join("¦");
}

/** Clés d'un tableau, rangs des lignes au pivot vide et nombre d'occurrences de chaque clé brute. */
export interface AnalyseCles { cles: string[]; vides: number[]; occurrences: Map<string, number> }

/** Clé d'ancrage de chaque ligne : doublons suffixés « #2 », « #3 » dans l'ordre d'apparition ; pivot vide « ∅3 » (principale) ou « ∅c3 » (comparée), rang compté à partir de 1. */
export function analyserCles(tableau: TableauLu, colonnes: string[], cote: "principale" | "comparee"): AnalyseCles {
  const indices = indicesDe(tableau, colonnes);
  const occurrences = new Map<string, number>();
  const vides: number[] = [];
  const cles = tableau.lignes.map((ligne, rang) => {
    const cle = cleDeCellules(ligne.cellules, indices);
    if (!cle) {
      vides.push(rang);
      return `∅${cote === "comparee" ? "c" : ""}${rang + 1}`;
    }
    const occurrence = (occurrences.get(cle) ?? 0) + 1;
    occurrences.set(cle, occurrence);
    return occurrence === 1 ? cle : `${cle}#${occurrence}`;
  });
  return { cles, vides, occurrences };
}

/** Clés d'ancrage de toutes les lignes d'un tableau, celles de `LigneComparee.cle` et `Ecart.cle`. */
export function clesDeTableau(tableau: TableauLu, colonnes: string[], cote: "principale" | "comparee"): string[] {
  return analyserCles(tableau, colonnes, cote).cles;
}

/** Clé d'ancrage d'une ligne de la principale ; parcourt tout le tableau (doublons) : pour toutes les lignes, `clesDeTableau`. */
export function cleDeLigne(tableau: TableauLu, rang: number, colonnes: string[]): string {
  return clesDeTableau(tableau, colonnes, "principale")[rang];
}

const part = (compte: number, total: number): number => (total ? compte / total : 0);
const unique = (c: CandidatPivot): boolean => c.unicitePrincipale === 1 && c.uniciteComparee === 1;
const valeurNumerique = (cellule: CelluleLue): number | null => (cellule.valeur.t === "nombre" ? cellule.valeur.v : null);

/** Colonne de mesure (taux, heure, durée, ou nombres dont l'un porte des décimales) : jamais devant une colonne d'identité (texte, entier, date). */
function estMesure(tableau: TableauLu, indice: number): boolean {
  const nature = natureDominante(tableau, indice);
  return nature === "taux" || nature === "heure" || nature === "duree" || (nature === "nombre" && tableau.lignes.map((l) => valeurNumerique(l.cellules[indice])).some((v) => v !== null && !Number.isInteger(v)));
}

/** Unicité : valeurs distinctes / cellules non vides ; une ligne sans pivot ne disqualifie pas une colonne d'identifiants. */
function unicite(tableau: TableauLu, indices: number[]): { cles: Set<string>; unicite: number } {
  const cles = tableau.lignes.map((l) => cleDeCellules(l.cellules, indices)).filter(Boolean);
  const distinctes = new Set(cles);
  return { cles: distinctes, unicite: part(distinctes.size, cles.length) };
}

export function candidatsPivot(principale: TableauLu, comparee: TableauLu, correspondance: Correspondance): CandidatPivot[] {
  const mesurer = (colonnesP: string[], colonnesC: string[]): CandidatPivot => {
    const p = unicite(principale, indicesDe(principale, colonnesP));
    const c = unicite(comparee, indicesDe(comparee, colonnesC));
    const retrouvees = [...p.cles].filter((cle) => c.cles.has(cle)).length;
    return { colonnes: colonnesP, unicitePrincipale: p.unicite, uniciteComparee: c.unicite, recouvrement: part(retrouvees, p.cles.size) };
  };
  const simples = correspondance.liens.flatMap((lien) => (lien.comparee === null || lien.ignoree ? [] : [{ principale: lien.principale, comparee: lien.comparee, rang: indicesDe(principale, [lien.principale])[0] }])).map((s) => ({ ...s, mesure: estMesure(principale, s.rang), candidat: mesurer([s.principale], [s.comparee]) }));
  const identites = simples.filter((s) => !s.mesure);
  const plusProcheDeLUnicite = (a: (typeof simples)[number], b: (typeof simples)[number]) => Number(unique(b.candidat)) - Number(unique(a.candidat)) || Math.min(b.candidat.unicitePrincipale, b.candidat.uniciteComparee) - Math.min(a.candidat.unicitePrincipale, a.candidat.uniciteComparee) || b.candidat.recouvrement - a.candidat.recouvrement || a.rang - b.rang;

  // D'abord un identifiant nommé par son en-tête (« ID risque »), unique dans la principale : un doublon de la comparée se rapproche par rang.
  const codes = identites.filter((s) => enteteDeCode(s.principale) && s.candidat.unicitePrincipale === 1 && s.candidat.uniciteComparee < 1).sort((a, b) => b.candidat.recouvrement - a.candidat.recouvrement || a.rang - b.rang);
  // Puis les colonnes d'identité uniques : celles des 3 premières d'abord, au meilleur recouvrement.
  const uniques = identites.filter((s) => unique(s.candidat)).sort((a, b) => Number(b.rang < 3) - Number(a.rang < 3) || Number(enteteDeCode(b.principale)) - Number(enteteDeCode(a.principale)) || b.candidat.recouvrement - a.candidat.recouvrement || a.rang - b.rang);
  // Paires parmi les 4 premières colonnes : une paire qui contient une colonne déjà unique n'apporte rien.
  const premieres = identites.filter((s) => s.rang < 4 && !unique(s.candidat));
  const paires: CandidatPivot[] = [];
  for (const [i, a] of premieres.entries()) for (const b of premieres.slice(i + 1)) {
    const paire = mesurer([a.principale, b.principale], [a.comparee, b.comparee]);
    if (unique(paire)) paires.push(paire);
  }
  paires.sort((a, b) => b.recouvrement - a.recouvrement);
  // Puis la meilleure colonne d'identité non unique ; une colonne de mesure en dernier recours seulement.
  const nonUniques = identites.filter((s) => !unique(s.candidat) && !codes.includes(s)).sort(plusProcheDeLUnicite);
  const mesures = simples.filter((s) => s.mesure).sort(plusProcheDeLUnicite);
  return [...codes.map((s) => s.candidat), ...uniques.map((s) => s.candidat), ...paires, ...nonUniques.slice(0, 1).map((s) => s.candidat), ...mesures.slice(0, 1).map((s) => s.candidat)];
}
