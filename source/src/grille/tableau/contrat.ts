// Contrat du tableau façon Excel : lignes affichées, positions, décor, menus, propriétés et poignée.
import type { ReactNode } from "react";
import type { CelluleLue, ColonneLue, ReglageColonne, TableauLu } from "../../types";
import type { NomIcone } from "../../ui";
import type { VueTableur } from "./vue";

/** Ligne affichée : ligne de données de la principale, ou ligne reprise de la comparée (supprimée). `cellules` suit les colonnes du tableau ; null = pas de cellule. */
export interface LigneAffichee { cle: string; numero: number | null; hauteur: number; niveau: number; masquee: boolean; ton: "normale" | "ajoutee" | "supprimee" | "nonRapprochee"; cellules: (CelluleLue | null)[] }
export interface Position { cle: string; colonne: string }
/** Ce que l'appelant superpose à une cellule : classe CSS et contenu posé dans son coin. */
export interface Decor { classe?: string; marqueur?: ReactNode }
export type CibleMenu = { sorte: "cellule"; position: Position } | { sorte: "entete"; colonne: string } | { sorte: "ligne"; cle: string };
export interface Rectangle { x: number; y: number; largeur: number; hauteur: number }
export interface EntreeTableur { libelle: string; icone?: NomIcone; raccourci?: string; coche?: boolean; action(): void }
/** Statistiques d'une sélection de plusieurs cellules : remplies, nombres, somme, format des nombres. */
export interface StatsSelection { remplies: number; nombres: number; somme: number; format: string | null }
/** État du tableau pour une barre posée par l'appelant : lignes affichées sur les lignes reçues, filtres et tri, statistiques de la sélection (null pour une seule cellule), écarts de rendu avec Excel. */
export interface EtatTableau { affichees: number; total: number; filtres: number; tri: { colonne: string; sens: "croissant" | "decroissant" } | null; stats: StatsSelection | null; avertissements: string[]; colonneChoisie: string | null }

export interface ProprietesTableau {
  tableau: TableauLu;
  lignes: LigneAffichee[];
  zoom: number;
  /** Vue fidèle : feuille sur fond blanc, couleurs d'Excel telles quelles. */
  fidele: boolean;
  /** Alignements de colonnes choisis par l'utilisateur (vue lisible) ; une colonne absente suit son contenu. `surAlignement` : choix fait au menu d'en-tête (null = revenir à l'alignement selon le contenu). */
  alignements?: Record<string, "gauche" | "centre" | "droite">;
  surAlignement?(colonne: string, aligne: "gauche" | "centre" | "droite" | null): void;
  /** Groupes repliés ; null = état du classeur. */
  groupes: { lignes: number[]; colonnes: string[] } | null;
  surGroupes(groupes: { lignes: number[]; colonnes: string[] }): void;
  /** Colonnes toujours figées à gauche, en plus du volet d'Excel (le pivot). */
  figees?: string[];
  /** Vue de tableur gardée par l'appelant (tri, filtres, règles, colonnes masquées) ; absente, le tableau la garde le temps de la session. */
  vue?: VueTableur;
  /** Réglages des colonnes : le type choisit les filtres de l'en-tête (dates, numériques, textuels), l'ordre range les catégories ; colonne absente : filtres textuels. */
  reglages?: Record<string, ReglageColonne>;
  /** Segments : colonnes qui en ont un, et l'ajout proposé au pied de la fenêtre de filtre des autres. */
  segments?: { poses: string[]; ajouter(colonne: string): void };
  /** Vue rendue après chaque geste, une seule par geste ; lue seulement avec `vue`. */
  surVue?(vue: VueTableur): void;
  recherche?: string;
  /** Résultats de la recherche à chaque changement : nombre et rang courant (0 sans résultat). */
  surRecherche?(resultat: { total: number; rang: number }): void;
  decor?(ligne: LigneAffichee, colonne: ColonneLue): Decor | null;
  decorEntete?(colonne: ColonneLue): ReactNode;
  /** Contenu posé dans la case du numéro de la ligne (marge) : marque d'une ligne ajoutée ou supprimée, bouton de sa carte. */
  decorLigne?(ligne: LigneAffichee): ReactNode;
  surSurvol?(position: Position | null, element: HTMLElement | null): void;
  /** Clic ou Entrée sur une cellule. */
  surActivation?(position: Position, element: HTMLElement): void;
  /** Clic droit : l'appelant ouvre son menu ; les entrées de tableur (trier, filtrer, copier) restent offertes par `entreesDeTableur`. Sans lui, le tableau ouvre le menu de ces entrées. */
  surMenu?(cible: CibleMenu, x: number, y: number): void;
  surSelection?(positions: Position[]): void;
  /** Calque posé au-dessus des cellules, dans le repère du contenu qui défile (annotations) ; `rectangleDe` se calcule depuis le modèle, ligne affichée ou non, et rend null pour une cellule filtrée ou repliée. */
  calque?(rectangleDe: (position: Position) => Rectangle | null): ReactNode;
  /** Barre d'état rendue par l'appelant (pied de l'écran) ; absente, le tableau montre la sienne sous les cellules. */
  etat?(etat: EtatTableau): ReactNode;
}

export interface PoigneeTableau {
  /** Fait défiler jusqu'à la cellule, ouvre ses groupes s'ils sont repliés, puis la fait pulser. */
  atteindre(position: Position): void;
  elementDe(position: Position): HTMLElement | null;
  /** Résultats de la recherche : nombre, rang courant, suivant et précédent. */
  recherche: { total: number; rang: number; suivant(): void; precedent(): void };
  /** Entrées de menu du tableur pour une cible : tri, filtre, copie, masquage, largeur. */
  entreesDeTableur(cible: CibleMenu): EntreeTableur[];
  /** Cellule active (encadrée), ou null. */
  active(): Position | null;
  /** Affiche un niveau du plan des lignes ou des colonnes (1 = synthèse seule), par `surGroupes`. */
  afficherNiveau(niveau: number, sens?: "lignes" | "colonnes"): void;
}
