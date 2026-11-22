// Carte ouverte à la demande (Floating UI) : ancrée à son bouton (ou à un élément), elle naît de lui, garde le focus sans le piéger, se referme par Échap ou un clic dehors, rend le focus et se replace quand la place manque.
import { autoUpdate, flip, FloatingFocusManager, FloatingNode, FloatingPortal, offset, shift, size, useClick, useDismiss, useFloating, useFloatingNodeId, useInteractions, useMergeRefs, useRole, type Placement } from "@floating-ui/react";
import { AnimatePresence, motion } from "motion/react";
import { cloneElement, useState, type ReactNode } from "react";
import { origineDe } from "./flottant";
import type { Ancre } from "./Infobulle";
import { naissance } from "./mouvement";

export interface ProprietesCarte {
  /** Nom de la carte, lu par les lecteurs d'écran. */
  libelle: string;
  /** Bouton qui ouvre et ferme la carte (Bouton, BoutonIcone) : il reçoit aria-expanded, son infobulle se tait tant que la carte est ouverte, il retrouve le focus à la fermeture. */
  declencheur?: Ancre;
  /** Élément où poser la carte quand elle n'a pas de bouton (un widget) ; l'ouverture est alors pilotée par `ouverte`. */
  ancre?: Element | null;
  /** Ouverture pilotée par l'appelant ; sans elle, la carte la gère seule. */
  ouverte?: boolean;
  onOuverte?: (ouverte: boolean) => void;
  placement?: Placement;
  /** Placements essayés dans l'ordre quand la place manque (par défaut : le côté opposé). */
  replis?: Placement[];
  /** Effacée mais montée (un glisser est parti d'elle) : invisible, sans clic ; Échap et clic dehors sans effet. */
  effacee?: boolean;
  /** Faux : le focus reste où il est à l'ouverture (palette qu'on glisse, réglages d'un widget sélectionné). */
  prendreFocus?: boolean;
  /** Classe de la carte, en plus de `carte` (habillage propre d'un lot). */
  classe?: string;
  essai?: string;
  /** Contenu, ou fonction qui reçoit de quoi fermer la carte. */
  children: ReactNode | ((fermer: () => void) => ReactNode);
}

export function Carte({ libelle, declencheur, ancre, ouverte: imposee, onOuverte, placement = "bottom-end", replis, effacee = false, prendreFocus = true, classe, essai, children }: ProprietesCarte) {
  const [interne, setInterne] = useState(false);
  const ouverte = imposee ?? interne;
  const changer = (etat: boolean) => {
    setInterne(etat);
    onOuverte?.(etat);
  };
  const nodeId = useFloatingNodeId();
  // Hauteur disponible exposée en variable : la carte défile au lieu de sortir de la fenêtre.
  const { refs, floatingStyles, context, placement: place } = useFloating({ nodeId, open: ouverte, onOpenChange: changer, placement, elements: ancre === undefined ? undefined : { reference: ancre }, whileElementsMounted: autoUpdate, middleware: [offset(declencheur ? 6 : 12), flip({ padding: 8, fallbackPlacements: replis }), shift({ padding: 8 }), size({ padding: 8, apply: ({ availableHeight, elements }) => { elements.floating.style.setProperty("--hauteur-disponible", `${Math.floor(availableHeight)}px`); } })] });
  const { getReferenceProps, getFloatingProps } = useInteractions([useClick(context, { enabled: declencheur !== undefined }), useDismiss(context, { enabled: !effacee }), useRole(context, { role: "dialog" })]);
  const ref = useMergeRefs([refs.setReference, declencheur?.props.ref]);
  const fermer = () => changer(false);
  const carte = (
    <div ref={refs.setFloating} className="couche" style={effacee ? { ...floatingStyles, pointerEvents: "none" } : floatingStyles} aria-label={libelle} {...getFloatingProps()}>
      <motion.div className={classe ? `carte ${classe}` : "carte"} style={{ transformOrigin: origineDe(place) }} variants={naissance} initial="cache" animate={effacee ? "sortie" : "visible"} exit="sortie" data-essai={essai}>
        {typeof children === "function" ? children(fermer) : children}
      </motion.div>
    </div>
  );
  return (
    <>
      {declencheur && cloneElement(declencheur, getReferenceProps({ ...declencheur.props, ref }))}
      <FloatingNode id={nodeId}>
        <FloatingPortal>
          <AnimatePresence>
            {ouverte && (prendreFocus ? <FloatingFocusManager context={context} modal={false}>{carte}</FloatingFocusManager> : carte)}
          </AnimatePresence>
        </FloatingPortal>
      </FloatingNode>
    </>
  );
}
