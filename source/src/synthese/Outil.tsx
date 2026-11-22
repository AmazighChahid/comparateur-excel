// Boutons d'outil du canevas : alignement, répartition, empilement ; icônes au trait de la même grille que le système d'interface, infobulle avec le raccourci.
import { motion } from "motion/react";
import { echelleAppui, Infobulle, transitionFerme } from "../ui";
import type { Alignement } from "./operations";

export const ALIGNEMENTS: { bord: Alignement; libelle: string; raccourci: string }[] = [
  { bord: "gauche", libelle: "Aligner à gauche", raccourci: "Alt+Maj+←" }, { bord: "centreH", libelle: "Centrer horizontalement", raccourci: "Alt+Maj+C" }, { bord: "droite", libelle: "Aligner à droite", raccourci: "Alt+Maj+→" },
  { bord: "haut", libelle: "Aligner en haut", raccourci: "Alt+Maj+↑" }, { bord: "centreV", libelle: "Centrer verticalement", raccourci: "Alt+Maj+M" }, { bord: "bas", libelle: "Aligner en bas", raccourci: "Alt+Maj+↓" },
];

const TRACES = {
  gauche: <><path d="M4 3v18" /><rect x="7" y="6" width="12" height="4" rx="1" /><rect x="7" y="14" width="7" height="4" rx="1" /></>,
  centreH: <><path d="M12 3v18" /><rect x="5" y="6" width="14" height="4" rx="1" /><rect x="8" y="14" width="8" height="4" rx="1" /></>,
  droite: <><path d="M20 3v18" /><rect x="5" y="6" width="12" height="4" rx="1" /><rect x="10" y="14" width="7" height="4" rx="1" /></>,
  haut: <><path d="M3 4h18" /><rect x="6" y="7" width="4" height="12" rx="1" /><rect x="14" y="7" width="4" height="7" rx="1" /></>,
  centreV: <><path d="M3 12h18" /><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="8" width="4" height="8" rx="1" /></>,
  bas: <><path d="M3 20h18" /><rect x="6" y="5" width="4" height="12" rx="1" /><rect x="14" y="10" width="4" height="7" rx="1" /></>,
  repartirH: <><path d="M3 4v16M21 4v16" /><rect x="7" y="8" width="3" height="8" rx="1" /><rect x="14" y="8" width="3" height="8" rx="1" /></>,
  repartirV: <><path d="M4 3h16M4 21h16" /><rect x="8" y="7" width="8" height="3" rx="1" /><rect x="8" y="14" width="8" height="3" rx="1" /></>,
  devant: <><rect x="9" y="9" width="11" height="11" rx="1.5" fill="currentColor" fillOpacity=".25" /><path d="M15 9V5.5A1.5 1.5 0 0 0 13.5 4h-8A1.5 1.5 0 0 0 4 5.5v8A1.5 1.5 0 0 0 5.5 15H9" strokeDasharray="2 2.5" /></>,
  derriere: <><rect x="4" y="4" width="11" height="11" rx="1.5" fill="currentColor" fillOpacity=".25" /><path d="M15 9h3.5A1.5 1.5 0 0 1 20 10.5v8a1.5 1.5 0 0 1-1.5 1.5h-8A1.5 1.5 0 0 1 9 18.5V15" strokeDasharray="2 2.5" /></>,
};

export type NomOutil = keyof typeof TRACES;

export function IconeOutil({ nom }: { nom: NomOutil }) {
  return (
    <svg className="icone" width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {TRACES[nom]}
    </svg>
  );
}

export function BoutonOutil({ nom, libelle, raccourci, desactive, onClick }: { nom: NomOutil; libelle: string; raccourci?: string; desactive?: boolean; onClick: () => void }) {
  return (
    <Infobulle contenu={libelle} raccourci={raccourci}>
      <motion.button type="button" className="sy-outil" aria-label={libelle} disabled={desactive} whileTap={desactive ? undefined : { scale: echelleAppui }} transition={transitionFerme} onClick={onClick}>
        <IconeOutil nom={nom} />
      </motion.button>
    </Infobulle>
  );
}
