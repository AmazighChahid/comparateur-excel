// Barre d'onglets : trait ou pastille qui glisse vers l'onglet choisi, onglets fermables, bouton d'ajout, menu du clic droit ; clavier par flèches.
import { AnimatePresence, motion } from "motion/react";
import { useId, useRef, type KeyboardEvent, type MouseEvent } from "react";
import { BoutonIcone } from "./Bouton";
import { Icone, type NomIcone } from "./icones";
import { MenuContextuel, type ElementMenu } from "./Menu";
import { naissance, transitionFerme } from "./mouvement";

export interface Onglet {
  id: string;
  libelle: string;
  icone?: NomIcone;
  compte?: number;
  fermable?: boolean;
}

export interface ProprietesOnglets {
  onglets: Onglet[];
  /** Identifiant de l'onglet choisi. */
  valeur: string;
  onChange: (id: string) => void;
  /** Fermeture d'un onglet fermable : croix, clic du milieu, Suppr. */
  onFermer?: (id: string) => void;
  onAjouter?: () => void;
  libelleAjout?: string;
  /** « trait » souligne l'onglet choisi, « pastille » le pose sur un fond. */
  forme?: "trait" | "pastille";
  /** Nom de la barre pour les lecteurs d'écran. */
  libelle: string;
  /** Éléments du menu du clic droit d'un onglet. */
  menu?: (id: string) => ElementMenu[];
}

export function Onglets({ onglets, valeur, onChange, onFermer, onAjouter, libelleAjout = "Ajouter un onglet", forme = "trait", libelle, menu }: ProprietesOnglets) {
  const indicateur = useId();
  const boutons = useRef(new Map<string, HTMLButtonElement>());
  const rang = onglets.findIndex((onglet) => onglet.id === valeur);
  // Les onglets ne glissent qu'à un ajout, un retrait ou un changement de choix, jamais quand la barre se déplace avec la page.
  const suiteOnglets = onglets.map((onglet) => onglet.id).join("|");
  const aller = (i: number) => {
    const onglet = onglets[(i + onglets.length) % onglets.length];
    onChange(onglet.id);
    boutons.current.get(onglet.id)?.focus();
  };
  const toucher = (evenement: KeyboardEvent<HTMLButtonElement>, onglet: Onglet, i: number) => {
    const cibles: Record<string, number> = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: onglets.length - 1 };
    if (evenement.key in cibles) {
      evenement.preventDefault();
      aller(cibles[evenement.key]);
    } else if (evenement.key === "Delete" && onglet.fermable && onFermer) {
      evenement.preventDefault();
      onFermer(onglet.id);
    }
  };
  const clicDuMilieu = (evenement: MouseEvent<HTMLButtonElement>, onglet: Onglet) => {
    if (evenement.button === 1 && onglet.fermable && onFermer) onFermer(onglet.id);
  };
  return (
    <div className={`onglets forme-${forme}`}>
      <div role="tablist" aria-label={libelle} className="onglets-liste">
        <AnimatePresence initial={false}>
          {onglets.map((onglet, i) => {
            const choisi = onglet.id === valeur;
            const element = (
              <motion.div key={onglet.id} layout layoutDependency={suiteOnglets} className={`onglet${choisi ? " choisi" : ""}`} variants={naissance} initial="cache" animate="visible" exit="sortie" transition={transitionFerme}>
                <button ref={(noeud) => { if (noeud) boutons.current.set(onglet.id, noeud); else boutons.current.delete(onglet.id); }} type="button" role="tab" aria-selected={choisi} tabIndex={choisi || (rang < 0 && i === 0) ? 0 : -1} onClick={() => onChange(onglet.id)} onKeyDown={(evenement) => toucher(evenement, onglet, i)} onAuxClick={(evenement) => clicDuMilieu(evenement, onglet)}>
                  {choisi && <motion.span layoutId={indicateur} layoutDependency={`${valeur}|${suiteOnglets}`} className="onglet-indicateur" transition={transitionFerme} />}
                  <span className="onglet-texte">
                    {onglet.icone && <Icone nom={onglet.icone} taille={16} />}
                    {onglet.libelle}
                    {onglet.compte !== undefined && <em className="chiffres">{onglet.compte}</em>}
                  </span>
                </button>
                {onglet.fermable && onFermer && (
                  <button type="button" className="onglet-fermer" tabIndex={-1} aria-label={`Fermer ${onglet.libelle}`} onClick={() => onFermer(onglet.id)}>
                    <Icone nom="fermer" taille={14} />
                  </button>
                )}
              </motion.div>
            );
            return menu ? <MenuContextuel key={onglet.id} elements={() => menu(onglet.id)}>{element}</MenuContextuel> : element;
          })}
        </AnimatePresence>
      </div>
      {onAjouter && <BoutonIcone icone="plus" libelle={libelleAjout} taille="petit" onClick={onAjouter} />}
    </div>
  );
}
