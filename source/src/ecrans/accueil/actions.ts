// Actions de l'accueil offertes à la palette : « Ajouter des classeurs… » (choix de plusieurs fichiers) et « Essayer avec l'exemple » ; posées par les composants à l'écran, absentes sinon.
type Action = (() => void) | null;
let ajout: Action = null;
let exemple: Action = null;

export const poserAjout = (action: Action) => { ajout = action; };
export const poserExemple = (action: Action) => { exemple = action; };
export const ajoutDisponible = (): boolean => ajout !== null;
export const exempleDisponible = (): boolean => exemple !== null;

/** Ouvre le choix de fichiers de « Ajouter des classeurs… » (geste de l'utilisateur requis : clic ou Entrée dans la palette) ; erreur si le bouton n'est pas à l'écran. */
export function ajouterDesClasseurs(): void {
  if (!ajout) throw new Error("«\u00a0Ajouter des classeurs…\u00a0» n'est pas à l'écran.");
  ajout();
}

/** Ouvre la revue de démonstration, comme « Essayer avec l'exemple » ; erreur si l'exemple n'est pas proposé. */
export function essayerAvecLExemple(): void {
  if (!exemple) throw new Error("La revue de démonstration n'est pas proposée sur ce poste.");
  exemple();
}
