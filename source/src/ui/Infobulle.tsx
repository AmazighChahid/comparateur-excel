// Infobulle (Floating UI) : délai court ; immédiate d'un bouton au voisin grâce au groupe de délai posé par FournisseurInterface ; muette quand son bouton a ouvert une couche.
import { FloatingPortal, useDelayGroup, useDismiss, useFloating, useFocus, useHover, useInteractions, useMergeRefs, useRole, type Placement } from "@floating-ui/react";
import { AnimatePresence, motion } from "motion/react";
import { cloneElement, useState, type HTMLProps, type ReactElement, type ReactNode } from "react";
import { origineDe, placementCouche } from "./flottant";
import { naissance } from "./mouvement";
import { Touche } from "./Touche";

/** Élément qui porte une couche flottante : il reçoit la référence et les gestionnaires d'événements. */
export type Ancre = ReactElement<HTMLProps<Element>>;

export interface ProprietesInfobulle {
  contenu: ReactNode;
  /** Raccourci rappelé dans l'infobulle (« Ctrl+K »). */
  raccourci?: string;
  placement?: Placement;
  children: Ancre;
}

export function Infobulle({ contenu, raccourci, placement = "top", children }: ProprietesInfobulle) {
  const [demandee, setOuverte] = useState(false);
  // Le bouton a ouvert un menu, une carte ou une liste (aria-expanded) : l'infobulle se tait tant qu'ils sont ouverts.
  const deplie = children.props["aria-expanded"] === true || children.props["aria-expanded"] === "true";
  const ouverte = demandee && !deplie;
  const { refs, floatingStyles, context, placement: place } = useFloating({ open: ouverte, onOpenChange: setOuverte, placement, ...placementCouche(6) });
  const { delay, isInstantPhase } = useDelayGroup(context);
  // Un appui sur le bouton ferme l'infobulle (il ouvre une couche, une fenêtre, ou agit) : elle ne revient qu'à un nouveau survol.
  const { getReferenceProps, getFloatingProps } = useInteractions([useHover(context, { delay, move: false, enabled: !deplie }), useFocus(context, { enabled: !deplie }), useDismiss(context, { referencePress: true }), useRole(context, { role: "tooltip" })]);
  const ref = useMergeRefs([refs.setReference, children.props.ref]);
  return (
    <>
      {cloneElement(children, getReferenceProps({ ...children.props, ref }))}
      <FloatingPortal>
        <AnimatePresence>
          {ouverte && (
            <div ref={refs.setFloating} className="couche-infobulle" style={floatingStyles} {...getFloatingProps()}>
              <motion.div className="infobulle" style={{ transformOrigin: origineDe(place) }} variants={naissance} initial={isInstantPhase ? false : "cache"} animate="visible" exit="sortie">
                <span>{contenu}</span>
                {raccourci && <Touche raccourci={raccourci} discret />}
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </FloatingPortal>
    </>
  );
}
