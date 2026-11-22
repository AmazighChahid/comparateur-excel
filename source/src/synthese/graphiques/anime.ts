// Animation des marques : chaque coordonnée glisse en ressort vers sa cible, interruptible ; mouvement réduit : saut et fondu.
import { animate, motionValue, useMotionValue, usePresence, useReducedMotion, useTransform, type MotionValue } from "motion/react";
import { useEffect, useRef } from "react";
import { fondu, ressortSouple } from "./mouvement";
import { melanger, type Point } from "./trace";

/** Vrai quand seul le cadre a changé de taille depuis le dernier rendu : les marques le suivent sans s'animer. */
export function useInstantane(signature: string, largeur: number, hauteur: number): boolean {
  const avant = useRef({ signature, largeur, hauteur });
  const instantane = avant.current.signature === signature && (avant.current.largeur !== largeur || avant.current.hauteur !== hauteur);
  useEffect(() => { avant.current = { signature, largeur, hauteur }; });
  return instantane;
}

/** Fondu de mouvement réduit : 0 → 1 à l'entrée, 0,4 → 1 à chaque changement de données. */
function fondre(opacite: MotionValue<number>, entree: boolean) {
  animate(opacite, [entree ? 0 : 0.4, 1], fondu);
}

/** Coordonnées d'une marque : partent de `depart` à l'entrée (après `retard`), glissent vers `cible` à chaque changement, retournent à `depart` à la sortie (AnimatePresence). */
export function useCoordonnees(cible: number[], depart: number[], retard: number, instantane: boolean): { valeurs: MotionValue<number>[]; opacite: MotionValue<number> } {
  const reduit = useReducedMotion() ?? false;
  const [present, retirer] = usePresence();
  const valeurs = useRef(depart.map((v, i) => motionValue(reduit ? cible[i] : v))).current;
  const opacite = useMotionValue(reduit ? 0 : 1);
  const entree = useRef(true);
  const signature = cible.join(" ");
  useEffect(() => {
    if (!present) {
      const sorties = reduit ? [animate(opacite, 0, fondu)] : valeurs.map((v, i) => animate(v, depart[i], ressortSouple));
      Promise.all(sorties).then(retirer, retirer);
      return;
    }
    const premier = entree.current;
    entree.current = false;
    if (reduit) {
      valeurs.forEach((v, i) => v.jump(cible[i]));
      if (!instantane) fondre(opacite, premier);
      return;
    }
    // Un redimensionnement pendant l'entrée ne la coupe pas : la marque change seulement de cible.
    valeurs.forEach((v, i) => (instantane && !v.isAnimating() ? v.jump(cible[i]) : animate(v, cible[i], { ...ressortSouple, delay: premier ? retard : 0 })));
  }, [signature, present]);
  return { valeurs, opacite };
}

/** Tracé animé d'une courbe : glisse point par point vers `points` à chaque changement ; le premier tracé est rendu tel quel, l'entrée le dessine. */
export function useTrace(points: Point[], fond: number, instantane: boolean): { trace: MotionValue<Point[]>; opacite: MotionValue<number> } {
  const reduit = useReducedMotion() ?? false;
  // Compteur de passages : chaque changement l'anime de n à n + 1, la part au-delà de `base` est l'avancement du passage courant.
  const passages = useMotionValue(0);
  const avant = useRef(points), apres = useRef(points), base = useRef(0), sol = useRef(fond);
  sol.current = fond;
  const trace = useTransform(passages, (v) => melanger(avant.current, apres.current, v - base.current, sol.current));
  const opacite = useMotionValue(1);
  const premier = useRef(true);
  const signature = JSON.stringify(points);
  useEffect(() => {
    if (premier.current) {
      premier.current = false;
      return;
    }
    avant.current = melanger(avant.current, apres.current, passages.get() - base.current, fond);
    apres.current = points;
    base.current = passages.get();
    if (reduit || (instantane && !passages.isAnimating())) passages.jump(base.current + 1);
    else animate(passages, base.current + 1, ressortSouple);
    if (reduit && !instantane) fondre(opacite, false);
  }, [signature]);
  return { trace, opacite };
}
