// Déroulé de la présentation : l'ouverture, les pages de synthèse choisies, puis un pas par écart retenu (filtres de la grille, écarts présentés, lignes, lecture), par ligne ou par colonne, tableau après tableau ; bilan et comptes de l'ouverture.
import { avancement, nomDeLigne, type Avancement, type ComparaisonChargee } from "../etat";
import { fil } from "../revue";
// Modules purs de la grille importés directement : son index charge les composants et leurs feuilles de style, que vitest ne lit pas sous Node.
import { clesFiltrees } from "../grille/donnees";
import { libelleRegle } from "../grille/tableau/regles";
import type { CelluleLue, Commentaire, Ecart, Lecture, LigneComparee, Revue } from "../types";

export type Retenus = "commentes" | "significatifs" | "tous";
export const RETENUS: Retenus[] = ["commentes", "significatifs", "tous"];
export const LIBELLES_RETENUS: Record<Retenus, string> = { commentes: "Commentés", significatifs: "Significatifs", tous: "Tous" };

/** Sorte de ligne d'un pas : « modifiées » couvre les écarts de cellule et les commentaires de ligne d'une ligne commune. */
export type SorteLigne = "modifiees" | "ajoutees" | "supprimees";
export const SORTES: SorteLigne[] = ["modifiees", "ajoutees", "supprimees"];
export const LIBELLES_SORTES: Record<SorteLigne, string> = { modifiees: "Modifiées", ajoutees: "Ajoutées", supprimees: "Supprimées" };
export const LECTURES: Lecture[] = ["favorable", "defavorable", "neutre"];
export const LIBELLES_LECTURES: Record<Lecture, string> = { favorable: "Favorables", defavorable: "Défavorables", neutre: "Neutres" };
export type Ordre = "ligne" | "colonne";
export const ORDRES: Ordre[] = ["ligne", "colonne"];
export const LIBELLES_ORDRES: Record<Ordre, string> = { ligne: "Par ligne", colonne: "Par colonne" };

/** Choix de la présentation ; `lignes` et `lectures` vides : toutes. */
export interface Choix { retenus: Retenus; lignes: SorteLigne[]; lectures: Lecture[]; ordre: Ordre }

/** Pas d'un écart de cellule (`ecart`), ou d'une ligne (`ligne`, colonne null) : ajoutée, supprimée, ou commune portant un commentaire de ligne. */
export interface PasEcart {
  sorte: "ecart" | "ligne"; id: string;
  comparaison: string; tableau: string; version: string; libelleVersion: string;
  cle: string; colonne: string | null; etat: LigneComparee["etat"]; ecart: Ecart | null;
  /** Nom de la ligne (`nomDeLigne` de l'état) ; désignation : premier texte voisin. */
  nom: string; designation: string | null;
  /** Pas d'une ligne : ses premières valeurs renseignées. */
  valeurs: { colonne: string; texte: string }[];
  commentaire: Commentaire | undefined;
}
export type Pas = { sorte: "ouverture"; id: "ouverture" } | { sorte: "synthese"; id: string; page: string; nom: string } | PasEcart;

/** Bilan d'un tableau pour l'ouverture : justification (`avancement` de l'état : cellules significatives et lignes), lignes ajoutées et supprimées, filtres de colonne de la grille repris (« Fin prévue : Ce mois »). */
export interface BilanTableau { tableau: string; libelleVersion: string; avancement: Avancement; ajoutees: number; supprimees: number; filtres: string[] }

/** Comptes de l'ouverture, chacun sous les autres choix : `retenus` par choix des écarts, `lignes` le choix Lignes ignoré, `lectures` le choix Lecture ignoré. */
export interface Comptes { retenus: Record<Retenus, number>; lignes: Record<SorteLigne, number>; lectures: Record<Lecture, number> }

export interface Deroule { pas: Pas[]; bilans: BilanTableau[]; comptes: Comptes }

const NUMERIQUES = new Set(["nombre", "taux", "date", "heure", "duree"]);

/** Commentaire courant d'une ancre pour la version : le plus récent (`fil` trie du plus récent au plus ancien) saisi sous le principal actuel, règle de `statutDe`. */
const courantDe = (revue: Revue, comparaison: string, version: string, cle: string, colonne: string | null) => fil(revue, comparaison, cle, colonne).find((c) => c.periode === revue.principal.id && c.version === version);

