// Mise en forme effective d'une cellule : couche du style de tableau, puis mise en forme directe par-dessus, couleurs résolues.
import type { Bordure, RenduMfc, StyleCellule } from "../types";
import { melanger, resoudre, type CouleurXl } from "./couleurs";

export interface BordXl { style?: string; color?: CouleurXl }
export type FondXl = { type: "pattern"; pattern?: string; fgColor?: CouleurXl; bgColor?: CouleurXl } | { type: "gradient"; stops: { position: number; color: CouleurXl }[] };

/** Style tel qu'ExcelJS le rend pour une cellule, ou tel que le XML le porte pour un format différentiel (dxf). */
export interface StyleXl {
  numFmt?: string;
  font?: { name?: string; size?: number; bold?: boolean; italic?: boolean; underline?: boolean | string; strike?: boolean; color?: CouleurXl };
  fill?: FondXl;
  border?: Partial<Record<"top" | "right" | "bottom" | "left" | "horizontal" | "vertical", BordXl>>;
  alignment?: { horizontal?: string; vertical?: string; wrapText?: boolean; indent?: number };
}

export type Cote = "haut" | "droite" | "bas" | "gauche";

/** Ce qu'une couche de mise en forme pose ; un champ absent laisse la couche du dessous. */
export interface Couche { fond?: string | null; couleur?: string | null; gras?: boolean; italique?: boolean; souligne?: boolean; barre?: boolean; bordures?: Partial<Record<Cote, Bordure>> }

export interface Contexte {
  theme: string[];
  /** Clé de la couleur de police du style Normal (`cleCouleur`). */
  clePolice: string;
  avertir: (message: string) => void;
}

export const cleCouleur = (c: CouleurXl | undefined): string => (c ? `${c.argb ?? ""}|${c.theme ?? ""}|${c.tint ?? ""}|${c.indexed ?? ""}` : "");

const TRAITS: Record<string, Bordure["trait"]> = { thin: "fin", medium: "moyen", thick: "epais", dotted: "pointille", hair: "pointille", dashed: "tirets", dashDot: "tirets", dashDotDot: "tirets", mediumDashed: "tirets", mediumDashDot: "tirets", mediumDashDotDot: "tirets", slantDashDot: "tirets", double: "double" };

/** Bordure d'Excel ; sans couleur, elle est noire comme dans Excel. */
export function bordure(b: BordXl | undefined, theme: string[]): Bordure | null {
  const trait = b?.style ? TRAITS[b.style] : undefined;
  return trait ? { trait, couleur: resoudre(b?.color, theme) ?? "#000000" } : null;
}

/** Part de la couleur du motif dans un fond tramé. */
const DENSITES: Record<string, number> = { darkGray: 0.75, mediumGray: 0.5, lightGray: 0.25, gray125: 0.125, gray0625: 0.0625 };

function fond(fill: FondXl | undefined, ctx: Contexte, dxf: boolean): string | null {
  if (!fill) return null;
  if (fill.type === "gradient") {
    ctx.avertir("Fond en dégradé rendu par sa première couleur.");
    return resoudre(fill.stops[0]?.color, ctx.theme);
  }
  // Dans un format différentiel, un fond uni sans motif déclaré porte sa couleur en bgColor.
  if (dxf && !fill.pattern) return resoudre(fill.bgColor ?? fill.fgColor, ctx.theme);
  if (!fill.pattern || fill.pattern === "none") return null;
  if (fill.pattern === "solid") return resoudre(fill.fgColor ?? fill.bgColor, ctx.theme);
  ctx.avertir("Fond à motif rendu par un mélange approché de ses deux couleurs.");
  const motif = resoudre(fill.fgColor, ctx.theme) ?? "#000000", dessous = resoudre(fill.bgColor, ctx.theme) ?? "#FFFFFF";
  return melanger(motif, dessous, DENSITES[fill.pattern] ?? (fill.pattern.startsWith("dark") ? 0.5 : 0.25));
}

const souligne = (u: boolean | string | undefined): boolean => u !== undefined && u !== false && u !== "none";

const ALIGN_H: Record<string, StyleCellule["alignH"]> = { left: "gauche", center: "centre", centerContinuous: "centre", right: "droite", fill: "gauche", justify: "gauche", distributed: "centre" };
const ALIGN_V: Record<string, StyleCellule["alignV"]> = { top: "haut", center: "milieu", middle: "milieu", bottom: "bas", justify: "haut", distributed: "milieu" };

/** Style effectif : la mise en forme directe l'emporte sur la couche du tableau ; une police sans couleur ou de la couleur du style Normal prend celle de la couche, ou l'automatique. */
export function styleCellule(style: StyleXl, couche: Couche, ctx: Contexte): StyleCellule {
  const police = style.font ?? {}, align = style.alignment ?? {}, bord = style.border ?? {};
  const cote = (b: BordXl | undefined, c: Cote) => bordure(b, ctx.theme) ?? couche.bordures?.[c] ?? null;
  return {
    police: police.name ?? null, taille: police.size ?? null,
    gras: !!police.bold || !!couche.gras, italique: !!police.italic || !!couche.italique, souligne: souligne(police.underline) || !!couche.souligne, barre: !!police.strike || !!couche.barre,
    couleur: !police.color || cleCouleur(police.color) === ctx.clePolice ? couche.couleur ?? null : resoudre(police.color, ctx.theme),
    fond: fond(style.fill, ctx, false) ?? couche.fond ?? null,
    bordures: { haut: cote(bord.top, "haut"), droite: cote(bord.right, "droite"), bas: cote(bord.bottom, "bas"), gauche: cote(bord.left, "gauche") },
    alignH: ALIGN_H[align.horizontal ?? ""] ?? "auto", alignV: ALIGN_V[align.vertical ?? ""] ?? "bas", renvoi: !!align.wrapText, retrait: align.indent ?? 0,
  };
}

/** Effet d'un format différentiel (dxf), pour la MFC et les styles de tableau du classeur : seuls les champs qu'il pose. */
export function renduDxf(style: StyleXl, ctx: Contexte): RenduMfc {
  const rendu: RenduMfc = {};
  const f = fond(style.fill, ctx, true), couleur = resoudre(style.font?.color, ctx.theme);
  if (f) rendu.fond = f;
  if (couleur) rendu.couleur = couleur;
  if (style.font?.bold !== undefined) rendu.gras = style.font.bold;
  if (style.font?.italic !== undefined) rendu.italique = style.font.italic;
  if (style.font?.underline !== undefined) rendu.souligne = souligne(style.font.underline);
  if (style.font?.strike !== undefined) rendu.barre = style.font.strike;
  return rendu;
}
