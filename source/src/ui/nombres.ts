// Nombres à l'écran, en français : espace insécable des milliers, vrai signe moins, signe explicite au besoin.
const formats = new Map<string, Intl.NumberFormat>();

export interface OptionsNombre {
  decimales?: number;
  /** Signe toujours écrit (+12 / −5), zéro sans signe : lecture d'un écart. */
  signe?: boolean;
  unite?: string;
}

export function formaterNombre(valeur: number, { decimales = 0, signe = false, unite }: OptionsNombre = {}): string {
  const cle = `${decimales}|${signe}`;
  let format = formats.get(cle);
  if (!format) {
    format = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: decimales, maximumFractionDigits: decimales, signDisplay: signe ? "exceptZero" : "auto" });
    formats.set(cle, format);
  }
  // Intl sépare les milliers par l'espace fine U+202F, que les lecteurs prennent pour un nombre non groupé : U+00A0 à la place.
  const texte = format.format(valeur).replace(/ /g, " ").replace("-", "−");
  return unite ? `${texte} ${unite}` : texte;
}

/** Lit un nombre saisi à la française (« 1 234,5 », « -3 ») ; vide : null ; illisible : NaN. */
export function lireNombre(texte: string): number | null {
  const net = texte.replace(/[\s  ]/g, "").replace(",", ".").replace("−", "-");
  if (net === "") return null;
  return /^[-+]?(\d+\.?\d*|\.\d+)$/.test(net) ? Number(net) : Number.NaN;
}
