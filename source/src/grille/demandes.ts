// Demandes faites à la grille hors de ses gestes (palette de commandes) : réglages d'une colonne, outil d'annotation, niveau du plan, filtres de lignes, couleurs, vue ; prises par la grille dès qu'elle est montée.
import { useSyncExternalStore } from "react";

type SorteAnnotation = "texte" | "rectangle" | "ellipse" | "fleche";

/** Valeur en attente, ses abonnés, et le crochet qui la lit et la retire une fois servie. */
function demande<T>() {
  let valeur: T | null = null;
  const abonnes = new Set<() => void>();
  const prevenir = () => abonnes.forEach((rappel) => rappel());
  const poser = (v: T | null) => {
    valeur = v;
    prevenir();
  };
  const abonner = (rappel: () => void) => {
    abonnes.add(rappel);
    return () => { abonnes.delete(rappel); };
  };
  const useDemande = (): [T | null, () => void] => [useSyncExternalStore(abonner, () => valeur), () => poser(null)];
  return { poser, useDemande };
}

const colonne = demande<string>();
const outil = demande<SorteAnnotation>();
const plan = demande<number>();

/** Ouvre les réglages de cette colonne dans la grille de la comparaison affichée ; vue Synthèse : à l'arrivée sur la vue Tableau. */
export const reglerColonne = (nom: string): void => colonne.poser(nom);
/** Choisit un outil d'annotation de la grille (comme T, R, E, F) ; vue Synthèse : à l'arrivée sur la vue Tableau. */
export const annoter = (sorte: SorteAnnotation): void => outil.poser(sorte);
/** Affiche un niveau du plan des lignes du tableau affiché (1 = synthèse seule), comme les boutons 1, 2, 3 de la carte « Affichage » ; vue Synthèse : à l'arrivée sur la vue Tableau. */
export function afficherNiveau(niveau: number): void {
  plan.poser(niveau);
}

/** Colonne demandée en attente, et la fonction qui la retire une fois ses réglages ouverts. */
export const useColonneDemandee = colonne.useDemande;
/** Outil d'annotation demandé en attente, et la fonction qui le retire une fois choisi. */
export const useOutilDemande = outil.useDemande;
/** Niveau du plan demandé en attente, et la fonction qui le retire une fois affiché. */
export const useNiveauDemande = plan.useDemande;

type FiltreLignes = "modifiees" | "ajoutees" | "supprimees" | "nonRapprochees";
const filtresLignes = demande<readonly FiltreLignes[]>();
const couleurs = demande<boolean>();
const vue = demande<"lisible" | "fidele">();

/** Pose les filtres de lignes du tableau affiché (combinés ; liste vide : toutes les lignes), comme « Affichage » ou Maj+M, Maj+A, Maj+S, Maj+N, Maj+X. */
export function filtrerLignes(filtres: readonly FiltreLignes[]): void {
  filtresLignes.poser(filtres);
}
/** Affiche ou coupe les couleurs des écarts (Maj+C). */
export function afficherCouleurs(actives: boolean): void {
  couleurs.poser(actives);
}
/** Choisit la vue de la grille : lisible (par défaut) ou fidèle à Excel (Maj+V bascule). */
export function choisirVueGrille(choix: "lisible" | "fidele"): void {
  vue.poser(choix);
}
export const useFiltresDemandes = filtresLignes.useDemande;
export const useCouleursDemandees = couleurs.useDemande;
export const useVueDemandee = vue.useDemande;

/** Cellule active de la grille montée, dans la comparaison et la version qu'elle affiche. */
export interface CelluleActive { comparaison: string; version: string; cle: string; colonne: string }
let lireActive: (() => CelluleActive | null) | null = null;
/** Cellule active de la grille (palette : « Accepter », « À suivre ») ; null sans grille montée ou sans cellule active. */
export const celluleActive = (): CelluleActive | null => lireActive?.() ?? null;
/** Pose le lecteur de la cellule active de la grille montée ; rend le retrait. */
export function poserLecteurActive(lecteur: () => CelluleActive | null): () => void {
  lireActive = lecteur;
  return () => {
    if (lireActive === lecteur) lireActive = null;
  };
}
