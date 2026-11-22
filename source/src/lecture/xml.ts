// Parties XML de l'archive qu'ExcelJS ne rend pas : tableaux et leur feuille, thème, formats différentiels (dxfs), styles de tableau du classeur.
import { strFromU8, unzipSync } from "fflate";
import { ORDRE_THEME, type CouleurXl } from "./couleurs";
import type { BordXl, StyleXl } from "./styles";

const ENTITES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'" };

/** Thème Office par défaut d'Excel, dans l'ordre d'Excel : il vaut pour un classeur sans partie de thème. */
const THEME_OFFICE = ["#FFFFFF", "#000000", "#E7E6E6", "#44546A", "#4472C4", "#ED7D31", "#A5A5A5", "#FFC000", "#5B9BD5", "#70AD47", "#0563C1", "#954F72"];

/** Texte XML décodé : entités, et échappements `_xHHHH_` d'Excel (saut de ligne dans un nom de colonne). */
export const decoder = (texte: string): string => decoderCaracteres(texte.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (tout, e: string) => (e[0] !== "#" ? ENTITES[e] ?? tout : String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1))))));

/** Caractères codés par OOXML dans les chaînes (« _x000a_ » : saut de ligne, « _x005F_ » : souligné), hexadécimal en majuscules ou minuscules ; lus de gauche à droite, « _x005F_x000a_ » reste le texte « _x000a_ ». */
export const decoderCaracteres = (texte: string): string => texte.replace(/_x([0-9A-Fa-f]{4})_/g, (_, h: string) => String.fromCharCode(parseInt(h, 16)));

/** Attributs d'une balise, sans préfixe d'espace de noms (`r:id` → `id`). */
export function attributs(balise: string): Record<string, string> {
  const resultat: Record<string, string> = {};
  for (const m of balise.matchAll(/([\w.:-]+)="([^"]*)"/g)) resultat[m[1].replace(/^[\w.-]+:/, "")] = decoder(m[2]);
  return resultat;
}

/** Attributs de chaque balise `nom`, quel que soit son préfixe, dans l'ordre du document. */
export const balises = (xml: string, nom: string): Record<string, string>[] => [...xml.matchAll(new RegExp(`<(?:\\w+:)?${nom}\\b([^>]*?)/?>`, "g"))].map((m) => attributs(m[1]));

/** Attributs et contenu de chaque bloc `<nom …>…</nom>` ou `<nom …/>` ; le préfixe fait partie du nom. */
export const blocs = (xml: string, nom: string): { attr: Record<string, string>; contenu: string }[] => [...xml.matchAll(new RegExp(`<${nom}\\b([^>]*?)(?:/>|>([\\s\\S]*?)</${nom}>)`, "g"))].map((m) => ({ attr: attributs(m[1]), contenu: m[2] ?? "" }));

export function couleurXml(attr: Record<string, string> | undefined): CouleurXl | undefined {
  if (!attr) return undefined;
  if (attr.rgb) return { argb: attr.rgb };
  if (attr.theme) return { theme: Number(attr.theme), tint: attr.tint ? Number(attr.tint) : undefined };
  if (attr.indexed) return { indexed: Number(attr.indexed) };
  return undefined;
}

export interface InfoStyleTableau { nom: string | null; premiereColonne: boolean; derniereColonne: boolean; bandesLignes: boolean; bandesColonnes: boolean }

/** Tableau structuré tel que sa partie XML le décrit ; `partie` : chemin du XML de sa feuille ; `insertion` : ligne vide d'un tableau sans données ; `filtre` : filtre actif. */
export interface TableXml { nom: string; feuille: string; partie: string; plage: string; entete: boolean; total: boolean; insertion: boolean; filtre: boolean; colonnes: string[]; style: InfoStyleTableau }

export interface Archive {
  parties: Record<string, Uint8Array>;
  tableaux: TableXml[];
  /** Couleurs du thème dans l'ordre d'Excel (`ORDRE_THEME`). */
  theme: string[];
  /** Couleur de la police du style Normal : une police de cette couleur suit l'habillage. */
  couleurPolice: CouleurXl | undefined;
  dxfs: StyleXl[];
  /** Styles de tableau du classeur : rang du dxf de chaque élément (« headerRow », « firstRowStripe »…). */
  stylesTableau: Record<string, Record<string, number>>;
}

export const texte = (parties: Record<string, Uint8Array>, chemin: string): string => (parties[chemin] ? strFromU8(parties[chemin]) : "");

function resoudreChemin(dossier: string, cible: string): string {
  if (cible.startsWith("/")) return cible.slice(1);
  const morceaux = dossier ? dossier.split("/") : [];
  for (const m of cible.split("/")) if (m === "..") morceaux.pop(); else if (m !== ".") morceaux.push(m);
  return morceaux.join("/");
}

/** Relations d'une partie : identifiant → type (dernier segment) et chemin de la cible. */
function relations(parties: Record<string, Uint8Array>, chemin: string): { id: string; type: string; cible: string }[] {
  const dossier = chemin.slice(0, chemin.lastIndexOf("/"));
  const fichier = chemin.slice(chemin.lastIndexOf("/") + 1);
  return balises(texte(parties, `${dossier}/_rels/${fichier}.rels`), "Relationship").map((r) => ({ id: r.Id, type: r.Type.slice(r.Type.lastIndexOf("/") + 1), cible: resoudreChemin(dossier, r.Target) }));
}

