// Tracé animé d'une série : ligne qui se dessine, aire qui se dévoile au même pas, repères de points.
import { motion, useReducedMotion, useTransform } from "motion/react";
import { useId, useRef } from "react";
import { useTrace } from "./anime";
import { courbeEntree, duree, fondu, ressortFerme, ressortSouple, traceCourbe } from "./mouvement";
import { chemin, cheminAire, type Point } from "./trace";

/** Identifiant utilisable dans url(#…) : useId rend des caractères que l'adresse refuse. */
const useIdentifiant = () => "g" + useId().replace(/[^a-zA-Z0-9]/g, "");
/** Ligne d'une série et son aire en option : la ligne se trace, l'aire se dévoile au même pas ; `voile` : opacité du haut de l'aire, plus faible quand plusieurs aires se superposent. */
export function Ligne({ points, couleur, aire, voile = 0.2, fond, largeur, hauteur, retard, instantane }: { points: Point[]; couleur: string; aire: boolean; voile?: number; fond: number; largeur: number; hauteur: number; retard: number; instantane: boolean }) {
  const reduit = useReducedMotion() ?? false;
  const id = useIdentifiant();
  const sol = useRef(fond);
  sol.current = fond;
  const { trace, opacite } = useTrace(points, fond, instantane);
  const d = useTransform(trace, chemin), dAire = useTransform(trace, (p) => cheminAire(p, sol.current));
  const entree = reduit ? fondu : { duration: traceCourbe, ease: courbeEntree, delay: retard };
  return (
    <motion.g style={{ opacity: opacite }} exit={{ opacity: 0 }} transition={{ duration: duree.standard }}>
      {aire && (
        <>
          <defs>
            <linearGradient id={id + "d"} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" style={{ stopColor: couleur, stopOpacity: voile }} />
              <stop offset="1" style={{ stopColor: couleur, stopOpacity: 0 }} />
            </linearGradient>
            <clipPath id={id + "c"}>
              <motion.rect x={0} y={0} height={hauteur} initial={{ width: reduit ? largeur : 0 }} animate={{ width: largeur }} transition={instantane ? { duration: 0 } : entree} />
            </clipPath>
          </defs>
          <motion.path d={dAire} fill={`url(#${id}d)`} clipPath={`url(#${id}c)`} initial={reduit ? { opacity: 0 } : false} animate={{ opacity: 1 }} transition={fondu} />
        </>
      )}
      <motion.path className="g-ligne" d={d} stroke={couleur} initial={reduit ? { opacity: 0 } : { pathLength: 0 }} animate={reduit ? { opacity: 1 } : { pathLength: 1 }} transition={entree} />
    </motion.g>
  );
}

/** Repère d'un point : apparaît au passage du tracé, glisse avec la courbe, grossit sur la version active. */
export function Repere({ x, y, couleur, actif, retard, instantane }: { x: number; y: number; couleur: string; actif: boolean; retard: number; instantane: boolean }) {
  const reduit = useReducedMotion() ?? false;
  const glisse = reduit || instantane ? { duration: 0 } : ressortSouple;
  return (
    <motion.circle
      className="g-point" r={4} fill={couleur} style={{ transformBox: "fill-box", transformOrigin: "center" }}
      initial={{ cx: x, cy: y, scale: reduit ? 1 : 0, opacity: 0 }} animate={{ cx: x, cy: y, scale: actif && !reduit ? 1.35 : 1, opacity: 1 }} exit={{ scale: reduit ? 1 : 0, opacity: 0 }}
      transition={{ cx: glisse, cy: glisse, scale: { ...ressortFerme, delay: actif ? 0 : retard }, opacity: reduit ? fondu : { duration: duree.instant, delay: retard } }}
    />
  );
}
