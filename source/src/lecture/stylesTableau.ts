// Styles de tableau : styles intégrés d'Excel approchés par famille avec les couleurs du thème, styles du classeur lus dans ses dxfs.
import type { Bordure, RenduMfc, TableauLu } from "../types";
import { teinter } from "./couleurs";
import { bordure, renduDxf, type Contexte, type Cote, type Couche } from "./styles";
import type { Archive, InfoStyleTableau } from "./xml";

type Bord = "top" | "right" | "bottom" | "left" | "horizontal" | "vertical";
const BORDS: Bord[] = ["top", "right", "bottom", "left", "horizontal", "vertical"];

/** Élément d'un style de tableau ; `bords` : bordures du contour de l'élément et, `horizontal` et `vertical`, de ses traits intérieurs. */
interface Element extends Pick<RenduMfc, "fond" | "couleur" | "gras" | "italique" | "souligne" | "barre"> { bords?: Partial<Record<Bord, Bordure>> }
type StyleTableau = Partial<Record<string, Element>>;

const fin = (couleur: string): Bordure => ({ trait: "fin", couleur });
const moyen = (couleur: string): Bordure => ({ trait: "moyen", couleur });
const double = (couleur: string): Bordure => ({ trait: "double", couleur });
const cadre = (b: Bordure) => ({ top: b, bottom: b, left: b, right: b });
const quadrillage = (b: Bordure) => ({ ...cadre(b), horizontal: b, vertical: b });
/** Ligne de total en gras sous un double trait, première et dernière colonnes en gras. */
const socle = (total: string): StyleTableau => ({ totalRow: { gras: true, bords: { top: double(total) } }, firstColumn: { gras: true }, lastColumn: { gras: true } });
const bandes = (e: Element): StyleTableau => ({ firstRowStripe: e, firstColumnStripe: e });

/** Fabrique d'une famille : couleur de base c, blanc b et noir n du thème ; `noir` : variante de la couleur Texte 1, éclaircie un peu plus. */
type Fabrique = (c: string, b: string, n: string, noir: boolean) => StyleTableau;
const clair = (c: string, noir: boolean) => teinter(c, noir ? 0.85 : 0.8);

/** Premier numéro de chaque famille, puis sa fabrique. */
const FAMILLES: Record<string, { dernier: number; familles: [number, Fabrique][] }> = {
  Light: { dernier: 21, familles: [
    [1, (c, _b, _n, noir) => ({ ...socle(c), wholeTable: { ...(noir ? {} : { couleur: teinter(c, -0.25) }), bords: { top: fin(c), bottom: fin(c) } }, headerRow: { gras: true, bords: { bottom: fin(c) } }, ...bandes({ fond: clair(c, noir) }) })],
    [8, (c, b) => ({ ...socle(c), wholeTable: { bords: cadre(fin(c)) }, headerRow: { fond: c, couleur: b, gras: true }, firstRowStripe: { bords: { top: fin(c), bottom: fin(c) } }, firstColumnStripe: { bords: { left: fin(c), right: fin(c) } } })],
    [15, (c, _b, _n, noir) => ({ ...socle(c), wholeTable: { bords: quadrillage(fin(c)) }, headerRow: { gras: true, bords: { bottom: moyen(c) } }, ...bandes({ fond: clair(c, noir) }) })],
  ] },
  Medium: { dernier: 28, familles: [
    [1, (c, b, _n, noir) => ({ ...socle(c), wholeTable: { bords: { ...cadre(fin(teinter(c, 0.4))), horizontal: fin(teinter(c, 0.4)) } }, headerRow: { fond: c, couleur: b, gras: true }, ...bandes({ fond: clair(c, noir) }) })],
    [8, (c, b, _n, noir) => ({ wholeTable: { fond: clair(c, noir), bords: { horizontal: fin(b), vertical: fin(b) } }, headerRow: { fond: c, couleur: b, gras: true, bords: { bottom: moyen(b) } }, totalRow: { fond: c, couleur: b, gras: true, bords: { top: moyen(b) } }, firstColumn: { fond: c, couleur: b, gras: true }, lastColumn: { fond: c, couleur: b, gras: true }, ...bandes({ fond: teinter(c, noir ? 0.65 : 0.6) }) })],
    [15, (c, b, n) => ({ ...socle(n), wholeTable: { bords: { top: moyen(n), bottom: moyen(n), horizontal: fin(n) } }, headerRow: { fond: c, couleur: b, gras: true, bords: { bottom: moyen(n) } }, ...bandes({ fond: teinter(n, 0.85) }) })],
    [22, (c, _b, _n, noir) => ({ ...socle(c), wholeTable: { fond: clair(c, noir), bords: quadrillage(fin(teinter(c, 0.4))) }, headerRow: { gras: true }, ...bandes({ fond: teinter(c, noir ? 0.65 : 0.6) }) })],
  ] },
  Dark: { dernier: 11, familles: [
    [1, (c, b, n, noir) => {
      const bande = noir ? teinter(n, 0.25) : teinter(c, -0.5);
      return { wholeTable: { fond: noir ? teinter(n, 0.45) : teinter(c, -0.25), couleur: b }, headerRow: { fond: n, couleur: b, gras: true, bords: { bottom: moyen(b) } }, totalRow: { fond: bande, couleur: b, gras: true, bords: { top: double(b) } }, firstColumn: { fond: bande, couleur: b, gras: true }, lastColumn: { fond: bande, couleur: b, gras: true }, ...bandes({ fond: bande }) };
    }],
    [8, (c, b, n, noir) => ({ ...socle(n), wholeTable: { fond: teinter(c, noir ? 0.65 : 0.6) }, headerRow: { fond: n, couleur: b, gras: true }, ...bandes({ fond: teinter(c, noir ? 0.5 : 0.4) }) })],
  ] },
};

