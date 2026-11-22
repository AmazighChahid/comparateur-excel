// Adresses d'Excel : lettres de colonne et plages « B4:K38 », numérotées à partir de 1.

export interface Plage { l1: number; c1: number; l2: number; c2: number }

/** Numéro d'une colonne d'après ses lettres (« A » = 1, « AA » = 27). */
export const numeroColonne = (lettres: string): number => [...lettres.toUpperCase()].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0);

export function lettreColonne(numero: number): string {
  let lettres = "";
  for (let n = numero; n > 0; n = Math.floor((n - 1) / 26)) lettres = String.fromCharCode(65 + ((n - 1) % 26)) + lettres;
  return lettres;
}

/** Plage d'une référence « B4:K38 » ou « B4 » ; les « $ » sont ignorés. */
export function lirePlage(ref: string): Plage {
  const [debut, fin] = ref.replace(/\$/g, "").split(":");
  const cellule = (adresse: string) => {
    const m = /^([A-Z]+)(\d+)$/i.exec(adresse);
    if (!m) throw new Error(`Référence de cellule illisible : « ${ref} »`);
    return { l: Number(m[2]), c: numeroColonne(m[1]) };
  };
  const a = cellule(debut), b = cellule(fin ?? debut);
  return { l1: Math.min(a.l, b.l), c1: Math.min(a.c, b.c), l2: Math.max(a.l, b.l), c2: Math.max(a.c, b.c) };
}

export const dansPlage = (p: Plage, l: number, c: number): boolean => l >= p.l1 && l <= p.l2 && c >= p.c1 && c <= p.c2;
