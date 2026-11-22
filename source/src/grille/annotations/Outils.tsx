// Barre flottante de l'annotation choisie : couleur, texte, plan, duplication, suppression ; elle naît de l'annotation et la suit au défilement.
import { FloatingPortal, hide, useFloating } from "@floating-ui/react";
import { AnimatePresence, motion } from "motion/react";
import type { Annotation } from "../../types";
import { BoutonIcone, Infobulle, Menu, naissance, origineDe, placementCouche } from "../../ui";
import { COULEURS, styleCouleur } from "./modele";

export interface ActionsAnnotation {
  colorer(id: string, couleur: string): void;
  editer(id: string): void;
  dupliquer(id: string): void;
  premierPlan(id: string): void;
  arrierePlan(id: string): void;
  supprimer(id: string): void;
}

export function Outils({ element, annotation, actions }: { element: HTMLElement | null; annotation: Annotation | null; actions: ActionsAnnotation }) {
  const ouverte = !!element && !!annotation;
  const { middleware, whileElementsMounted } = placementCouche(10);
  const { refs, floatingStyles, placement, middlewareData } = useFloating({ open: ouverte, elements: { reference: element }, placement: "top", whileElementsMounted, middleware: [...middleware, hide()] });
  const cachee = middlewareData.hide?.referenceHidden === true;
  return (
    <FloatingPortal>
      <AnimatePresence>
        {ouverte && annotation && (
          <div ref={refs.setFloating} className="couche an-outils-couche" style={{ ...floatingStyles, visibility: cachee ? "hidden" : "visible" }}>
            <motion.div className="an-outils" role="toolbar" aria-label="Annotation choisie" data-essai="outils-annotation" style={{ transformOrigin: origineDe(placement) }} variants={naissance} initial="cache" animate="visible" exit="sortie" onPointerDown={(e) => e.stopPropagation()}>
              <div className="an-couleurs" role="radiogroup" aria-label="Couleur">
                {COULEURS.map((c) => (
                  <Infobulle key={c.jeton} contenu={c.libelle}>
                    <button type="button" role="radio" aria-checked={annotation.couleur === c.jeton} aria-label={c.libelle} className="an-pastille" data-couleur={c.jeton} style={styleCouleur(c.jeton)} onClick={() => actions.colorer(annotation.id, c.jeton)} />
                  </Infobulle>
                ))}
              </div>
              <span className="an-separateur" />
              {annotation.sorte !== "fleche" && <BoutonIcone icone="modifier" taille="petit" libelle="Modifier le texte" raccourci="Entrée" onClick={() => actions.editer(annotation.id)} />}
              <BoutonIcone icone="copier" taille="petit" libelle="Dupliquer" raccourci="Ctrl+D" onClick={() => actions.dupliquer(annotation.id)} />
              <Menu elements={[{ libelle: "Premier plan", raccourci: "Ctrl+Maj+↑", action: () => actions.premierPlan(annotation.id) }, { libelle: "Arrière-plan", raccourci: "Ctrl+Maj+↓", action: () => actions.arrierePlan(annotation.id) }]} placement="bottom-end">
                <BoutonIcone icone="points" taille="petit" libelle="Plan" />
              </Menu>
              <BoutonIcone icone="supprimer" taille="petit" libelle="Supprimer" raccourci="Suppr" onClick={() => actions.supprimer(annotation.id)} data-essai="supprimer-annotation" />
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </FloatingPortal>
  );
}
