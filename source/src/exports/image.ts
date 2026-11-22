// Image PNG d'un élément de la page, à l'échelle 2 pour une diapositive ; un élément défilé est rendu tel qu'il paraît à l'écran.
import { toBlob } from "html-to-image";

/** Image PNG d'un élément de la page. */
export async function imageDe(element: HTMLElement): Promise<Blob> {
  const { clientWidth: largeur, clientHeight: hauteur, scrollTop: haut, scrollLeft: gauche } = element;
  // Le clone est rendu à son origine de défilement : on le décale d'autant sans en faire un conteneur de défilement (overflow: clip), pour que les en-têtes et colonnes collants restent en place.
  // Le clone recopie aussi les marges logiques calculées (margin-inline-start…), qui l'emportent sur margin-left : on pose les deux (sonde dans Edge).
  const decalage = { marginTop: `${-haut}px`, marginBlockStart: `${-haut}px`, marginLeft: `${-gauche}px`, marginInlineStart: `${-gauche}px` };
  const defile = haut > 0 || gauche > 0 ? { width: largeur, height: hauteur, style: { width: `${largeur + gauche}px`, height: `${hauteur + haut}px`, overflow: "clip", ...decalage } } : {};
  const image = await toBlob(element, { pixelRatio: 2, backgroundColor: getComputedStyle(document.body).backgroundColor, skipFonts: true, ...defile });
  if (!image) throw new Error(`Image de la vue\u00a0: le navigateur n'a rendu aucune image (élément ${element.tagName.toLowerCase()}.${element.className}, ${largeur} × ${hauteur} px).`);
  return image;
}