/** Par colonne : écarts de cellule colonne après colonne (ordre de la principale), de haut en bas, puis lignes ajoutées, supprimées, communes commentées. */
function parColonne(pas: PasEcart[], colonnes: string[]): PasEcart[] {
  const rang = (p: PasEcart) => colonnes.indexOf(p.colonne ?? "");
  const deLigne = (etat: LigneComparee["etat"]) => pas.filter((p) => p.sorte === "ligne" && p.etat === etat);
  return [...pas.filter((p) => p.sorte === "ecart").sort((a, b) => rang(a) - rang(b)), ...deLigne("ajoutee"), ...deLigne("supprimee"), ...deLigne("commune")];
}

/** Filtres de colonne de l'affichage, dans l'ordre des colonnes : règle en clair, ou nombre de valeurs retenues. */
function filtresDe(chargee: ComparaisonChargee): string[] {
  const { filtres = {}, regles = {} } = chargee.comparaison.affichage;
  return chargee.principale.colonnes.flatMap((c) => (regles[c.nom] ? [`${c.nom} : ${libelleRegle(regles[c.nom], chargee.comparaison.reglages[c.nom]?.type === "taux")}`] : filtres[c.nom] ? [`${c.nom} : ${filtres[c.nom].length} valeur${filtres[c.nom].length > 1 ? "s" : ""}`] : []));
}

/** Liste où la valeur est ajoutée, ou retirée si elle y est. */
export const basculer = <T,>(liste: T[], valeur: T): T[] => (liste.includes(valeur) ? liste.filter((v) => v !== valeur) : [...liste, valeur]);

/** Pas de chaque comparaison face à la version voulue (la première de la comparaison si elle ne l'a pas), lignes retenues par les filtres de colonne de la grille seules, dans l'ordre voulu. */
function ecartsDe(revue: Revue, chargee: ComparaisonChargee, versionVoulue: string | null, ordre: Ordre): { pas: PasEcart[]; bilan: BilanTableau } | null {
  const comparee = chargee.versions.find((v) => v.ref.id === versionVoulue) ?? chargee.versions[0];
  if (!comparee) return null;
  const { comparaison, principale } = chargee;
  const pivot = comparaison.pivot.map((nom) => principale.colonnes.findIndex((c) => c.nom === nom));
  const cellulesDe = (l: LigneComparee): (CelluleLue | null)[] => (l.principale !== null ? principale.lignes[l.principale].cellules : l.avant);
  const base = { comparaison: comparaison.id, tableau: comparaison.tableau, version: comparee.ref.id, libelleVersion: comparee.ref.libelle };
  // Filtres de lignes et lecture retenue de la grille ne s'appliquent pas : seuls ses filtres de colonne et ses segments.
  const gardees = clesFiltrees(chargee, comparee, comparaison.affichage);
  const pas = comparee.resultat.lignes.flatMap((ligne): PasEcart[] => {
    if (gardees && !gardees.has(ligne.cle)) return [];
    const cellules = cellulesDe(ligne);
    const nom = nomDeLigne(chargee, comparee.ref.id, ligne.cle);
    // La désignation est le premier texte renseigné hors pivot parmi les quatre premières colonnes.
    const designation = cellules.slice(0, 4).find((c, j) => c && !pivot.includes(j) && c.nature === "texte" && c.texte)?.texte ?? null;
    const commun = { ...base, cle: ligne.cle, etat: ligne.etat, nom, designation };
    const commentaireDeLigne = courantDe(revue, comparaison.id, comparee.ref.id, ligne.cle, null);
    const valeurs = () => principale.colonnes.flatMap((c, j) => (cellules[j] && !pivot.includes(j) && NUMERIQUES.has(cellules[j].nature) && cellules[j].texte ? [{ colonne: c.nom, texte: cellules[j].texte }] : [])).slice(0, 3);
    const pasDeLigne: PasEcart = { ...commun, sorte: "ligne", id: `${comparaison.id}|${ligne.cle}|`, colonne: null, ecart: null, valeurs: [], commentaire: commentaireDeLigne };
    if (ligne.etat === "ajoutee" || ligne.etat === "supprimee") return [{ ...pasDeLigne, valeurs: valeurs() }];
    // Ligne non rapprochée : jamais présentée.
    if (ligne.etat !== "commune") return [];
    // Une ligne commune n'est un pas que si elle porte un commentaire de ligne : il passe avant les écarts de ses cellules.
    const ecarts = ligne.ecarts.flatMap((e): PasEcart[] => (e ? [{ ...commun, sorte: "ecart", id: `${comparaison.id}|${ligne.cle}|${e.colonne}`, colonne: e.colonne, ecart: e, valeurs: [], commentaire: courantDe(revue, comparaison.id, comparee.ref.id, ligne.cle, e.colonne) }] : []));
    return commentaireDeLigne ? [{ ...pasDeLigne, valeurs: valeurs() }, ...ecarts] : ecarts;
  });
  const { bilan } = comparee.resultat;
  return { pas: ordre === "colonne" ? parColonne(pas, principale.colonnes.map((c) => c.nom)) : pas, bilan: { tableau: comparaison.tableau, libelleVersion: comparee.ref.libelle, avancement: avancement(revue, chargee, comparee.ref.id), ajoutees: bilan.ajoutees, supprimees: bilan.supprimees, filtres: filtresDe(chargee) } };
}

