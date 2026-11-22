// Texte entier d'une cellule tronquée : la cellule s'étend sur place, par-dessus ses voisines (jusqu'à 480 px, plusieurs lignes, défilement au-delà), au survol ou par Espace. Sans défilement, le pointeur la traverse : un clic atteint la cellule dessous.
import { AnimatePresence, motion } from "motion/react";
import { createPortal } from "react-dom";
import { transitionFerme, transitionSortie } from "../../ui";

/** Largeur la plus grande du texte étendu, en px. */
const LARGEUR_MAX = 480;

/** Cellule étendue : son texte, sa place à l'écran et l'apparence de son texte (police, couleurs, alignement). */
export interface Deplie { cle: string; colonne: string; texte: string; gauche: number; haut: number; largeur: number; hauteur: number; police: string; couleur: string; fond: string; alignement: string; marge: string }

/** Lit sur la page la cellule et son texte : null si le texte tient dans la case (rien à étendre). */
export function lireDeplie(cellule: HTMLElement): Deplie | null {
  const t = cellule.querySelector<HTMLElement>(".te-t");
  if (!t || t.scrollWidth <= t.clientWidth + 1) return null;
  const r = cellule.getBoundingClientRect(), s = getComputedStyle(t), c = getComputedStyle(cellule);
  return { cle: cellule.dataset.cle ?? "", colonne: cellule.dataset.colonne ?? "", texte: t.title || t.textContent || "", gauche: Math.max(8, Math.min(r.left, innerWidth - Math.max(r.width, LARGEUR_MAX) - 8)), haut: r.top, largeur: r.width, hauteur: r.height, police: s.font, couleur: s.color, fond: c.backgroundColor, alignement: s.textAlign, marge: c.paddingInline };
}

/** Texte plus haut que la case étendue : elle défile, et retient alors le pointeur. */
const noterDefilement = (x: HTMLDivElement | null) => {
  if (x && x.scrollHeight > x.clientHeight + 1) x.dataset.defile = "";
};

export function TexteEntier({ deplie, surSortie }: { deplie: Deplie | null; surSortie(): void }) {
  return createPortal(
    <AnimatePresence>
      {deplie && (
        <motion.div key={`${deplie.cle}\u0001${deplie.colonne}`} ref={noterDefilement} className="te-entier" data-essai="texte-entier" role="tooltip" style={{ left: deplie.gauche, top: deplie.haut, minWidth: deplie.largeur, minHeight: deplie.hauteur, maxWidth: Math.max(deplie.largeur, LARGEUR_MAX), font: deplie.police, color: deplie.couleur, background: deplie.fond, textAlign: deplie.alignement === "right" ? "right" : "left", paddingInline: deplie.marge }} initial={{ opacity: 0, scaleY: 0.92 }} animate={{ opacity: 1, scaleY: 1, transition: transitionFerme }} exit={{ opacity: 0, transition: transitionSortie }} onPointerLeave={surSortie}>
          {deplie.texte}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
