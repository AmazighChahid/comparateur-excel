// Modèle du volet, pur : éléments de la version affichée (écarts, lignes ajoutées et supprimées, commentaires de ligne, avertissements), filtres et leurs comptes, regroupement, tri, historique d'une cellule, saisie d'un commentaire.
import { nomDeLigne, STATUTS, type AncreCommentaire, type ComparaisonChargee, type SaisieCommentaire } from "../etat";
import type { Cause, Commentaire, Ecart, Lecture, Revue, Statut } from "../types";

/** `ligne` : commentaire posé sur une ligne commune (colonne null), hors de la jauge. */
export type Sorte = "ecart" | "ajoutee" | "supprimee" | "ligne" | "avertissement";

export interface Element {
  id: string;
  sorte: Sorte;
  /** Ancre du commentaire ; null pour un avertissement sans ligne. */
  cle: string | null;
  colonne: string | null;
  /** Nom de la ligne à l'écran : texte des cellules de son pivot, jamais la clé normalisée. */
  ligne: string;
  /** Rang dans l'ordre du tableau : écarts de cellule, lignes ajoutées, lignes supprimées, commentaires de ligne, avertissements. */
  ordre: number;
  ecart: Ecart | null;
  /** Texte d'un avertissement du rapprochement. */
  message: string | null;
  commentaire: Commentaire | null;
  /** null : avertissement, rien à justifier. */
  statut: Statut | null;
  /** Drapeau « à suivre » du commentaire courant. */
  suivi: boolean;
  significatif: boolean;
  /** Écart plus petit que la précision affichée (« < 0,1 k€ ») : jamais significatif, masqué par défaut. */
  sousPrecision: boolean;
  /** Texte cherché par la recherche libre, sans accents ni majuscules. */
  recherche: string;
}

export type CauseFiltre = Cause | "aucune";

/** `suivis` : seulement les éléments marqués « à suivre », filtre indépendant de la justification. */
export interface Filtres { statuts: Statut[]; suivis: boolean; lectures: Lecture[]; significatifs: boolean; colonnes: string[]; causes: CauseFiltre[]; texte: string; sousPrecision: boolean }
export const FILTRES_VIDES: Filtres = { statuts: [], suivis: false, lectures: [], significatifs: false, colonnes: [], causes: [], texte: "", sousPrecision: false };

export type Groupement = "aucun" | "colonne" | "ligne" | "statut";
export type Tri = "tableau" | "absolu" | "relatif";

export type Rangee = { sorte: "tete"; id: string; libelle: string; compte: number; aJustifier: number; replie: boolean; premiere: boolean } | { sorte: "element"; element: Element };

export const sansAccents = (texte: string): string => texte.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Commentaires de la comparaison par ancre (« clé|colonne »), le plus récent d'abord : un seul passage sur la revue, quel que soit le nombre d'écarts (`fil` par écart serait quadratique). */
export function indexCommentaires(revue: Revue, comparaison: string): Map<string, Commentaire[]> {
  const index = new Map<string, Commentaire[]>();
  for (const c of revue.commentaires) {
    if (c.comparaison !== comparaison) continue;
    const cle = `${c.cle}|${c.colonne ?? ""}`;
    index.set(cle, [...(index.get(cle) ?? []), c]);
  }
  for (const liste of index.values()) liste.sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  return index;
}

