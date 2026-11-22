// Couleurs d'Excel en #RRGGBB : couleur directe, couleur du thème teintée, palette indexée d'origine.

/** Couleur telle qu'ExcelJS et le XML la portent ; aucun champ = automatique. */
export interface CouleurXl { argb?: string; theme?: number; tint?: number; indexed?: number }

/** Palette indexée d'origine d'Excel (indexedColors, 0 à 63) ; 64 et 65 sont les couleurs système, donc automatiques. */
const PALETTE = "000000 FFFFFF FF0000 00FF00 0000FF FFFF00 FF00FF 00FFFF 000000 FFFFFF FF0000 00FF00 0000FF FFFF00 FF00FF 00FFFF 800000 008000 000080 808000 800080 008080 C0C0C0 808080 9999FF 993366 FFFFCC CCFFFF 660066 FF8080 0066CC CCCCFF 000080 FF00FF FFFF00 00FFFF 800080 800000 008080 0000FF 00CCFF CCFFFF CCFFCC FFFF99 99CCFF FF99CC CC99FF FFCC99 3366FF 33CCCC 99CC00 FFCC00 FF9900 FF6600 666699 969696 003366 339966 003300 333300 993300 993366 333399 333333".split(" ");

/** Rang des couleurs du thème dans l'ordre d'Excel : clair 1 et foncé 1, puis clair 2 et foncé 2, sont permutés par rapport au XML. */
export const ORDRE_THEME = ["lt1", "dk1", "lt2", "dk2", "accent1", "accent2", "accent3", "accent4", "accent5", "accent6", "hlink", "folHlink"];

// Teinte : luminance en TSL entière de Windows (0 à 240), règle de l'attribut tint d'Excel. Luminance teintée tronquée, arrondie pour un gris : 39 teintes exactes sur 44 relevées dans les nuanciers Office 2007 et 2013, les autres à 2 points près.
const M = 240;

function versTsl(hex: string): [number, number, number] {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = Math.trunc(((max + min) * M + 255) / 510);
  if (max === min) return [0, 0, l];
  const s = l <= M / 2 ? Math.trunc(((max - min) * M + (max + min) / 2) / (max + min)) : Math.trunc(((max - min) * M + (510 - max - min) / 2) / (510 - max - min));
  const delta = (x: number) => Math.trunc(((max - x) * (M / 6) + (max - min) / 2) / (max - min));
  let h = r === max ? delta(b) - delta(g) : g === max ? M / 3 + delta(r) - delta(b) : (2 * M) / 3 + delta(g) - delta(r);
  if (h < 0) h += M;
  if (h > M) h -= M;
  return [h, s, l];
}

function deTsl(h: number, s: number, l: number): string {
  const octet = (x: number) => Math.min(255, Math.max(0, Math.round((x * 255) / M))).toString(16).padStart(2, "0");
  if (!s) return `#${octet(l).repeat(3)}`.toUpperCase();
  const m2 = l <= M / 2 ? Math.trunc((l * (M + s) + M / 2) / M) : l + s - Math.trunc((l * s + M / 2) / M);
  const m1 = 2 * l - m2;
  const canal = (t: number) => {
    const x = t < 0 ? t + M : t > M ? t - M : t;
    if (x < M / 6) return m1 + Math.trunc(((m2 - m1) * x + M / 12) / (M / 6));
    if (x < M / 2) return m2;
    if (x < (M * 2) / 3) return m1 + Math.trunc(((m2 - m1) * ((M * 2) / 3 - x) + M / 12) / (M / 6));
    return m1;
  };
  return `#${octet(canal(h + M / 3))}${octet(canal(h))}${octet(canal(h - M / 3))}`.toUpperCase();
}

/** Couleur éclaircie (teinte > 0) ou assombrie (teinte < 0) sur sa luminance. */
export function teinter(hex: string, teinte: number): string {
  if (!teinte) return hex;
  const [h, s, l] = versTsl(hex);
  const teintee = teinte < 0 ? l * (1 + teinte) : l * (1 - teinte) + M * teinte;
  return deTsl(h, s, s ? Math.trunc(teintee) : Math.round(teintee));
}

/** Couleur résolue ; null = automatique (absente, système, ou rang de thème inconnu). */
export function resoudre(couleur: CouleurXl | undefined, theme: string[]): string | null {
  if (!couleur) return null;
  if (couleur.argb) return `#${couleur.argb.slice(-6).toUpperCase()}`;
  if (couleur.theme !== undefined) {
    const base = theme[couleur.theme];
    return base ? teinter(base, couleur.tint ?? 0) : null;
  }
  if (couleur.indexed !== undefined) return PALETTE[couleur.indexed] ? `#${PALETTE[couleur.indexed]}` : null;
  return null;
}

/** Mélange de deux couleurs : `part` de la première, de 0 à 1. */
export function melanger(a: string, b: string, part: number): string {
  const canal = (i: number) => Math.round(parseInt(a.slice(i, i + 2), 16) * part + parseInt(b.slice(i, i + 2), 16) * (1 - part)).toString(16).padStart(2, "0");
  return `#${canal(1)}${canal(3)}${canal(5)}`.toUpperCase();
}
