// Apparence d'une cellule au zoom donné, une classe CSS par apparence distincte. Vue lisible : table de données de l'outil (une police, alignement selon le contenu, rien d'Excel). Vue fidèle : le classeur (MFC, fond, bande, police, alignement, bordures), sans quadrillage.
import type { Bordure, CelluleLue, TableauLu } from "../../types";

/** Réglages communs aux cellules d'un rendu ; `lisible` : vue lisible (par défaut), sinon vue fidèle. */
export interface Palette { zoom: number; lisible: boolean; feuille: string; encre: string }

/** Polices d'Office absentes du poste : la plus proche installée prend le relais (Aptos Narrow n'est pas une police de Windows). */
const POLICES: Record<string, string> = { "Aptos Narrow": '"Aptos Narrow", "Arial Narrow", sans-serif', Aptos: 'Aptos, "Segoe UI", sans-serif', "Aptos Display": '"Aptos Display", "Segoe UI", sans-serif', Calibri: "Calibri, Carlito, sans-serif", "Calibri Light": '"Calibri Light", Calibri, sans-serif' };
/** Police du style Normal d'Excel 365, prise quand la cellule n'en porte pas. */
export const POLICE_DEFAUT = "Aptos Narrow";
const TAILLE_DEFAUT = 11;
export const famille = (police: string | null): string => POLICES[police ?? POLICE_DEFAUT] ?? `"${police}", ${POLICES[POLICE_DEFAUT]}`;
export const taillePx = (taille: number | null, zoom: number): number => ((taille ?? TAILLE_DEFAUT) * 96 * zoom) / 72;
/** Taille du texte de la vue lisible à 100 %, en px (celle des tableaux de l'application). */
export const TAILLE_LISIBLE = 13;
/** Retrait d'un niveau, en px à 100 %. */
const RETRAIT = 9;
const NUMERIQUES = new Set(["nombre", "taux", "date", "heure", "duree"]);

const TRAITS: Record<Bordure["trait"], string> = { fin: "1px solid", moyen: "2px solid", epais: "3px solid", pointille: "1px dotted", tirets: "1px dashed", double: "3px double" };
const trait = (b: Bordure | null): string | null => (b ? `${TRAITS[b.trait]} ${b.couleur}` : null);
const ALIGN: Record<"gauche" | "centre" | "droite" | "haut" | "milieu" | "bas", string> = { gauche: "flex-start", centre: "center", droite: "flex-end", haut: "flex-start", milieu: "center", bas: "flex-end" };

export type Alignement = "gauche" | "centre" | "droite";

/** Alignement par défaut d'une colonne dans la vue lisible : centré pour les nombres, taux, dates, durées, booléens et textes courts (18 caractères au plus) ; à gauche pour les textes plus longs. */
export function alignementColonne(tableau: TableauLu, j: number): Alignement {
  let textes = 0, long = false;
  for (const l of tableau.lignes) {
    const c = l.cellules[j];
    if (!c || c.nature === "vide") continue;
    if (c.nature === "texte") { textes++; if (c.texte.length > 18) long = true; }
  }
  return textes > 0 && long ? "gauche" : "centre";
}

/** Alignement d'une cellule : vue lisible, selon le contenu (nombres, taux, dates, durées à droite ; booléens et erreurs au centre ; textes à gauche) ; vue fidèle, celui d'Excel (« auto » : la même règle). */
export function alignement(cellule: CelluleLue, lisible = false): "gauche" | "centre" | "droite" {
  if (!lisible && cellule.style.alignH !== "auto") return cellule.style.alignH;
  if (cellule.nature === "bool" || cellule.nature === "erreur") return "centre";
  return NUMERIQUES.has(cellule.nature) ? "droite" : "gauche";
}

let mesure: CanvasRenderingContext2D | null = null, policeMesuree = "", policeApp = "";

/** Police de l'application (jeton --police), lue une fois. */
export const policeOutil = (): string => (policeApp ||= getComputedStyle(document.documentElement).getPropertyValue("--police").trim() || "sans-serif");
/** Largeur d'un texte dans la police de la cellule (vue fidèle) ou de l'application (vue lisible), en px au zoom donné (canevas, sans passer par la page). */
export function largeurTexte(cellule: CelluleLue, texte: string, zoom: number, lisible = false): number {
  mesure ??= document.createElement("canvas").getContext("2d");
  if (!mesure) throw new Error("Mesure du texte impossible : le navigateur refuse le dessin sur canevas.");
  const s = cellule.style, gras = cellule.mfc?.gras ?? s.gras, italique = cellule.mfc?.italique ?? s.italique;
  const voulue = lisible ? `400 ${TAILLE_LISIBLE * zoom}px ${policeOutil()}` : `${italique ? "italic " : ""}${gras ? 700 : 400} ${taillePx(s.taille, zoom)}px ${famille(s.police)}`;
  if (voulue !== policeMesuree) mesure.font = policeMesuree = voulue;
  return mesure.measureText(texte).width;
}

