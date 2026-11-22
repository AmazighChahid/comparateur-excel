// Couche de l'aide ouverte (raccourcis, mode d'emploi, préférences, à propos) et visite demandée : un état partagé par la barre, la palette et le clavier.
import { useSyncExternalStore } from "react";

export type CoucheAide = "raccourcis" | "aide" | "preferences" | "apropos";

interface EtatAide {
  couche: CoucheAide | null;
  /** Compte des demandes de visite : chaque demande la rejoue dès que l'écran de revue est affiché. */
  visite: number;
}

let etat: EtatAide = { couche: null, visite: 0 };
const abonnes = new Set<() => void>();

const poser = (suivant: EtatAide) => {
  etat = suivant;
  abonnes.forEach((rappel) => rappel());
};

const abonner = (rappel: () => void) => {
  abonnes.add(rappel);
  return () => { abonnes.delete(rappel); };
};

export const useEtatAide = (): EtatAide => useSyncExternalStore(abonner, () => etat);

/** Ouvre une couche de l'aide ; null la ferme. */
export const ouvrirAide = (couche: CoucheAide | null) => poser({ ...etat, couche });

/** Rejoue la visite guidée : tout de suite sur l'écran de revue, sinon à la prochaine revue ouverte. */
export const rejouerVisite = () => poser({ couche: null, visite: etat.visite + 1 });
