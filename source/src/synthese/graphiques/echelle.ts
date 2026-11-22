// Échelles des graphiques : graduations rondes et nombres abrégés en français.

const unites = [[1e9, "Md"], [1e6, "M"], [1e3, "k"]] as const;
const chiffres = new Intl.NumberFormat("fr-FR", { maximumSignificantDigits: 3 });

/** Nombre abrégé en français, trois chiffres significatifs au plus : 950, 12,4 k, 3,1 M, 2,5 Md ; espace insécable avant l'unité. */
export function abreger(n: number): string {
  // L'unité se choisit après l'arrondi : 999 950 devient 1 M, pas 1 000 k.
  const arrondi = Number(Math.abs(n).toPrecision(3));
  if (arrondi === 0) return "0";
  const unite = unites.find(([seuil]) => arrondi >= seuil);
  const texte = unite ? `${chiffres.format(arrondi / unite[0])} ${unite[1]}` : chiffres.format(arrondi);
  return (n < 0 ? "-" : "") + texte;
}

/** Pas rond (1, 2, 2,5 ou 5 fois une puissance de dix) qui découpe `etendue` en `cible` intervalles au plus. */
function pasRond(etendue: number, cible: number): number {
  const brut = etendue / cible, puissance = 10 ** Math.floor(Math.log10(brut));
  return [1, 2, 2.5, 5, 10].map((k) => k * puissance).find((pas) => pas >= brut * (1 - 1e-9)) ?? 10 * puissance;
}

/** Graduations rondes qui couvrent [min, max] ; zéro en fait partie dès que l'intervalle le contient ; un intervalle nul est élargi. */
export function graduations(min: number, max: number, cible = 5): number[] {
  if (min === max) return min === 0 ? [0, 1] : graduations(min - Math.abs(min) / 10, max + Math.abs(max) / 10, cible);
  const pas = pasRond(max - min, cible);
  const premier = Math.floor(min / pas + 1e-9), dernier = Math.ceil(max / pas - 1e-9);
  // toPrecision efface les restes binaires (0,30000000000000004) sans toucher aux valeurs rondes.
  return Array.from({ length: dernier - premier + 1 }, (_, i) => Number(((premier + i) * pas).toPrecision(12)) || 0);
}

/** Graduations les plus fines dont les libellés ne se chevauchent pas sur `longueur` px ; `encombrement` : place d'un libellé le long de l'axe ; `axe` : écriture d'une graduation (abrégée par défaut). */
export function graduationsLisibles(min: number, max: number, longueur: number, encombrement: (libelle: string) => number, exact: (n: number) => string, axe: (n: number) => string = abreger): { valeurs: number[]; libelles: string[] } {
  for (let cible = 6; cible > 1; cible--) {
    const valeurs = graduations(min, max, cible), libelles = libellesAxe(valeurs, exact, axe);
    if (libelles.every((l) => encombrement(l) + 8 <= longueur / (valeurs.length - 1))) return { valeurs, libelles };
  }
  const valeurs = graduations(min, max, 1);
  return { valeurs, libelles: libellesAxe(valeurs, exact, axe) };
}

/** Libellés d'un axe écrits par `axe` (abrégés par défaut), sauf si deux d'entre eux se confondent (1 002 000 et 1 004 000 font tous deux 1 M) ; alors la valeur exacte. */
export function libellesAxe(valeurs: number[], exact: (n: number) => string, axe: (n: number) => string = abreger): string[] {
  const courts = valeurs.map(axe);
  return new Set(courts).size === courts.length ? courts : valeurs.map(exact);
}