// Une règle par apparence, dans une feuille de style de la page : une cellule ne porte qu'une classe, pas une douzaine de propriétés en ligne à chaque montage pendant le défilement.
let feuille: CSSStyleSheet | null = null, numero = 0;
function classe(cellule: string, texte: string, bords: string): string {
  if (!feuille) {
    feuille = new CSSStyleSheet();
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, feuille];
  }
  const nom = `te-a${++numero}`;
  feuille.insertRule(`.${nom} { ${cellule} }`, feuille.cssRules.length);
  if (texte) feuille.insertRule(`.${nom} > .te-t { ${texte} }`, feuille.cssRules.length);
  if (bords) feuille.insertRule(`.${nom} > .te-bords { ${bords} }`, feuille.cssRules.length);
  return nom;
}

const memoire = new WeakMap<Palette, WeakMap<object, Map<string, string>>>();
const lisibles = new WeakMap<Palette, Map<string, string>>();
const vides = new WeakMap<Palette, Map<string, string>>();

/** Vue lisible : une classe par alignement, la même pour toutes les cellules (police et taille de l'application, encre de l'habillage, chiffres tabulaires à droite). */
function apparenceLisible(aligne: "gauche" | "centre" | "droite", palette: Palette): string {
  let parAlignement = lisibles.get(palette);
  if (!parAlignement) lisibles.set(palette, (parAlignement = new Map()));
  const connue = parAlignement.get(aligne);
  if (connue) return connue;
  const z = palette.zoom;
  const resultat = classe(`background: ${palette.feuille}; color: ${palette.encre}; font: 400 ${TAILLE_LISIBLE * z}px/1.25 var(--police); justify-content: ${ALIGN[aligne]}; align-items: center; padding-inline: ${8 * z}px;`, `white-space: nowrap; text-align: ${aligne === "centre" ? "center" : aligne === "droite" ? "right" : "left"};${aligne === "droite" ? " font-variant-numeric: tabular-nums;" : ""}`, "");
  parAlignement.set(aligne, resultat);
  return resultat;
}

/** Classe de l'apparence d'une cellule sur une ligne de bande `bande` (null : hors bande ; ignorée en vue lisible) ; mise en cache par style partagé, ou par cellule quand une MFC s'y applique. */
export function apparence(cellule: CelluleLue, bande: string | null, palette: Palette, aligneColonne?: Alignement): string {
  if (palette.lisible) return apparenceLisible(aligneColonne ?? alignement(cellule, true), palette);
  let parPalette = memoire.get(palette);
  if (!parPalette) memoire.set(palette, (parPalette = new WeakMap()));
  const support = cellule.mfc ? cellule : cellule.style;
  let parSupport = parPalette.get(support);
  if (!parSupport) parPalette.set(support, (parSupport = new Map()));
  const aligne = alignement(cellule), cle = `${bande}|${aligne}`;
  const connue = parSupport.get(cle);
  if (connue) return connue;
  const resultat = calculer(cellule, aligne, bande, palette);
  parSupport.set(cle, resultat);
  return resultat;
}

/** Case sans cellule (ligne reprise de la comparée, colonne sans pendant) : fond de la feuille, ou de la bande en vue fidèle. */
export function apparenceVide(bande: string | null, palette: Palette): string {
  if (palette.lisible) return apparenceLisible("gauche", palette);
  let parBande = vides.get(palette);
  if (!parBande) vides.set(palette, (parBande = new Map()));
  const connue = parBande.get(String(bande));
  if (connue) return connue;
  const resultat = classe(`background: ${bande ?? palette.feuille};`, "", "");
  parBande.set(String(bande), resultat);
  return resultat;
}

/** Vue fidèle : la cellule telle qu'Excel l'affiche, sans quadrillage (seules les bordures posées dans le classeur). */
function calculer(cellule: CelluleLue, aligne: "gauche" | "centre" | "droite", bande: string | null, palette: Palette): string {
  const { style, mfc } = cellule, z = palette.zoom;
  const fond = mfc?.fond ?? style.fond ?? bande ?? palette.feuille;
  const couleur = mfc?.couleur ?? style.couleur ?? palette.encre;
  const gras = mfc?.gras ?? style.gras, italique = mfc?.italique ?? style.italique, souligne = mfc?.souligne ?? style.souligne, barre = mfc?.barre ?? style.barre;
  const decoration = [souligne && "underline", barre && "line-through"].filter(Boolean).join(" ");
  const { haut, droite, bas, gauche } = style.bordures;
  const bords = [["top", trait(haut)], ["left", trait(gauche)], ["right", trait(droite)], ["bottom", trait(bas)]].flatMap(([cote, valeur]) => (valeur ? [`border-${cote}: ${valeur};`] : [])).join(" ");
  const boite = `background: ${fond}; color: ${couleur}; font: ${italique ? "italic " : ""}${gras ? 700 : 400} ${taillePx(style.taille, z)}px/1.15 ${famille(style.police)}; justify-content: ${ALIGN[aligne]}; align-items: ${ALIGN[style.alignV]}; padding-inline: ${3 * z}px;`;
  const texte = `white-space: ${style.renvoi ? "pre-wrap" : "nowrap"}; text-align: ${aligne === "centre" ? "center" : aligne === "droite" ? "right" : "left"};${decoration ? ` text-decoration: ${decoration};` : ""}${style.retrait ? ` padding-left: ${style.retrait * RETRAIT * z}px;` : ""}`;
  return classe(boite, texte, bords);
}
