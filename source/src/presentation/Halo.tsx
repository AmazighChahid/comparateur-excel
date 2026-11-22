// Halo de la présentation : un voile assombrit l'écran autour de la cellule visée (ou de la ligne), suit la cellule pendant que le tableau défile, glisse d'un pas à l'autre ; en mode pointeur, il suit la souris.
import { motion, useSpring } from "motion/react";
import { useEffect, useRef } from "react";
import type { Cible } from "../etat";
import { fondu, ressortSouple, useMouvementReduit } from "../ui";

export interface Rect { x: number; y: number; largeur: number; hauteur: number }

/** Marge du halo autour de la cellule ; rayon du pointeur. */
const MARGE = 6;
const POINTEUR = 84;

/** Rectangle à l'écran de la cellule (ou de la ligne, colonne null), borné à la vue de la revue ; null tant qu'elle n'est pas dans le DOM ou hors de la vue. */
export function rectangleDe(cible: Cible): Rect | null {
  const vue = document.querySelector<HTMLElement>(".rv-vue");
  if (!vue) return null;
  const selecteur = `[data-cle="${CSS.escape(cible.cle)}"]${cible.colonne === null ? "[data-colonne]" : `[data-colonne="${CSS.escape(cible.colonne)}"]`}`;
  const elements = vue.querySelectorAll<HTMLElement>(selecteur);
  if (!elements.length) return null;
  const bornes = vue.getBoundingClientRect();
  let haut = Infinity, gauche = Infinity, bas = -Infinity, droite = -Infinity;
  for (const element of elements) {
    const r = element.getBoundingClientRect();
    haut = Math.min(haut, r.top); gauche = Math.min(gauche, r.left); bas = Math.max(bas, r.bottom); droite = Math.max(droite, r.right);
  }
  haut = Math.max(haut, bornes.top); gauche = Math.max(gauche, bornes.left); bas = Math.min(bas, bornes.bottom); droite = Math.min(droite, bornes.right);
  return bas - haut < 4 || droite - gauche < 4 ? null : { x: gauche, y: haut, largeur: droite - gauche, hauteur: bas - haut };
}

/** Voile percé sur la cible ; `surCible` reçoit à chaque image le rectangle visé (sans marge), ou null. */
export function Halo({ cible, pointeur, surCible }: { cible: Cible | null; pointeur: boolean; surCible: (rect: Rect | null) => void }) {
  const reduit = useMouvementReduit();
  const ressort = { stiffness: ressortSouple.stiffness, damping: ressortSouple.damping };
  // Sans cible, le trou est fermé au centre de l'écran : le voile couvre tout et s'ouvre sur la première cellule.
  const x = useSpring(window.innerWidth / 2, ressort);
  const y = useSpring(window.innerHeight / 2, ressort);
  const largeur = useSpring(0, ressort);
  const hauteur = useSpring(0, ressort);
  const rayon = useSpring(8, ressort);
  const souris = useRef({ x: window.innerWidth / 2, y: window.innerHeight / 2 });
  const etat = useRef({ cible, pointeur, surCible, reduit });
  etat.current = { cible, pointeur, surCible, reduit };

  useEffect(() => {
    const suivre = (evenement: PointerEvent) => { souris.current = { x: evenement.clientX, y: evenement.clientY }; };
    window.addEventListener("pointermove", suivre);
    let image = 0;
    const viser = () => {
      const { cible: c, pointeur: p, surCible: rappel, reduit: r } = etat.current;
      const rect = c ? rectangleDe(c) : null;
      rappel(rect);
      const voulu = p ? { x: souris.current.x - POINTEUR, y: souris.current.y - POINTEUR, largeur: POINTEUR * 2, hauteur: POINTEUR * 2, rayon: POINTEUR } : rect ? { x: rect.x - MARGE, y: rect.y - MARGE, largeur: rect.largeur + MARGE * 2, hauteur: rect.hauteur + MARGE * 2, rayon: 8 } : c ? null : { x: window.innerWidth / 2, y: window.innerHeight / 2, largeur: 0, hauteur: 0, rayon: 8 };
      // Cellule pas encore rendue (grille virtualisée, défilement en cours) : le halo reste où il est.
      if (voulu) {
        const poser = (valeur: typeof x, v: number) => (r ? valeur.jump(v) : valeur.set(v));
        poser(x, voulu.x); poser(y, voulu.y); poser(largeur, voulu.largeur); poser(hauteur, voulu.hauteur); poser(rayon, voulu.rayon);
      }
      image = requestAnimationFrame(viser);
    };
    image = requestAnimationFrame(viser);
    return () => {
      cancelAnimationFrame(image);
      window.removeEventListener("pointermove", suivre);
    };
  }, []);

  return (
    <motion.div className="pr-halo" aria-hidden="true" style={{ x, y, width: largeur, height: hauteur, borderRadius: rayon }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={fondu} data-essai="halo">
      <motion.span className="pr-halo-anneau" animate={{ opacity: cible || pointeur ? 1 : 0 }} transition={fondu} />
    </motion.div>
  );
}
