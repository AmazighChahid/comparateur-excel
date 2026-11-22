// Axes des graphiques : graduations de l'axe des valeurs et libellés de catégories, qui glissent quand l'échelle ou les catégories changent.
import { AnimatePresence, motion, useReducedMotion, type Transition } from "motion/react";
import { duree, fondu, ressortSouple } from "./mouvement";

/** Transition d'un élément d'axe : glisse en ressort, suit sans délai un redimensionnement, se fond en mouvement réduit. */
function useTransition(instantane: boolean): Transition {
  const reduit = useReducedMotion() ?? false;
  const deplacement = reduit || instantane ? { duration: 0 } : ressortSouple;
  return { x: deplacement, y: deplacement, opacity: reduit ? fondu : { duration: duree.standard } };
}

/** Graduations de l'axe des valeurs : grille en filet, zéro marqué ; `horizontal` : valeurs le long de x, libellés sous le tracé. */
export function Grille({ valeurs, libelles, position, debut, fin, horizontal, instantane }: { valeurs: number[]; libelles: string[]; position: (v: number) => number; debut: number; fin: number; horizontal: boolean; instantane: boolean }) {
  const transition = useTransition(instantane);
  return (
    <AnimatePresence>
      {valeurs.map((v, i) => {
        const place = horizontal ? { x: position(v), y: 0 } : { x: 0, y: position(v) };
        return (
          <motion.g key={v} initial={{ opacity: 0, ...place }} animate={{ opacity: 1, ...place }} exit={{ opacity: 0 }} transition={transition}>
            {horizontal ? <line className={v === 0 ? "g-zero" : "g-grille"} y1={debut} y2={fin} /> : <line className={v === 0 ? "g-zero" : "g-grille"} x1={debut} x2={fin} />}
            {horizontal ? <text y={fin + 16} textAnchor="middle">{libelles[i]}</text> : <text x={debut - 8} y={4} textAnchor="end">{libelles[i]}</text>}
          </motion.g>
        );
      })}
    </AnimatePresence>
  );
}

/** Libellé de catégorie : tronqué par l'appelant, complet au survol ; `rotation` en dernier recours. */
export function Libelle({ x, y, texte, complet, ancre, rotation = 0, instantane }: { x: number; y: number; texte: string; complet: string; ancre: "start" | "middle" | "end"; rotation?: number; instantane: boolean }) {
  const transition = useTransition(instantane);
  return (
    <motion.g initial={{ opacity: 0, x, y }} animate={{ opacity: 1, x, y }} exit={{ opacity: 0 }} transition={transition}>
      <text className="g-categorie" textAnchor={ancre} transform={rotation ? `rotate(${rotation})` : undefined}>
        {texte}
        <title>{complet}</title>
      </text>
    </motion.g>
  );
}
