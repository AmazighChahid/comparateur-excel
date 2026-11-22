// Contraste d'un texte sur son fond (WCAG) et correction d'un texte illisible dans l'habillage sombre.
// La construction raccourcit les couleurs des feuilles de style (#FFFFFF devient #fff) et getComputedStyle peut rendre rgb(…) : toutes ces formes sont lues. La transparence d'un rgba(…) est ignorée.
export const canaux = (couleur: string): number[] => {
  const texte = couleur.trim();
  const hex = /^#?([0-9a-f]{6}|[0-9a-f]{3})(?:[0-9a-f]{2}|[0-9a-f])?$/i.exec(texte);
  if (hex) {
    const long = hex[1].length === 3 ? [...hex[1]].map((c) => c + c).join("") : hex[1];
    return [0, 2, 4].map((i) => parseInt(long.slice(i, i + 2), 16));
  }
  const rgb = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)\s*(?:[,/]\s*[\d.]+%?\s*)?\)$/i.exec(texte);
  if (rgb) return [rgb[1], rgb[2], rgb[3]].map((v) => Math.round(Math.min(255, Number(v))));
  throw new Error(`Couleur illisible : « ${couleur} » (attendu #RRGGBB, #RGB, rgb(…) ou rgba(…))`);
};

const lineaire = (c: number) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4);

export const luminance = (hex: string): number => {
  const [r, v, b] = canaux(hex).map(lineaire);
  return 0.2126 * r + 0.7152 * v + 0.0722 * b;
};

export const contraste = (a: string, b: string): number => {
  const [clair, fonce] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (clair + 0.05) / (fonce + 0.05);
};

/** Mélange de `a` vers `b` à la part `t` (0 = a, 1 = b). */
export const melanger = (a: string, b: string, t: number): string => {
  const ca = canaux(a), cb = canaux(b);
  return "#" + ca.map((c, i) => Math.round(c + (cb[i] - c) * t).toString(16).padStart(2, "0")).join("").toUpperCase();
};

const corriges = new Map<string, string>();

/** Texte gardé si son contraste avec le fond atteint 3 ; sinon éclairci ou assombri, au plus juste, jusqu'à 4,5. */
export function lisible(texte: string, fond: string): string {
  const cle = texte + fond;
  const connu = corriges.get(cle);
  if (connu) return connu;
  let resultat = texte;
  if (contraste(texte, fond) < 3) {
    const cible = contraste("#FFFFFF", fond) >= contraste("#000000", fond) ? "#FFFFFF" : "#000000";
    let bas = 0, haut = 1;
    for (let k = 0; k < 12; k++) {
      const milieu = (bas + haut) / 2;
      if (contraste(melanger(texte, cible, milieu), fond) >= 4.5) haut = milieu;
      else bas = milieu;
    }
    resultat = melanger(texte, cible, haut);
  }
  corriges.set(cle, resultat);
  return resultat;
}