/** Éléments de la version affichée, dans l'ordre du tableau ; statut et commentaire courant (saisi sous le principal actuel pour cette version) comme `statutDe`. */
export function elementsDe(chargee: ComparaisonChargee, version: string, revue: Revue): Element[] {
  const comparee = chargee.versions.find((v) => v.ref.id === version);
  if (!comparee) throw new Error(`Volet : version « ${version} » absente de la comparaison de ${chargee.comparaison.tableau}.`);
  const nommer = (cle: string) => nomDeLigne(chargee, version, cle);
  const index = indexCommentaires(revue, chargee.comparaison.id);
  const courant = (cle: string, colonne: string | null) => (index.get(`${cle}|${colonne ?? ""}`) ?? []).find((c) => c.periode === revue.principal.id && c.version === version) ?? null;
  const elements: Element[] = [];
  const ajouter = (e: Omit<Element, "ordre" | "recherche">) => elements.push({ ...e, ordre: elements.length, recherche: sansAccents([e.ligne, e.colonne, e.ecart?.avant, e.ecart?.apres, e.ecart?.libelle, e.message, e.commentaire?.texte].filter(Boolean).join(" ")) });
  const lignes = comparee.resultat.lignes;
  for (const l of lignes) {
    for (const ecart of l.ecarts) {
      if (!ecart) continue;
      const commentaire = courant(ecart.cle, ecart.colonne);
      ajouter({ id: `e|${ecart.cle}|${ecart.colonne}`, sorte: "ecart", cle: ecart.cle, colonne: ecart.colonne, ligne: nommer(l.cle), ecart, message: null, commentaire, statut: commentaire?.statut ?? "aJustifier", suivi: commentaire?.suivi ?? false, significatif: ecart.significatif, sousPrecision: ecart.libelle.startsWith("< ") });
    }
  }
  for (const sorte of ["ajoutee", "supprimee"] as const) {
    for (const l of lignes.filter((x) => x.etat === sorte)) {
      const commentaire = courant(l.cle, null);
      ajouter({ id: `l|${l.cle}`, sorte, cle: l.cle, colonne: null, ligne: nommer(l.cle), ecart: null, message: null, commentaire, statut: commentaire?.statut ?? "aJustifier", suivi: commentaire?.suivi ?? false, significatif: true, sousPrecision: false });
    }
  }
  // Commentaires posés sur une ligne commune (marge de la grille) : la ligne n'est pas un écart, son commentaire se liste quand même.
  for (const l of lignes.filter((x) => x.etat === "commune" || x.etat === "nonRapprochee")) {
    const commentaire = courant(l.cle, null);
    if (commentaire) ajouter({ id: `c|${l.cle}`, sorte: "ligne", cle: l.cle, colonne: null, ligne: nommer(l.cle), ecart: null, message: null, commentaire, statut: commentaire.statut, suivi: commentaire.suivi, significatif: false, sousPrecision: false });
  }
  comparee.resultat.avertissements.forEach((a, i) => {
    ajouter({ id: `a|${i}`, sorte: "avertissement", cle: a.cle, colonne: a.colonne, ligne: a.cle !== null ? nommer(a.cle) : "", ecart: null, message: a.message, commentaire: null, statut: null, suivi: false, significatif: true, sousPrecision: false });
  });
  return elements;
}

type Dimension = "statut" | "suivi" | "lecture" | "significatif" | "colonne" | "cause" | "texte";

const DIMENSIONS: Dimension[] = ["statut", "suivi", "lecture", "significatif", "colonne", "cause", "texte"];

const retenu: Record<Dimension, (e: Element, f: Filtres) => boolean> = {
  // Écarts de la jauge (significatifs, lignes ajoutées et supprimées) et commentaires de lignes communes, comptés de même par les puces.
  statut: (e, f) => !f.statuts.length || (e.statut !== null && (e.significatif || e.sorte === "ligne") && f.statuts.includes(e.statut)),
  suivi: (e, f) => !f.suivis || (e.statut !== null && (e.significatif || e.sorte === "ligne") && e.suivi),
  lecture: (e, f) => !f.lectures.length || (e.ecart !== null && f.lectures.includes(e.ecart.lecture)),
  // Un commentaire de ligne n'est pas un écart : « Masquer les écarts non significatifs » le laisse.
  significatif: (e, f) => !f.significatifs || e.significatif || e.sorte === "ligne",
  colonne: (e, f) => !f.colonnes.length || (e.colonne !== null && f.colonnes.includes(e.colonne)),
  cause: (e, f) => !f.causes.length || (e.statut !== null && f.causes.includes(e.commentaire?.cause ?? "aucune")),
  texte: (e, f) => !f.texte.trim() || e.recherche.includes(sansAccents(f.texte.trim())),
};

