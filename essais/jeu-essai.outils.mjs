// Outils partagés du générateur de jeu d'essai : aléa à graine fixe, dates d'Excel, valeurs au contrat de types.ts, constantes du projet ATLAS.

/** Aléa à graine fixe (mulberry32) : relancé, le générateur refait le jeu à l'identique. */
export function alea(graine) {
  let a = graine;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const arrondi = (x, n = 1) => Math.round(x * 10 ** n) / 10 ** n;
export const entre = (h, min, max) => min + h() * (max - min);
export const choix = (h, liste) => liste[Math.floor(h() * liste.length)];
/** Numéro de série d'Excel (calendrier 1900). */
export const serie = (a, m, j) => (Date.UTC(a, m - 1, j) - Date.UTC(1899, 11, 30)) / 86400000;
export const iso = (s) => new Date(Date.UTC(1899, 11, 30) + s * 86400000).toISOString().slice(0, 10);
export const lettre = (n) => (n > 26 ? String.fromCharCode(64 + Math.floor((n - 1) / 26)) : "") + String.fromCharCode(65 + ((n - 1) % 26));

/** Valeur au contrat de types.ts : dates et durées en numéro de série. */
export const valeur = (x) => (x === null || x === undefined ? { t: "vide" } : typeof x === "number" ? { t: "nombre", v: x } : typeof x === "string" ? { t: "texte", v: x } : typeof x === "boolean" ? { t: "bool", v: x } : { t: "erreur", v: x.erreur });

export const PERSONNES = ["Claire Montet", "Hugo Lassalle", "Inès Barral", "Marc Tessier", "Sophie Garnier", "Yann Le Corre", "Nadia Ferhat", "Paul Vasseur", "Léa Dumont", "Olivier Ribes"];
export const KE = "#,##0.0 \"k€\"";
export const VERSIONS = [{ v: 8, mois: "août 2026", au: "31/08/2026" }, { v: 9, mois: "septembre 2026", au: "30/09/2026" }, { v: 10, mois: "octobre 2026", au: "31/10/2026" }];
