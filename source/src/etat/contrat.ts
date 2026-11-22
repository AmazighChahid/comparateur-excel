// Contrat de l'état de la session, lu par les écrans et par les lots d'écran (grille, volet, synthèse, présentation, commandes).
import type { Cause, Comparaison, Dossier, EntreeDossier, ResultatComparaison, Revue, TableauLu, VersionRef } from "../types";

export interface Cible { cle: string; colonne: string | null }

/** Ce qu'une page figée embarque : la revue et les tableaux déjà lus, par `cleTableau`. */
export interface Instantane { revue: Revue; tableaux: Record<string, TableauLu> }

/** Clé d'un tableau lu : classeur (nom dans le dossier) et nom du tableau ; ni l'un ni l'autre ne peut porter « : ». */
export const cleTableau = (classeur: string, tableau: string): string => `${classeur}:${tableau}`;

export interface Session {
  dossier: Dossier | null;
  entrees: EntreeDossier[];
  revue: Revue | null;
  ecran: "accueil" | "montage" | "revue";
  vue: "tableau" | "synthese";
  presentation: boolean;
  /** Identifiants de la comparaison et de la version comparée affichées. */
  comparaison: string | null; version: string | null;
  /** Cellule ou ligne à atteindre et à mettre en lumière ; `colonne` null = la ligne. */
  cible: Cible | null;
  enregistrement: "propre" | "brouillon" | "enCours" | "refuse";
  lectureSeule: boolean;
  auteur: string;
  peutAnnuler: boolean; peutRetablir: boolean;
  palette: boolean;
}

/** Comparaison affichée, avec ses tableaux et ses résultats pour chaque version comparée, la plus proche d'abord. */
export interface ComparaisonChargee { comparaison: Comparaison; principale: TableauLu; versions: { ref: VersionRef; tableau: TableauLu; resultat: ResultatComparaison }[] }

/** Ancre d'un commentaire : comparaison, clé, colonne, version comparée (null = cellule sans écart), et les valeurs affichées. */
export interface AncreCommentaire { comparaison: string; cle: string; colonne: string | null; version: string | null; avant: string | null; apres: string | null; ecart: string | null }

/** Saisie d'un commentaire : son ancre et ce que l'utilisateur pose. La justification se déduit : justifié si le texte n'est pas vide ou si l'écart est accepté. `suivi` et `accepte` absents : ceux déjà posés, faux sinon. */
export interface SaisieCommentaire extends AncreCommentaire { texte: string; cause: Cause | null; suivi?: boolean; accepte?: boolean }

export interface Actions {
  /** Toute modification de la revue passe par ici : brouillon gardé, résultats recalculés si le rapprochement ou les réglages changent. */
  modifierRevue(maj: (revue: Revue) => Revue): void;
  modifierComparaison(id: string, maj: (comparaison: Comparaison) => Comparaison): void;
  /** Crée ou met à jour le commentaire courant de l'ancre pour cette version ; auteur, date, période et libellés sont posés ici. */
  commenter(saisie: SaisieCommentaire): void;
  /** Même règle que `commenter` pour plusieurs ancres à la fois : un seul pas d'annulation et un seul brouillon pour tout le lot ; une liste vide ne change rien. */
  commenterEnLot(saisies: SaisieCommentaire[]): void;
  /** Bascule la coche « Accepter » de l'ancre : accepté dans l'état, justifié sans texte ; second clic, l'acceptation est levée. Un pas d'annulation. */
  accepter(ancre: AncreCommentaire): void;
  /** Bascule le drapeau « à suivre » de l'ancre, indépendant de la justification. Un pas d'annulation. */
  marquerSuivi(ancre: AncreCommentaire): void;
  retirerCommentaire(id: string): void;
  afficher(comparaison: string, version?: string): void;
  choisirVersion(version: string): void;
  choisirVue(vue: "tableau" | "synthese"): void;
  viser(cible: Cible | null): void;
  presenter(actif: boolean): void;
  ouvrirPalette(ouverte: boolean): void;
  annuler(): void;
  retablir(): void;
  /** Retour à l'accueil ; la revue en brouillon reste gardée. */
  fermerRevue(): void;
  enregistrer(): Promise<void>;
  /** Rend l'instantané de la revue ouverte : page figée. */
  instantane(): Instantane;
}
