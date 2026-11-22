// Cartes flottantes ancrées (Floating UI), base de la mini-carte : au survol d'un élément, ou posée sur une ancre qui change et glisse de l'une à l'autre.
import { autoUpdate, flip, FloatingNode, FloatingPortal, offset, safePolygon, shift, useDismiss, useFloating, useFloatingNodeId, useFocus, useHover, useInteractions, useMergeRefs, useRole, type Placement } from "@floating-ui/react";
import { animate, AnimatePresence, motion, useMotionValue } from "motion/react";
import { cloneElement, useEffect, useRef, useState, type ReactNode } from "react";
import { origineDe, placementCouche } from "./flottant";
import type { Ancre } from "./Infobulle";
import { delai, naissance, ressortSouple, useMouvementReduit } from "./mouvement";

export interface ProprietesBulle {
  contenu: ReactNode;
  placement?: Placement;
  /** Titre lu par les lecteurs d'écran quand la carte s'ouvre. */
  libelle: string;
  children: Ancre;
}

/** Carte ouverte au survol (ou au focus) de l'élément enfant ; elle reste ouverte quand la souris y entre, par une zone de tolérance. */
export function Bulle({ contenu, placement = "bottom-start", libelle, children }: ProprietesBulle) {
  const [ouverte, setOuverte] = useState(false);
  const nodeId = useFloatingNodeId();
  const { refs, floatingStyles, context, placement: place } = useFloating({ nodeId, open: ouverte, onOpenChange: setOuverte, placement, ...placementCouche(8) });
  const { getReferenceProps, getFloatingProps } = useInteractions([useHover(context, { delay: { open: delai.bulle, close: delai.bulleFermeture }, handleClose: safePolygon() }), useFocus(context), useDismiss(context), useRole(context, { role: "dialog" })]);
  const ref = useMergeRefs([refs.setReference, children.props.ref]);
  return (
    <>
      {cloneElement(children, getReferenceProps({ ...children.props, ref }))}
      <FloatingNode id={nodeId}>
        <FloatingPortal>
          <AnimatePresence>
            {ouverte && (
              <div ref={refs.setFloating} className="couche" style={floatingStyles} aria-label={libelle} {...getFloatingProps()}>
                <motion.div className="bulle" style={{ transformOrigin: origineDe(place) }} variants={naissance} initial="cache" animate="visible" exit="sortie">{contenu}</motion.div>
              </div>
            )}
          </AnimatePresence>
        </FloatingPortal>
      </FloatingNode>
    </>
  );
}

export interface ProprietesBulleAncree {
  /** Élément sur lequel la carte se pose (une cellule) ; null la ferme. */
  ancre: Element | null;
  /** Demande de fermeture : la souris a quitté l'ancre et la carte, Échap, clic ailleurs. */
  onFermer: () => void;
  placement?: Placement;
  libelle: string;
  children: ReactNode;
}

const marge = 6;
const contient = (cadre: DOMRect, x: number, y: number) => x >= cadre.left - marge && x <= cadre.right + marge && y >= cadre.top - marge && y <= cadre.bottom + marge;

/** Carte posée sur une ancre fournie par l'appelant : d'une ancre à la voisine, elle glisse au lieu de se fermer et de se rouvrir. Elle reste ouverte tant que la souris est sur l'ancre, sur la carte ou entre les deux. */
export function BulleAncree({ ancre, onFermer, placement = "right-start", libelle, children }: ProprietesBulleAncree) {
  const ouverte = ancre !== null;
  const reduit = useMouvementReduit();
  const nodeId = useFloatingNodeId();
  const { refs, x, y, strategy, context, placement: place, isPositioned } = useFloating({ nodeId, open: ouverte, onOpenChange: (etat) => { if (!etat) onFermer(); }, elements: { reference: ancre }, placement, whileElementsMounted: autoUpdate, middleware: [offset(8), flip({ padding: 8 }), shift({ padding: 8 })] });
  const { getFloatingProps } = useInteractions([useDismiss(context), useRole(context, { role: "dialog" })]);
  const gauche = useMotionValue(0);
  const haut = useMotionValue(0);
  const posee = useRef(false);
  // Première position : posée sans mouvement ; les suivantes : la carte glisse en ressort.
  useEffect(() => {
    if (!ouverte) {
      posee.current = false;
      return;
    }
    if (!isPositioned) return;
    if (!posee.current || reduit) {
      gauche.jump(x);
      haut.jump(y);
      posee.current = true;
      return;
    }
    const glissements = [animate(gauche, x, ressortSouple), animate(haut, y, ressortSouple)];
    return () => glissements.forEach((glissement) => glissement.stop());
  }, [ouverte, isPositioned, x, y]);
  // Zone de tolérance : le rectangle qui englobe l'ancre et la carte.
  useEffect(() => {
    if (!ancre) return;
    let minuterie = 0;
    const suivre = (evenement: PointerEvent) => {
      const carte = refs.floating.current;
      const a = ancre.getBoundingClientRect();
      const englobe = carte ? carte.getBoundingClientRect() : a;
      const zone = new DOMRect(Math.min(a.left, englobe.left), Math.min(a.top, englobe.top), Math.max(a.right, englobe.right) - Math.min(a.left, englobe.left), Math.max(a.bottom, englobe.bottom) - Math.min(a.top, englobe.top));
      window.clearTimeout(minuterie);
      if (!contient(zone, evenement.clientX, evenement.clientY)) minuterie = window.setTimeout(onFermer, delai.bulleFermeture);
    };
    document.addEventListener("pointermove", suivre);
    return () => {
      window.clearTimeout(minuterie);
      document.removeEventListener("pointermove", suivre);
    };
  }, [ancre, onFermer]);
  return (
    <FloatingNode id={nodeId}>
      <FloatingPortal>
        <AnimatePresence>
          {ouverte && (
            <motion.div ref={refs.setFloating} className="couche" style={{ position: strategy, top: 0, left: 0, x: gauche, y: haut, visibility: isPositioned ? "visible" : "hidden" }} aria-label={libelle} {...getFloatingProps()}>
              <motion.div className="bulle" style={{ transformOrigin: origineDe(place) }} variants={naissance} initial="cache" animate="visible" exit="sortie">{children}</motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </FloatingPortal>
    </FloatingNode>
  );
}