/** Style intégré d'Excel (« TableStyleMedium2 ») approché ; null si le nom n'en est pas un. */
function styleIntegre(nom: string, theme: string[]): StyleTableau | null {
  const m = /^TableStyle(Light|Medium|Dark)(\d+)$/.exec(nom);
  const famille = m ? FAMILLES[m[1]] : undefined;
  const numero = Number(m?.[2]);
  if (!famille || numero < 1 || numero > famille.dernier) return null;
  const [debut, fabrique] = famille.familles[famille.familles.findLastIndex(([d]) => numero >= d)];
  // Sombre 8 à 11 : Texte 1, puis accentuations 1, 3 et 5.
  const rang = m?.[1] === "Dark" && debut === 8 ? [0, 1, 3, 5][numero - 8] : numero - debut;
  return fabrique(rang === 0 ? theme[1] : theme[3 + rang], theme[0], theme[1], rang === 0);
}

function styleClasseur(elements: Record<string, number>, archive: Archive, ctx: Contexte): StyleTableau {
  return Object.fromEntries(Object.entries(elements).map(([type, id]) => {
    const dxf = archive.dxfs[id] ?? {};
    const bords: Partial<Record<Bord, Bordure>> = {};
    for (const cote of BORDS) {
      const b = bordure(dxf.border?.[cote], ctx.theme);
      if (b) bords[cote] = b;
    }
    return [type, { ...renduDxf(dxf, ctx), bords }];
  }));
}

/** Place d'une cellule dans le tableau ; `ligne` : rang de la ligne de données (0 pour l'en-tête et le total). */
export interface Position { zone: "entete" | "donnees" | "total"; ligne: number; colonne: number }

