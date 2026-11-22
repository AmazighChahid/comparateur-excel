// État vide : illustration au trait qui se dessine, titre, phrase qui dit quoi faire, action.
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { apparition, traceEcart, transitionTrace, useMouvementReduit } from "./mouvement";

export type Illustration = "dossier" | "tableau" | "recherche" | "commentaire" | "widgets" | "comparaison";

// Formes d'un dessin, du fond vers l'avant ; la classe porte le rôle (trait, fond, accent, marque), theme.css la couleur.
const DESSINS: Record<Illustration, Array<[classe: string, d: string]>> = {
  dossier: [
    ["fond", "M22 30h34l9 10h71a6 6 0 0 1 6 6v54a6 6 0 0 1-6 6H22a6 6 0 0 1-6-6V36a6 6 0 0 1 6-6Z"],
    ["feuille", "M38 20h44a4 4 0 0 1 4 4v56H34V24a4 4 0 0 1 4-4Z"],
    ["trait", "M42 32h28M42 40h36M42 48h22"],
    ["feuille", "M74 14h48a4 4 0 0 1 4 4v62H70V18a4 4 0 0 1 4-4Z"],
    ["trait", "M70 30h56M70 42h56M70 54h56M88 30v50M106 30v50"],
    ["accent-plein", "M88.5 42.5h17v11h-17Z"],
    ["fond", "M16 58h128v42a6 6 0 0 1-6 6H22a6 6 0 0 1-6-6Z"],
    ["marque", "M62 84h36"],
  ],
  tableau: [
    ["feuille", "M20 22h120a6 6 0 0 1 6 6v64a6 6 0 0 1-6 6H20a6 6 0 0 1-6-6V28a6 6 0 0 1 6-6Z"],
    ["entete", "M14 28a6 6 0 0 1 6-6h120a6 6 0 0 1 6 6v10H14Z"],
    ["trait", "M14 53h132M14 68h132M14 83h132M46 22v76M80 22v76M114 22v76"],
    ["accent-plein", "M80.5 53.5h33v14h-33Z"],
    ["marque", "M86 62h14"],
  ],
  recherche: [
    ["feuille", "M14 18h96a6 6 0 0 1 6 6v72a6 6 0 0 1-6 6H14a6 6 0 0 1-6-6V24a6 6 0 0 1 6-6Z"],
    ["accent-plein", "M16 51h76v12H16Z"],
    ["trait", "M20 32h70M20 44h82M20 57h60M20 70h76M20 83h48"],
    ["fond", "M96 66a22 22 0 1 0 44 0a22 22 0 1 0-44 0"],
    ["accent", "M106 58a13 13 0 0 1 10-7"],
    ["trait-epais", "M134 82l14 14"],
  ],
  commentaire: [
    ["feuille", "M22 20h74a8 8 0 0 1 8 8v30a8 8 0 0 1-8 8H48l-14 12V66H22a8 8 0 0 1-8-8V28a8 8 0 0 1 8-8Z"],
    ["trait", "M28 36h56M28 48h40"],
    ["accent-plein", "M70 56h70a8 8 0 0 1 8 8v22a8 8 0 0 1-8 8h-10v12l-14-12H70a8 8 0 0 1-8-8V64a8 8 0 0 1 8-8Z"],
    ["accent", "M76 70h52M76 80h36"],
  ],
  widgets: [
    ["feuille", "M14 14h76a6 6 0 0 1 6 6v46a6 6 0 0 1-6 6H14a6 6 0 0 1-6-6V20a6 6 0 0 1 6-6Z"],
    ["accent-epais", "M24 60V46M38 60V34M52 60V50M66 60V28M80 60V42"],
    ["feuille", "M110 14h36a6 6 0 0 1 6 6v46a6 6 0 0 1-6 6h-36a6 6 0 0 1-6-6V20a6 6 0 0 1 6-6Z"],
    ["trait", "M114 43a14 14 0 1 0 28 0a14 14 0 1 0-28 0"],
    ["marque-epais", "M128 29a14 14 0 0 1 13.3 18.3"],
    ["feuille", "M14 80h132a6 6 0 0 1 6 6v20a6 6 0 0 1-6 6H14a6 6 0 0 1-6-6V86a6 6 0 0 1 6-6Z"],
    ["accent", "M18 104l18-10 16 5 20-12 18 7 22-11 30 4"],
  ],
  comparaison: [
    ["feuille", "M16 22h50a6 6 0 0 1 6 6v64a6 6 0 0 1-6 6H16a6 6 0 0 1-6-6V28a6 6 0 0 1 6-6Z"],
    ["trait", "M10 40h62M10 56h62M10 72h62M36 22v76"],
    ["feuille", "M94 22h50a6 6 0 0 1 6 6v64a6 6 0 0 1-6 6H94a6 6 0 0 1-6-6V28a6 6 0 0 1 6-6Z"],
    ["trait", "M88 40h62M88 56h62M88 72h62M114 22v76"],
    ["accent-plein", "M114.5 40.5h35v15h-35Z"],
    ["marque", "M90 64h20"],
    ["accent", "M76 52h8m-3-3 3 3-3 3M84 68h-8m3-3-3 3 3 3"],
  ],
};

export interface ProprietesVide {
  illustration?: Illustration;
  titre: string;
  /** Ce qu'il faut faire, en une ou deux phrases courtes. */
  texte?: ReactNode;
  /** Bouton de l'action proposée. */
  action?: ReactNode;
  compact?: boolean;
}

export function Vide({ illustration = "dossier", titre, texte, action, compact = false }: ProprietesVide) {
  const reduit = useMouvementReduit();
  return (
    <motion.div className={`vide${compact ? " compact" : ""}`} variants={apparition} initial="cache" animate="visible">
      <svg className="vide-illustration" viewBox="0 0 160 120" width={compact ? 120 : 168} aria-hidden="true" focusable="false">
        <g className="vide-flotte">
          {DESSINS[illustration].map(([classe, d], i) => <motion.path key={i} className={classe} d={d} initial={reduit ? false : { pathLength: 0, fillOpacity: 0 }} animate={{ pathLength: 1, fillOpacity: 1 }} transition={{ ...transitionTrace, delay: i * traceEcart }} />)}
        </g>
      </svg>
      <h3>{titre}</h3>
      {texte && <p>{texte}</p>}
      {action && <div className="vide-action">{action}</div>}
    </motion.div>
  );
}
