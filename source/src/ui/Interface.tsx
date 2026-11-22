// Racine du système d'interface : mouvement selon la préférence (ou le système), arbre des couches (Échap ferme celle du dessus), groupe de délai des infobulles, messages.
import { FloatingDelayGroup, FloatingTree } from "@floating-ui/react";
import { MotionConfig } from "motion/react";
import { useEffect, type ReactNode } from "react";
import { Messages } from "./Messages";
import { choixMouvement, cleMouvement, delai } from "./mouvement";
import { usePreference } from "./preferences";

const POUR_MOTION = { systeme: "user", reduit: "always", complet: "never" } as const;

/** À poser une fois, autour de toute l'application. */
export function FournisseurInterface({ children }: { children: ReactNode }) {
  const [lu] = usePreference(cleMouvement, "systeme");
  const choix = choixMouvement(lu);
  // Racine marquée comme pour l'habillage : theme.css et les feuilles de ui\ lisent `data-mouvement`.
  useEffect(() => {
    const racine = document.documentElement;
    if (choix === "systeme") delete racine.dataset.mouvement;
    else racine.dataset.mouvement = choix;
  }, [choix]);
  return (
    <MotionConfig reducedMotion={POUR_MOTION[choix]}>
      <FloatingTree>
        <FloatingDelayGroup delay={{ open: delai.infobulle, close: delai.infobulleFermeture }} timeoutMs={delai.groupeInfobulles}>
          <Messages>{children}</Messages>
        </FloatingDelayGroup>
      </FloatingTree>
    </MotionConfig>
  );
}
