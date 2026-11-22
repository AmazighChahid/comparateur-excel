// Jetons de mouvement des graphiques : ceux du système d'interface, puis le rythme propre aux graphiques.
export { courbeEntree, duree, fondu, ressortFerme, ressortSouple } from "../../ui";

/** Écart entre deux marques qui entrent en cascade : plus lent que celui des listes (18 ms), pour qu'on voie les barres pousser l'une après l'autre. */
const cascadeMarques = 0.035;
/** Écart entre deux pas du pont : chaque pas part quand le précédent est presque posé. */
export const pasPont = 0.13;
/** Durée du tracé d'une courbe à l'entrée. */
export const traceCourbe = 0.9;
/** Écart entre deux courbes qui se tracent à l'entrée. */
export const ecartCourbes = 0.08;

/** Retard d'entrée de la marque de rang `i` ; au-delà du 12e, toutes partent avec lui. */
export const retardCascade = (i: number) => Math.min(i, 11) * cascadeMarques;
