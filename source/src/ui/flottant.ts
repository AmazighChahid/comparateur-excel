// Briques communes des couches flottantes (Floating UI) : origine de l'échelle sur l'ancre, réglages de placement.
import { autoUpdate, flip, offset, shift, type Placement } from "@floating-ui/react";

const opposes: Record<string, string> = { top: "bottom", bottom: "top", left: "right", right: "left" };

/** Origine de `transform` qui fait naître la couche du côté de son ancre (« bottom-start » : coin haut gauche). */
export function origineDe(placement: Placement): string {
  const cote = placement.split("-")[0];
  const alignement = placement.endsWith("-start") ? "debut" : placement.endsWith("-end") ? "fin" : "centre";
  const vertical = cote === "top" || cote === "bottom";
  const travers = alignement === "centre" ? "center" : alignement === "debut" ? (vertical ? "left" : "top") : vertical ? "right" : "bottom";
  const oppose = opposes[cote];
  return vertical ? `${travers} ${oppose}` : `${oppose} ${travers}`;
}

/** Réglages de placement d'une couche : écart à l'ancre, retournement et glissement pour rester dans la fenêtre, suivi au défilement. */
export const placementCouche = (ecart: number) => ({ middleware: [offset(ecart), flip({ padding: 8 }), shift({ padding: 8 })], whileElementsMounted: autoUpdate });