/** Couche du style de tableau pour chaque cellule (couches identiques partagées), et fonds des lignes à bandes, rendus à part : Excel compte les bandes sur les lignes visibles. */
export function fabriquerStyleTableau(info: InfoStyleTableau, dims: { entete: boolean; total: boolean; lignes: number; colonnes: number }, archive: Archive, ctx: Contexte): { couche: (p: Position) => Couche; bandes: TableauLu["bandes"] } {
  let style: StyleTableau = {};
  if (info.nom) {
    const integre = styleIntegre(info.nom, ctx.theme);
    if (integre) style = integre;
    else if (archive.stylesTableau[info.nom]) style = styleClasseur(archive.stylesTableau[info.nom], archive, ctx);
    else ctx.avertir(`Style de tableau « ${info.nom} » introuvable : le tableau est rendu sans son style.`);
  }
  const d0 = dims.entete ? 1 : 0, d1 = d0 + dims.lignes - 1, h = d1 + (dims.total ? 1 : 0), w = dims.colonnes - 1;
  const memo = new Map<string, Couche>();

  function calculer({ zone, ligne, colonne }: Position): Couche {
    const r = zone === "entete" ? 0 : zone === "total" ? h : d0 + ligne;
    // Éléments dans l'ordre d'Excel, chacun l'emportant sur les précédents, avec leur étendue : lignes r1 à r2, colonnes c1 à c2.
    const elements: [string, number, number, number, number][] = [["wholeTable", 0, h, 0, w]];
    if (info.bandesColonnes && !info.bandesLignes && zone === "donnees") elements.push([colonne % 2 ? "secondColumnStripe" : "firstColumnStripe", d0, d1, colonne, colonne]);
    if (info.derniereColonne && colonne === w) elements.push(["lastColumn", 0, h, w, w]);
    if (info.premiereColonne && colonne === 0) elements.push(["firstColumn", 0, h, 0, 0]);
    if (zone !== "donnees") {
      const rangee = zone === "entete" ? "Header" : "Total";
      elements.push([zone === "entete" ? "headerRow" : "totalRow", r, r, 0, w]);
      if (colonne === 0) elements.push([`first${rangee}Cell`, r, r, 0, 0]);
      if (colonne === w) elements.push([`last${rangee}Cell`, r, r, w, w]);
    }
    const couche: Couche = {};
    for (const [nom, r1, r2, c1, c2] of elements) {
      const element = style[nom];
      if (!element) continue;
      const { bords, fond, ...reste } = element;
      Object.assign(couche, reste);
      // Avec des bandes de lignes, le fond de tout le tableau passe dans les bandes : la grille le pose sous les lignes.
      if (fond && !(nom === "wholeTable" && info.bandesLignes && zone === "donnees")) couche.fond = fond;
      if (!bords) continue;
      const cotes: Record<Cote, Bordure | undefined> = { haut: r === r1 ? bords.top : bords.horizontal, bas: r === r2 ? bords.bottom : bords.horizontal, gauche: colonne === c1 ? bords.left : bords.vertical, droite: colonne === c2 ? bords.right : bords.vertical };
      for (const [cote, b] of Object.entries(cotes)) if (b) couche.bordures = { ...couche.bordures, [cote]: b };
    }
    // Traits des bandes de lignes (Clair 8 à 14 : un trait au-dessus et au-dessous de chaque bande impaire) : toute limite entre deux lignes de données touche une bande impaire, chaque ligne porte donc un trait en haut et en bas, quelle que soit la parité des lignes visibles.
    const trait = info.bandesLignes && zone === "donnees" ? style.firstRowStripe?.bords?.top ?? style.firstRowStripe?.bords?.bottom : undefined;
    if (trait) couche.bordures = { ...couche.bordures, haut: couche.bordures?.haut ?? trait, bas: couche.bordures?.bas ?? trait };
    return couche;
  }

  // Bandes de lignes rendues par leur seul fond, par la grille ; la bande de ligne l'emporte sur celle de colonne, abandonnée.
  if (info.bandesLignes && style.secondRowStripe?.bords && Object.keys(style.secondRowStripe.bords).length) ctx.avertir("Style de tableau approché : traits des bandes paires non repris");
  if (info.bandesLignes && info.bandesColonnes && (style.firstColumnStripe || style.secondColumnStripe)) ctx.avertir("Bandes de colonnes non reprises : le tableau a aussi des bandes de lignes, qui l'emportent comme dans Excel.");
  const fondTableau = style.wholeTable?.fond ?? null;
  const impaire = style.firstRowStripe?.fond ?? fondTableau, paire = style.secondRowStripe?.fond ?? fondTableau;
  return {
    bandes: info.bandesLignes && (impaire || paire) ? { impaire, paire } : null,
    couche: (p) => {
      const cle = `${p.zone}|${p.ligne === 0}|${p.ligne === dims.lignes - 1}|${p.colonne}`;
      let couche = memo.get(cle);
      if (!couche) memo.set(cle, (couche = calculer(p)));
      return couche;
    },
  };
}
