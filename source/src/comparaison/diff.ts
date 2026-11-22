// Différence mot à mot de deux textes longs : passages communs, retirés et ajoutés, par plus longue sous-suite commune.
import type { SegmentDiff } from "../types";

export function diffMots(avant: string, apres: string): SegmentDiff[] {
  // Les espaces sont des jetons à part : le texte se recompose à l'identique en joignant les segments.
  const a = avant.split(/(\s+)/).filter(Boolean);
  const b = apres.split(/(\s+)/).filter(Boolean);
  const suite = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) suite[i][j] = a[i] === b[j] ? suite[i + 1][j + 1] + 1 : Math.max(suite[i + 1][j], suite[i][j + 1]);
  const segments: SegmentDiff[] = [];
  const ajouter = (texte: string, sorte: SegmentDiff["sorte"]) => {
    const dernier = segments.at(-1);
    if (dernier?.sorte === sorte) dernier.texte += texte;
    else segments.push({ texte, sorte });
  };
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      ajouter(a[i++], "commun");
      j++;
    } else if (j >= b.length || (i < a.length && suite[i + 1][j] >= suite[i][j + 1])) ajouter(a[i++], "retrait");
    else ajouter(b[j++], "ajout");
  }
  return segments;
}
