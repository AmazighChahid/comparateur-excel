// Règles des annotations : tracé, boîte, ordre d'empilement, duplication, retrait, annotations sans ancre.
import type { CSSProperties } from "react";
import type { Annotation } from "../../types";
import { varCouleur } from "../../ui";

export type Sorte = Annotation["sorte"];

/** Tons du thème proposés ; `Annotation.couleur` porte le nom du jeton, la couleur suit donc l'habillage. */
export const COULEURS: { jeton: string; libelle: string }[] = [
  { jeton: "accent", libelle: "Violet" }, { jeton: "marque", libelle: "Orange" }, { jeton: "defavorable", libelle: "Rouge" },
  { jeton: "favorable", libelle: "Vert" }, { jeton: "info", libelle: "Turquoise" }, { jeton: "neutre", libelle: "Gris bleu" },
];

/** Couleur d'une annotation passée à sa feuille de style par une variable. */
export const styleCouleur = (jeton: string): CSSProperties & Record<"--an-couleur", string> => ({ "--an-couleur": varCouleur(jeton) });

export const LIBELLES: Record<Sorte, string> = { texte: "Zone de texte", rectangle: "Rectangle", ellipse: "Ellipse", fleche: "Flèche" };
export const TOUCHES: Record<Sorte, string> = { texte: "T", rectangle: "R", ellipse: "E", fleche: "F" };

/** Taille posée par un simple clic, sans tracé, en px à 100 %. */
const TAILLE_CLIC: Record<Sorte, { largeur: number; hauteur: number }> = { texte: { largeur: 180, hauteur: 48 }, rectangle: { largeur: 140, hauteur: 60 }, ellipse: { largeur: 120, hauteur: 70 }, fleche: { largeur: 90, hauteur: -40 } };
/** En deçà, en px de l'écran, le geste est un clic et non un tracé. */
const SEUIL_TRACE = 5;

export interface Point { x: number; y: number }
export interface Boite { x: number; y: number; largeur: number; hauteur: number }

/** Tracé d'une annotation entre deux points du contenu (zoom compris) : boîte en px du contenu ; une flèche garde le sens du tracé par le signe de sa largeur et de sa hauteur (de la queue vers la pointe). */
export function tracer(sorte: Sorte, depart: Point, arrivee: Point, zoom: number): Boite {
  const dx = arrivee.x - depart.x, dy = arrivee.y - depart.y;
  if (Math.abs(dx) < SEUIL_TRACE && Math.abs(dy) < SEUIL_TRACE) {
    const t = TAILLE_CLIC[sorte];
    return { x: depart.x, y: depart.y, largeur: t.largeur * zoom, hauteur: t.hauteur * zoom };
  }
  if (sorte === "fleche") return { x: depart.x, y: depart.y, largeur: dx, hauteur: dy };
  return { x: Math.min(depart.x, arrivee.x), y: Math.min(depart.y, arrivee.y), largeur: Math.abs(dx), hauteur: Math.abs(dy) };
}

/** Boîte à l'endroit (coin haut gauche, largeur et hauteur positives) d'une boîte de flèche signée. */
export function aLEndroit(b: Boite): Boite {
  return { x: b.largeur < 0 ? b.x + b.largeur : b.x, y: b.hauteur < 0 ? b.y + b.hauteur : b.y, largeur: Math.abs(b.largeur), hauteur: Math.abs(b.hauteur) };
}

/** Premier plan : l'ordre de la liste fait l'empilement, la dernière est devant. */
export function auPremierPlan(liste: Annotation[], id: string): Annotation[] {
  const a = trouver(liste, id);
  return [...liste.filter((x) => x.id !== id), a];
}

export function aLArrierePlan(liste: Annotation[], id: string): Annotation[] {
  const a = trouver(liste, id);
  return [a, ...liste.filter((x) => x.id !== id)];
}

/** Copie décalée de 12 px, posée juste devant l'original. */
export function dupliquer(liste: Annotation[], id: string, nouvel: string): Annotation[] {
  const i = liste.findIndex((x) => x.id === id);
  if (i < 0) throw new Error(`Annotation introuvable : ${id}`);
  return [...liste.slice(0, i + 1), { ...liste[i], id: nouvel, dx: liste[i].dx + 12, dy: liste[i].dy + 12 }, ...liste.slice(i + 1)];
}

/** Retire une annotation ; rend aussi son rang, pour la remettre à sa place (« Annuler » du message). */
export function retirer(liste: Annotation[], id: string): { liste: Annotation[]; rang: number; annotation: Annotation } {
  const rang = liste.findIndex((x) => x.id === id);
  if (rang < 0) throw new Error(`Annotation introuvable : ${id}`);
  return { liste: liste.filter((x) => x.id !== id), rang, annotation: liste[rang] };
}

export function remettre(liste: Annotation[], annotation: Annotation, rang: number): Annotation[] {
  return [...liste.slice(0, rang), annotation, ...liste.slice(rang)];
}

export function modifier(liste: Annotation[], id: string, patch: Partial<Omit<Annotation, "id">>): Annotation[] {
  trouver(liste, id);
  return liste.map((x) => (x.id === id ? { ...x, ...patch } : x));
}

/** Annotations dont la cellule n'existe pas dans la comparaison affichée (ligne absente, colonne disparue) : à lister, elles ne s'affichent pas. */
export function sansAncre(liste: Annotation[], existe: (cle: string, colonne: string) => boolean): Annotation[] {
  return liste.filter((a) => !existe(a.cle, a.colonne));
}

function trouver(liste: Annotation[], id: string): Annotation {
  const a = liste.find((x) => x.id === id);
  if (!a) throw new Error(`Annotation introuvable : ${id}`);
  return a;
}
