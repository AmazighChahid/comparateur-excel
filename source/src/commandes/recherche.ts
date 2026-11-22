// Recherche de la palette : texte ramené sans accents ni casse, mots trouvés en entier, en début de mot, en sous-suite ou à une faute de frappe près ; score et passages à surligner.

/** Texte prêt à chercher : `plat` a la même longueur que `brut` (un caractère pour un), pour surligner au bon endroit. */
export interface Prepare { brut: string; plat: string; debuts: Set<number>; mots: string[] }

/** Passage trouvé dans le libellé : début inclus, fin exclue. */
export type Passage = [number, number];

export interface Correspondance { score: number; passages: Passage[] }

const lettre = /[\p{L}\p{N}]/u;

/** Sans accents, en minuscules, caractère par caractère (un caractère qui se décompose en plusieurs reste tel quel). */
function aplatir(texte: string): string {
  let plat = "";
  for (const c of texte) {
    const p = c.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
    plat += p.length === c.length ? p : c;
  }
  return plat;
}

export function preparer(texte: string): Prepare {
  const plat = aplatir(texte);
  const debuts = new Set<number>();
  for (let i = 0; i < plat.length; i++) if (lettre.test(plat[i]) && (i === 0 || !lettre.test(plat[i - 1]) || (/\p{Ll}/u.test(texte[i - 1]) && /\p{Lu}/u.test(texte[i])))) debuts.add(i);
  return { brut: texte, plat, debuts, mots: plat.split(/[^\p{L}\p{N}]+/u).filter(Boolean) };
}

/** Mots de la saisie, aplatis ; une saisie vide n'en a aucun. */
export const motsDe = (saisie: string): string[] => aplatir(saisie).split(/\s+/).filter(Boolean);

/** Distance de Damerau-Levenshtein bornée : vrai si une seule faute (lettre en trop, en moins, changée ou deux lettres inversées) sépare les deux mots. */
function uneFaute(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length] <= 1;
}

/** Un mot de la saisie retrouvé dans un mot du texte malgré une faute : le mot entier, ou son début de même longueur (à une lettre près). */
const procheDe = (mot: string, mots: string[]): boolean => mot.length >= 4 && mots.some((m) => [mot.length - 1, mot.length, mot.length + 1].some((n) => n <= m.length && uneFaute(mot, m.slice(0, n))));

/** Lettres du mot dans l'ordre, par morceaux qui commencent chacun un mot du texte : « tbri » trouve « T_Bilan Risques », « enr » ne trouve pas « engager ». */
function sousSuite(mot: string, texte: Prepare): Passage[] | null {
  for (const depart of texte.debuts) {
    if (texte.plat[depart] !== mot[0]) continue;
    const passages: Passage[] = [];
    let i = depart, k = 0;
    while (i < texte.plat.length && k < mot.length) {
      const dernier = passages.at(-1);
      if (texte.plat[i] === mot[k] && ((dernier && dernier[1] === i) || texte.debuts.has(i))) {
        if (dernier && dernier[1] === i) dernier[1] = i + 1;
        else passages.push([i, i + 1]);
        k++;
      }
      i++;
    }
    if (k === mot.length && passages.length <= 3) return passages;
  }
  return null;
}

/** Score d'un mot de la saisie dans un texte : d'autant plus fort qu'il est trouvé tôt, en début de mot, en entier. */
function chercherMot(mot: string, texte: Prepare): Correspondance | null {
  let meilleur: Correspondance | null = null;
  for (let i = texte.plat.indexOf(mot); i >= 0; i = texte.plat.indexOf(mot, i + 1)) {
    const fin = i + mot.length;
    const score = 100 + (texte.debuts.has(i) ? 40 : 0) + (i === 0 ? 20 : 0) + (fin === texte.plat.length || /\s/.test(texte.plat[fin]) ? 15 : 0) - Math.min(i, 30) / 3;
    if (!meilleur || score > meilleur.score) meilleur = { score, passages: [[i, fin]] };
  }
  if (meilleur) return meilleur;
  const suite = mot.length >= 2 ? sousSuite(mot, texte) : null;
  if (suite) return { score: 45 - suite.length * 8, passages: suite };
  return procheDe(mot, texte.mots) ? { score: 40, passages: [] } : null;
}

/** Correspondance de tous les mots de la saisie avec un libellé et ses mots-clés (moins pesants), ou null si un mot manque partout. */
export function evaluer(mots: string[], libelle: Prepare, cles: Prepare | null): Correspondance | null {
  let score = 0;
  const passages: Passage[] = [];
  for (const mot of mots) {
    const dans = chercherMot(mot, libelle);
    const ailleurs = cles ? chercherMot(mot, cles) : null;
    if (dans && (!ailleurs || dans.score >= ailleurs.score * 0.7)) {
      score += dans.score;
      passages.push(...dans.passages);
    } else if (ailleurs) score += ailleurs.score * 0.7;
    else return null;
  }
  return { score: score - libelle.brut.length / 10, passages: passages.sort((a, b) => a[0] - b[0]) };
}
