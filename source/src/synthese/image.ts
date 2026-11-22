// Image déposée ou collée : réduite à 1 600 px de large, réencodée, gardée dans la revue en adresse data: de 400 Ko au plus, sinon refusée avec le motif.
const LARGEUR_MAX = 1600;
const POIDS_MAX = 400 * 1024;

export interface ImageReduite { donnees: string; largeur: number; hauteur: number; poids: number }

const ko = (octets: number) => `${Math.round(octets / 1024).toLocaleString("fr-FR")} Ko`;

/** Lit l'image, la réduit et la réencode en WebP ; lève une erreur en clair si elle est illisible ou trop lourde. */
export async function reduireImage(fichier: Blob, nom: string): Promise<ImageReduite> {
  if (!fichier.type.startsWith("image/")) throw new Error(`«\u00a0${nom}\u00a0» n'est pas une image\u00a0: seules les images (PNG, JPEG, GIF, WebP, SVG) se posent sur la page.`);
  const adresse = URL.createObjectURL(fichier);
  try {
    const image = new Image();
    image.src = adresse;
    await image.decode().catch((raison: unknown) => { throw new Error(`Image «\u00a0${nom}\u00a0» illisible\u00a0: ${raison instanceof Error ? raison.message : String(raison)}`); });
    const naturelle = { largeur: image.naturalWidth || 800, hauteur: image.naturalHeight || 600 };
    const echelle = Math.min(1, LARGEUR_MAX / naturelle.largeur);
    const largeur = Math.round(naturelle.largeur * echelle), hauteur = Math.round(naturelle.hauteur * echelle);
    const toile = document.createElement("canvas");
    toile.width = largeur;
    toile.height = hauteur;
    const contexte = toile.getContext("2d");
    if (!contexte) throw new Error(`Image «\u00a0${nom}\u00a0»\u00a0: le navigateur refuse le contexte 2D d'un canevas.`);
    contexte.drawImage(image, 0, 0, largeur, hauteur);
    const blob = await new Promise<Blob | null>((fin) => toile.toBlob(fin, "image/webp", 0.86));
    if (!blob) throw new Error(`Image «\u00a0${nom}\u00a0»\u00a0: le navigateur n'a pas su la réencoder.`);
    if (blob.size > POIDS_MAX) throw new Error(`Image «\u00a0${nom}\u00a0» trop lourde\u00a0: ${ko(blob.size)} une fois réduite à ${largeur} px de large, pour 400 Ko au plus. Recadrez-la ou allégez-la avant de la poser.`);
    const donnees = await new Promise<string>((fin, echec) => {
      const lecteur = new FileReader();
      lecteur.onload = () => (typeof lecteur.result === "string" ? fin(lecteur.result) : echec(new Error(`Image «\u00a0${nom}\u00a0»\u00a0: lecture inattendue.`)));
      lecteur.onerror = () => echec(new Error(`Image «\u00a0${nom}\u00a0»\u00a0: ${lecteur.error?.message ?? "lecture impossible"}`));
      lecteur.readAsDataURL(blob);
    });
    return { donnees, largeur, hauteur, poids: blob.size };
  } finally {
    URL.revokeObjectURL(adresse);
  }
}
