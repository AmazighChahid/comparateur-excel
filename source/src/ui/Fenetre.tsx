// Fenêtre modale : voile, focus piégé puis rendu au déclencheur (à défaut, à la zone principale), Échap et clic sur le voile ferment, entrée en ressort.
import { FloatingFocusManager, FloatingNode, FloatingPortal, useDismiss, useFloating, useFloatingNodeId, useInteractions, useRole } from "@floating-ui/react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useId, useRef, type ReactNode, type RefObject } from "react";
import { BoutonIcone } from "./Bouton";
import { transitionSortie, transitionSouple, fondu } from "./mouvement";

export interface ProprietesFenetre {
  ouverte: boolean;
  onFermer: () => void;
  titre: string;
  description?: ReactNode;
  children: ReactNode;
  /** Boutons du pied, l'action principale en dernier. */
  pied?: ReactNode;
  largeur?: number;
  /** Élément qui reçoit le focus à l'ouverture ; à défaut, le premier élément atteignable. */
  focusInitial?: RefObject<HTMLElement | null>;
}

/** Focus rendu à la fermeture : à l'élément qui a ouvert la fenêtre ; s'il n'existe plus ou ne le prend pas, à la zone principale de l'écran (<main>), sans anneau ni infobulle, jamais au premier bouton de la page. */
function rendreLeFocus(ouvreur: HTMLElement | null) {
  if (ouvreur?.isConnected && ouvreur !== document.body) {
    ouvreur.focus({ preventScroll: true });
    if (document.activeElement === ouvreur) return;
  }
  const zone = document.querySelector("main");
  if (!zone) return;
  // Focalisable le temps d'être quittée : un clic dans la zone ne la focalise pas ensuite.
  if (!zone.hasAttribute("tabindex")) {
    zone.tabIndex = -1;
    zone.addEventListener("blur", () => zone.removeAttribute("tabindex"), { once: true });
  }
  zone.focus({ preventScroll: true });
}

/** Rend le focus quand la fenêtre a quitté la page (fin de sa sortie), une fois le piège de focus de Floating UI levé ; rien si une autre couche l'a pris pendant la sortie (focus ailleurs que sur body). */
function RetourDuFocus({ ouvreur }: { ouvreur: RefObject<HTMLElement | null> }) {
  useEffect(() => () => queueMicrotask(() => { if (!document.activeElement || document.activeElement === document.body) rendreLeFocus(ouvreur.current); }), [ouvreur]);
  return null;
}

export function Fenetre({ ouverte, onFermer, titre, description, children, pied, largeur = 520, focusInitial }: ProprietesFenetre) {
  const idTitre = useId();
  const idDescription = useId();
  // Élément actif à l'ouverture, relevé avant que la fenêtre ne prenne le focus : il le retrouve à la fermeture, même si une liste ouverte dans la fenêtre l'a déplacé entre-temps.
  const retour = useRef<HTMLElement | null>(null);
  const etaitOuverte = useRef(false);
  if (ouverte && !etaitOuverte.current && document.activeElement instanceof HTMLElement) retour.current = document.activeElement;
  etaitOuverte.current = ouverte;
  const nodeId = useFloatingNodeId();
  const { refs, context } = useFloating({ nodeId, open: ouverte, onOpenChange: (etat) => { if (!etat) onFermer(); } });
  const { getFloatingProps } = useInteractions([useDismiss(context, { outsidePressEvent: "mousedown" }), useRole(context, { role: "dialog" })]);
  return (
    <FloatingNode id={nodeId}>
      <FloatingPortal>
        <AnimatePresence>
          {ouverte && (
            <motion.div key="voile" className="voile" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: fondu }} exit={{ opacity: 0, transition: transitionSortie }}>
              <FloatingFocusManager context={context} initialFocus={focusInitial ?? 0} returnFocus={false}>
                <motion.div ref={refs.setFloating} className="fenetre" style={{ width: largeur }} aria-labelledby={idTitre} aria-describedby={description ? idDescription : undefined} initial={{ opacity: 0, scale: 0.96, y: 12 }} animate={{ opacity: 1, scale: 1, y: 0, transition: transitionSouple }} exit={{ opacity: 0, scale: 0.98, y: 6, transition: transitionSortie }} {...getFloatingProps()}>
                  <header className="fenetre-entete">
                    <h2 id={idTitre}>{titre}</h2>
                    {description && <p id={idDescription}>{description}</p>}
                  </header>
                  <div className="fenetre-corps">{children}</div>
                  {pied && <footer className="fenetre-pied">{pied}</footer>}
                  <BoutonIcone className="fenetre-fermer" icone="fermer" libelle="Fermer" raccourci="Échap" onClick={onFermer} />
                  <RetourDuFocus ouvreur={retour} />
                </motion.div>
              </FloatingFocusManager>
            </motion.div>
          )}
        </AnimatePresence>
      </FloatingPortal>
    </FloatingNode>
  );
}