function lireTable(xml: string, feuille: string, partie: string): TableXml {
  const table = balises(xml, "table")[0] ?? {};
  const style = balises(xml, "tableStyleInfo")[0];
  return {
    nom: table.displayName || table.name, feuille, partie, plage: table.ref,
    entete: table.headerRowCount !== "0", total: Number(table.totalsRowCount ?? 0) > 0, insertion: table.insertRow === "1",
    filtre: blocs(xml, "filterColumn").some((f) => f.contenu.trim() !== ""),
    // Nom de colonne sur une ligne : un saut de ligne de l'en-tête (« CàT _x000a_(M€ courants) ») devient une espace.
    colonnes: balises(xml, "tableColumn").map((c) => c.name.replace(/\s*[\r\n]+\s*/g, " ").trim()),
    style: { nom: style?.name ?? null, premiereColonne: style?.showFirstColumn === "1", derniereColonne: style?.showLastColumn === "1", bandesLignes: style?.showRowStripes === "1", bandesColonnes: style?.showColumnStripes === "1" },
  };
}

const actif = (attr: Record<string, string> | undefined): boolean | undefined => (attr ? attr.val !== "0" && attr.val !== "false" : undefined);

/** Format différentiel (dxf) : police, fond et bordures, y compris les bordures intérieures d'un élément de style de tableau. */
export function lireDxf(xml: string): StyleXl {
  const police = blocs(xml, "font")[0]?.contenu;
  const fond = blocs(xml, "patternFill")[0];
  const bord = blocs(xml, "border")[0]?.contenu;
  const style: StyleXl = {};
  if (police !== undefined) {
    const souligne = balises(police, "u")[0];
    style.font = { bold: actif(balises(police, "b")[0]), italic: actif(balises(police, "i")[0]), strike: actif(balises(police, "strike")[0]), underline: souligne ? souligne.val !== "none" : undefined, color: couleurXml(balises(police, "color")[0]) };
  }
  if (fond) style.fill = { type: "pattern", pattern: fond.attr.patternType, fgColor: couleurXml(balises(fond.contenu, "fgColor")[0]), bgColor: couleurXml(balises(fond.contenu, "bgColor")[0]) };
  if (bord !== undefined) {
    const cote = (nom: string): BordXl | undefined => {
      const b = blocs(bord, nom)[0];
      return b?.attr.style ? { style: b.attr.style, color: couleurXml(balises(b.contenu, "color")[0]) } : undefined;
    };
    style.border = { top: cote("top"), right: cote("right"), bottom: cote("bottom"), left: cote("left"), horizontal: cote("horizontal"), vertical: cote("vertical") };
  }
  return style;
}

function lireTheme(xml: string): string[] {
  const couleurs: Record<string, string> = {};
  for (const m of xml.matchAll(/<(?:\w+:)?(dk1|lt1|dk2|lt2|accent[1-6]|hlink|folHlink)>\s*<(?:\w+:)?(?:srgbClr|sysClr)\b([^>]*?)\/?>/g)) {
    const attr = attributs(m[2]);
    couleurs[m[1]] = `#${(attr.lastClr ?? attr.val).toUpperCase()}`;
  }
  return ORDRE_THEME.map((nom, i) => couleurs[nom] ?? THEME_OFFICE[i]);
}

/** Lit les parties XML utiles de l'archive : tableaux dans l'ordre des feuilles, thème, dxfs, styles de tableau. */
export function lireArchive(octets: Uint8Array): Archive {
  const parties = unzipSync(octets, { filter: (f) => f.name.startsWith("xl/") && /\.(xml|rels)$/.test(f.name) && !f.name.endsWith("sharedStrings.xml") });
  const relsClasseur = relations(parties, "xl/workbook.xml");
  const cible = (type: string) => relsClasseur.find((r) => r.type === type)?.cible ?? "";
  const tableaux: TableXml[] = [];
  for (const feuille of balises(texte(parties, "xl/workbook.xml"), "sheet")) {
    const partie = relsClasseur.find((r) => r.id === feuille.id)?.cible ?? "";
    for (const r of relations(parties, partie)) if (r.type === "table") tableaux.push(lireTable(texte(parties, r.cible), feuille.name, partie));
  }
  const styles = texte(parties, cible("styles"));
  const policeNormale = blocs(blocs(styles, "fonts")[0]?.contenu ?? "", "font")[0]?.contenu ?? "";
  const stylesTableau: Record<string, Record<string, number>> = {};
  for (const s of blocs(styles, "tableStyle")) stylesTableau[s.attr.name] = Object.fromEntries(balises(s.contenu, "tableStyleElement").map((e) => [e.type, Number(e.dxfId)]));
  return {
    parties, tableaux, theme: lireTheme(texte(parties, cible("theme"))),
    couleurPolice: couleurXml(balises(policeNormale, "color")[0]),
    dxfs: blocs(blocs(styles, "dxfs")[0]?.contenu ?? "", "dxf").map((d) => lireDxf(d.contenu)), stylesTableau,
  };
}