/** Retenu par tous les filtres, sauf `sauf` : le compte d'une valeur de filtre se fait avec les autres filtres posés. */
const passe = (e: Element, f: Filtres, sauf: Dimension | null = null) => (f.sousPrecision || !e.sousPrecision) && DIMENSIONS.every((d) => d === sauf || retenu[d](e, f));

export const filtrer = (elements: Element[], filtres: Filtres): Element[] => elements.filter((e) => passe(e, filtres));

/** Comptes des filtres du menu, les autres filtres posés ; ceux des statuts viennent de `avancement`. */
/** `nonSignificatifs` et `sousPrecision` : écarts que chaque bascule du seuil masque ou montre, les autres filtres posés. */
export interface Comptes { lecture: Record<string, number>; colonne: Record<string, number>; cause: Record<string, number>; significatifs: number; nonSignificatifs: number; sousPrecision: number }

export function compter(elements: Element[], f: Filtres): Comptes {
  const comptes: Comptes = { lecture: {}, colonne: {}, cause: {}, significatifs: 0, nonSignificatifs: 0, sousPrecision: 0 };
  const avecPrecision = { ...f, sousPrecision: true };
  const plus = (table: Record<string, number>, cle: string) => { table[cle] = (table[cle] ?? 0) + 1; };
  for (const e of elements) {
    if (e.sousPrecision && passe(e, avecPrecision)) comptes.sousPrecision++;
    if (passe(e, f, "lecture") && e.ecart) plus(comptes.lecture, e.ecart.lecture);
    if (passe(e, f, "colonne") && e.colonne) plus(comptes.colonne, e.colonne);
    if (passe(e, f, "cause") && e.statut) plus(comptes.cause, e.commentaire?.cause ?? "aucune");
    if (passe(e, f, "significatif") && e.significatif) comptes.significatifs++;
    if (passe(e, f, "significatif") && e.sorte === "ecart" && !e.significatif) comptes.nonSignificatifs++;
  }
  return comptes;
}

const grandeur = (e: Element, tri: Tri): number | null => (tri === "absolu" ? e.ecart?.delta ?? null : tri === "relatif" ? e.ecart?.relatif ?? null : null);

/** Ordre du tableau, ou plus grand écart d'abord (valeur absolue) ; les éléments sans grandeur suivent, dans l'ordre du tableau. */
function trier(elements: Element[], tri: Tri): Element[] {
  if (tri === "tableau") return elements;
  return [...elements].sort((a, b) => {
    const ga = grandeur(a, tri), gb = grandeur(b, tri);
    if (ga === null || gb === null) return ga === null && gb === null ? a.ordre - b.ordre : ga === null ? 1 : -1;
    return Math.abs(gb) - Math.abs(ga) || a.ordre - b.ordre;
  });
}

const LIBELLES_SORTE: Record<Exclude<Sorte, "ecart">, string> = { ajoutee: "Lignes ajoutées", supprimee: "Lignes supprimées", ligne: "Commentaires de ligne", avertissement: "Avertissements" };
/** Groupe d'un élément : clé, libellé, rang du groupe ; les statuts dans l'ordre de `STATUTS`. */
function groupeDe(e: Element, groupement: Exclude<Groupement, "aucun">, colonnes: string[]): [string, string, number] {
  if (e.sorte !== "ecart" && (groupement === "colonne" || e.sorte === "avertissement")) return [e.sorte, LIBELLES_SORTE[e.sorte], 1e6 + ["ajoutee", "supprimee", "ligne", "avertissement"].indexOf(e.sorte)];
  if (groupement === "colonne") return [`c|${e.colonne}`, e.colonne ?? "", colonnes.indexOf(e.colonne ?? "")];
  if (groupement === "ligne") return [`l|${e.cle}`, e.ligne, e.ordre];
  const rang = STATUTS.findIndex((s) => s.statut === (e.statut ?? "aJustifier"));
  return [`s|${STATUTS[rang].statut}`, STATUTS[rang].libelle, rang];
}

