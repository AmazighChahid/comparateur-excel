// Mesure du texte des graphiques : un libellé se tronque avant de déborder.

let toile: CanvasRenderingContext2D | null = null;

/** Police d'un texte de graphique, pour la mesure. */
export const police = (famille: string, taille: number, graisse = 400) => `${graisse} ${taille}px ${famille}`;

/** Largeur en pixels d'un texte dans une police. */
export function mesurer(texte: string, fonte: string): number {
  toile ??= document.createElement("canvas").getContext("2d");
  if (!toile) throw new Error("Mesure du texte impossible\u00a0: le navigateur refuse le contexte 2D d'un canevas.");
  toile.font = fonte;
  return toile.measureText(texte).width;
}

/** Texte raccourci par des points de suspension pour tenir dans `largeur` ; vide s'il ne tient pas même ainsi. */
export function tronquer(texte: string, largeur: number, fonte: string): string {
  if (mesurer(texte, fonte) <= largeur) return texte;
  let n = texte.length - 1;
  while (n > 0 && mesurer(texte.slice(0, n).trimEnd() + "…", fonte) > largeur) n--;
  return n > 0 ? texte.slice(0, n).trimEnd() + "…" : "";
}
