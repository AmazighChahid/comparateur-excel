// Pose d'un widget demandée hors de la synthèse (palette de commandes) : l'éditeur affiché s'inscrit ; sans lui, la demande attend qu'il s'ouvre.
import type { SorteWidget } from "../types";

type Poseur = (sorte: SorteWidget) => void;
let poseur: Poseur | null = null;
let enAttente: SorteWidget | null = null;

/** Inscrit l'éditeur affiché et lui passe une demande en attente ; rend de quoi le désinscrire. */
export function inscrirePoseur(nouveau: Poseur): () => void {
  poseur = nouveau;
  if (enAttente) {
    const sorte = enAttente;
    enAttente = null;
    nouveau(sorte);
  }
  return () => { if (poseur === nouveau) poseur = null; };
}

/** Pose un widget de cette sorte au centre de la page affichée, comme le double-clic dans la carte «\u00a0Ajouter\u00a0» : il prend le focus, ou ouvre ses réglages s'il lui faut une source. Synthèse non affichée : la pose attend que l'éditeur s'ouvre (vue Synthèse, hors page figée). */
export function ajouterWidget(sorte: SorteWidget): void {
  if (poseur) poseur(sorte);
  else enAttente = sorte;
}