/** Rangées affichées : têtes de groupe repliables et éléments triés ; un groupe replié ne montre que sa tête. */
export function ranger(elements: Element[], groupement: Groupement, tri: Tri, replies: ReadonlySet<string>, colonnes: string[]): Rangee[] {
  const tries = trier(elements, tri);
  if (groupement === "aucun") return tries.map((element) => ({ sorte: "element", element }));
  const groupes = new Map<string, { libelle: string; rang: number; elements: Element[] }>();
  for (const e of tries) {
    const [cle, libelle, rang] = groupeDe(e, groupement, colonnes);
    const groupe = groupes.get(cle) ?? { libelle, rang, elements: [] };
    groupe.rang = Math.min(groupe.rang, rang);
    groupe.elements.push(e);
    groupes.set(cle, groupe);
  }
  return [...groupes.entries()].sort((a, b) => a[1].rang - b[1].rang).flatMap(([id, g], i): Rangee[] => [{ sorte: "tete", id, libelle: g.libelle, compte: g.elements.length, aJustifier: g.elements.filter((e) => e.statut === "aJustifier" && e.significatif).length, replie: replies.has(id), premiere: i === 0 }, ...(replies.has(id) ? [] : g.elements.map((element): Rangee => ({ sorte: "element", element })))]);
}

/** Identifiants des groupes que forme un regroupement : « Tout replier » les replie tous. */
export function groupesDe(elements: Element[], groupement: Groupement, colonnes: string[]): string[] {
  return groupement === "aucun" ? [] : [...new Set(elements.map((e) => groupeDe(e, groupement, colonnes)[0]))];
}

export interface Etape { libelle: string; texte: string; principale: boolean }

/** Historique d'une cellule : sa valeur dans chaque version, de la plus ancienne à la principale ; pour une ligne, sa présence. */
export function historique(chargee: ComparaisonChargee, cle: string, colonne: string | null, principal: string): Etape[] {
  const j = colonne === null ? -1 : chargee.principale.colonnes.findIndex((c) => c.nom === colonne);
  const lire = (cellules: ({ texte: string } | null)[] | undefined) => (cellules === undefined ? "Absente" : j < 0 ? "Présente" : cellules[j]?.texte ?? "");
  const anciennes = [...chargee.versions].reverse().map((v): Etape => {
    const l = v.resultat.lignes.find((x) => x.cle === cle);
    return { libelle: v.ref.libelle, texte: lire(l && l.comparee !== null ? l.avant : undefined), principale: false };
  });
  const rang = chargee.versions.map((v) => v.resultat.lignes.find((x) => x.cle === cle)?.principale).find((r) => r !== null && r !== undefined);
  return [...anciennes, { libelle: principal, texte: lire(rang === undefined ? undefined : chargee.principale.lignes[rang].cellules), principale: true }];
}

export type Maj = Partial<Pick<SaisieCommentaire, "texte" | "cause" | "suivi" | "accepte">>;

/** Ancre d'un élément, valeurs affichées comprises : ce que prennent `accepter` et `marquerSuivi`. */
export function ancreDe(e: Element, comparaison: string, version: string): AncreCommentaire {
  if (e.cle === null || e.statut === null) throw new Error(`Volet : un avertissement ne se commente pas (« ${e.message} »).`);
  return { comparaison, cle: e.cle, colonne: e.colonne, version, avant: e.ecart?.avant ?? null, apres: e.ecart?.apres ?? null, ecart: e.ecart?.libelle ?? (e.sorte === "ligne" ? e.commentaire?.ecart ?? null : e.sorte === "ajoutee" ? "Ligne ajoutée" : "Ligne supprimée") };
}

/** Saisie d'un élément ; `maj` remplace texte, cause, drapeau ou coche du commentaire courant. Drapeau et coche non donnés : l'état garde ceux posés ; la justification suit le texte et la coche. */
export function saisieDe(e: Element, comparaison: string, version: string, maj: Maj): SaisieCommentaire {
  return { ...ancreDe(e, comparaison, version), texte: maj.texte ?? e.commentaire?.texte ?? "", cause: maj.cause !== undefined ? maj.cause : e.commentaire?.cause ?? null, suivi: maj.suivi, accepte: maj.accepte };
}
