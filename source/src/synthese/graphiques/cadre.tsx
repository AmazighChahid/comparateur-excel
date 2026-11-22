// Cadre commun des graphiques : taille suivie, légende, état sans donnée, zone de tracé SVG.
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import "./graphiques.css";
import { duree } from "./mouvement";

/** Taille de la zone de tracé et police héritée, pour mesurer les libellés. */
export interface Cadre { largeur: number; hauteur: number; famille: string }
export interface EntreeLegende { nom: string; couleur: string }

/** Couleur de la série de rang `i` : six teintes validées, dans un ordre fixe. */
export const couleurSerie = (i: number) => `var(--g-serie-${(i % 6) + 1})`;

/** Taille d'un élément, suivie au redimensionnement. */
export function useCadre() {
  const ref = useRef<HTMLDivElement>(null);
  const [cadre, setCadre] = useState<Cadre>({ largeur: 0, hauteur: 0, famille: "" });
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const relever = () => setCadre({ largeur: element.clientWidth, hauteur: element.clientHeight, famille: getComputedStyle(element).fontFamily });
    const observateur = new ResizeObserver(relever);
    observateur.observe(element);
    relever();
    return () => observateur.disconnect();
  }, []);
  return [ref, cadre] as const;
}

/** Légende compacte : un repère à la forme de la marque, puis le nom ; absente pour une seule série. */
function Legende({ entrees, forme }: { entrees: EntreeLegende[]; forme: "barre" | "trait" }) {
  return (
    <div className="g-legende">
      {entrees.map((e, i) => (
        <span key={e.nom + i} title={e.nom}>
          <i className={`g-cle ${forme}`} style={{ background: e.couleur }} />
          {e.nom}
        </span>
      ))}
    </div>
  );
}

/** Graphique : la zone de tracé remplit le conteneur ; `children` dessine dans le SVG à la taille relevée. */
export function Graphique({ etiquette, legende = [], forme = "barre", vide, children }: { etiquette: string; legende?: EntreeLegende[]; forme?: "barre" | "trait"; vide: boolean; children: (cadre: Cadre) => ReactNode }) {
  const [ref, cadre] = useCadre();
  return (
    <div className="graphique">
      {!vide && legende.length > 1 && <Legende entrees={legende} forme={forme} />}
      <div ref={ref} className="g-plan">
        <AnimatePresence>
          {vide && (
            <motion.p key="vide" className="g-vide" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: duree.standard }}>
              Aucune donnée à afficher
            </motion.p>
          )}
          {!vide && cadre.largeur > 0 && cadre.hauteur > 0 && (
            <motion.svg key="trace" className="g-svg" width={cadre.largeur} height={cadre.hauteur} role="group" aria-label={etiquette} initial={false} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: duree.standard }}>
              {children(cadre)}
            </motion.svg>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