/** Une ligne ajoutée ou supprimée compte comme un écart significatif ; une ligne commune commentée n'est pas un écart. */
const significatif = (p: PasEcart): boolean => (p.sorte === "ligne" && p.etat !== "commune") || p.ecart?.significatif === true;
const commente = (p: PasEcart): boolean => !!p.commentaire?.texte.trim();
const FILTRES: Record<Retenus, (p: PasEcart) => boolean> = { commentes: commente, significatifs: significatif, tous: () => true };
const sorteDe = (p: PasEcart): SorteLigne => (p.etat === "ajoutee" ? "ajoutees" : p.etat === "supprimee" ? "supprimees" : "modifiees");
const parLignes = (lignes: SorteLigne[]) => (p: PasEcart) => !lignes.length || lignes.includes(sorteDe(p));
// La lecture porte sur les écarts de cellule : un pas de ligne passe.
const parLectures = (lectures: Lecture[]) => (p: PasEcart) => !lectures.length || !p.ecart || lectures.includes(p.ecart.lecture);

/** Déroulé de la revue face à la version voulue : ouverture, pages de synthèse garnies si demandées, écarts retenus par les filtres de la grille puis par les choix. */
export function deroule(revue: Revue, chargees: ComparaisonChargee[], versionVoulue: string | null, choix: Choix, avecPages: boolean): Deroule {
  const parTableau = chargees.flatMap((c) => ecartsDe(revue, c, versionVoulue, choix.ordre) ?? []);
  const tous = parTableau.flatMap((t) => t.pas);
  const { retenus, lignes, lectures } = choix;
  const garder = (...regles: ((p: PasEcart) => boolean)[]) => tous.filter((p) => regles.every((r) => r(p)));
  // Une page sans widget n'est jamais un pas : rien à montrer à l'assistance.
  const pages: Pas[] = avecPages ? revue.pages.filter((p) => p.widgets.length > 0).map((p) => ({ sorte: "synthese", id: `page|${p.id}`, page: p.id, nom: p.nom })) : [];
  const sansLignes = garder(FILTRES[retenus], parLectures(lectures)), sansLectures = garder(FILTRES[retenus], parLignes(lignes));
  return {
    pas: [{ sorte: "ouverture", id: "ouverture" }, ...pages, ...garder(FILTRES[retenus], parLignes(lignes), parLectures(lectures))],
    bilans: parTableau.map((t) => t.bilan),
    comptes: {
      retenus: { commentes: garder(commente, parLignes(lignes), parLectures(lectures)).length, significatifs: garder(significatif, parLignes(lignes), parLectures(lectures)).length, tous: garder(parLignes(lignes), parLectures(lectures)).length },
      lignes: { modifiees: sansLignes.filter((p) => sorteDe(p) === "modifiees").length, ajoutees: sansLignes.filter((p) => sorteDe(p) === "ajoutees").length, supprimees: sansLignes.filter((p) => sorteDe(p) === "supprimees").length },
      lectures: { favorable: sansLectures.filter((p) => p.ecart?.lecture === "favorable").length, defavorable: sansLectures.filter((p) => p.ecart?.lecture === "defavorable").length, neutre: sansLectures.filter((p) => p.ecart?.lecture === "neutre").length },
    },
  };
}
