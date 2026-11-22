// XML d'une feuille : fusions, formules des cellules à lien, règles de mise en forme conditionnelle. ExcelJS 4.4 perd stopIfTrue, le texte cherché, l'écart type, « gte », les seuils calculés et le format en ligne des règles x14, et la formule d'une cellule à lien.
import { lettreColonne, lirePlage, numeroColonne, type Plage } from "./adresses";
import type { CouleurXl } from "./couleurs";
import type { StyleXl } from "./styles";
import { balises, blocs, couleurXml, decoder, lireDxf } from "./xml";

/** Seuil d'une échelle, d'une barre ou d'un jeu d'icônes : `val` brute (nombre ou formule) ; `gte` : la valeur égale au seuil le franchit. */
export interface Seuil { type: string; val: string | null; gte: boolean }

export interface RegleMfc {
  type: string; priorite: number; sqref: string; plages: Plage[];
  /** stopIfTrue : vraie, elle arrête les règles de priorité moindre. */
  arret: boolean;
  operateur: string | null; formules: string[]; texte: string | null;
  /** Format de la règle : rang dans les dxfs du classeur, ou format en ligne d'une règle x14. */
  dxf: number | null; dxfEnLigne: StyleXl | null;
  /** top10 : rang, en % ou non, par le bas ou le haut. */
  rang: number; pourcent: boolean; bas: boolean;
  /** aboveAverage : au-dessus ou au-dessous, moyenne comprise ou non, à tant d'écarts types. */
  dessus: boolean; egal: boolean; ecarts: number;
  seuils: Seuil[]; couleurs: CouleurXl[];
  jeu: string; inverse: boolean;
  /** Icône seule ou barre seule. */
  valeurMasquee: boolean;
  degrade: boolean; negative: CouleurXl | null;
  /** Lien d'une barre de données vers son complément x14 (dégradé, couleur des négatifs). */
  idExt: string | null;
}

function regle(attr: Record<string, string>, contenu: string, sqref: string, ext: boolean): RegleMfc {
  // Dans le complément x14, les seuils portent leur valeur dans <xm:f> ; les formules de la règle sont hors des seuils.
  const seuils = ext ? blocs(contenu, "x14:cfvo").map((s) => ({ type: s.attr.type, val: /<xm:f>([\s\S]*?)<\/xm:f>/.exec(s.contenu)?.[1] ?? null, gte: s.attr.gte !== "0" })) : balises(contenu, "cfvo").map((s) => ({ type: s.type, val: s.val ?? null, gte: s.gte !== "0" }));
  const formules = [...(ext ? contenu.replace(/<x14:cfvo\b[\s\S]*?<\/x14:cfvo>/g, "") : contenu).matchAll(/<(formula|xm:f)>([\s\S]*?)<\/\1>/g)].map((m) => decoder(m[2]));
  const icones = balises(contenu, "iconSet")[0], enLigne = blocs(contenu, "x14:dxf")[0];
  return {
    type: attr.type, priorite: Number(attr.priority ?? 0), sqref, plages: sqref.trim().split(/\s+/).map(lirePlage), arret: attr.stopIfTrue === "1",
    operateur: attr.operator ?? null, formules, texte: attr.text ?? null, dxf: attr.dxfId === undefined ? null : Number(attr.dxfId), dxfEnLigne: enLigne ? lireDxf(enLigne.contenu) : null,
    rang: Number(attr.rank ?? 10), pourcent: attr.percent === "1", bas: attr.bottom === "1",
    dessus: attr.aboveAverage !== "0", egal: attr.equalAverage === "1", ecarts: Number(attr.stdDev ?? 0),
    seuils, couleurs: balises(contenu, "color").map(couleurXml).filter((c) => c !== undefined),
    jeu: icones?.iconSet ?? "3TrafficLights1", inverse: icones?.reverse === "1", valeurMasquee: icones?.showValue === "0" || balises(contenu, "dataBar")[0]?.showValue === "0",
    degrade: true, negative: null, idExt: /<x14:id>([^<]*)<\/x14:id>/.exec(contenu)?.[1] ?? null,
  };
}

/** Formule partagée recopiée d'une cellule à une autre, comme Excel : références relatives décalées de `dl` lignes et `dc` colonnes ; textes entre guillemets et noms de feuille entre apostrophes intacts. */
export function decalerFormule(formule: string, dl: number, dc: number): string {
  const decaler = (_: string, fixeC: string, col: string, fixeL: string, lig: string) => `${fixeC}${fixeC ? col : lettreColonne(numeroColonne(col) + dc)}${fixeL}${fixeL ? lig : Number(lig) + dl}`;
  return formule.split(/("[^"]*"|'[^']*')/).map((morceau, k) => (k % 2 ? morceau : morceau.replace(/(?<![A-Za-z0-9_.$])(\$?)([A-Z]{1,3})(\$?)(\d+)(?![\d(A-Za-z_])/g, decaler))).join("");
}

/** Formule de chaque cellule qui porte un lien, par adresse (« B5 ») ; une formule partagée (`<f t="shared" si="0"/>`) est retrouvée dans sa cellule maîtresse et décalée jusqu'à la cellule. */
function formulesLiens(xml: string): Map<string, string> {
  const formules = new Map<string, string>();
  for (const { ref } of balises(xml, "hyperlink")) {
    // Une cellule vide (`<c r="B5" s="1"/>`) n'a ni contenu ni formule : la recherche ne déborde pas sur la suivante.
    const f = new RegExp(`<c r="${ref}"[^>]*(?<!/)>(?:(?!</c>)[\\s\\S])*?<f( [^>]*?)?(?:/>|>([^<]*)</f>)`).exec(xml);
    if (!f) continue;
    if (f[2]) {
      formules.set(ref, decoder(f[2]));
      continue;
    }
    const si = /\bsi="(\d+)"/.exec(f[1] ?? "")?.[1];
    const maitre = si === undefined ? null : new RegExp(`<c r="([A-Z]+\\d+)"[^>]*(?<!/)>(?:(?!</c>)[\\s\\S])*?<f [^>]*\\bsi="${si}"[^>]*>([^<]+)</f>`).exec(xml);
    if (!maitre) continue;
    const de = lirePlage(maitre[1]), vers = lirePlage(ref);
    formules.set(ref, decalerFormule(decoder(maitre[2]), vers.l1 - de.l1, vers.c1 - de.c1));
  }
  return formules;
}

/** Fusions, formules des cellules à lien et règles de MFC de la feuille, règles triées par priorité (1 = la plus forte). */
export function lireFeuille(xml: string): { fusions: Plage[]; formulesLiens: Map<string, string>; regles: RegleMfc[] } {
  const regles: RegleMfc[] = [];
  for (const cf of blocs(xml, "conditionalFormatting")) for (const r of blocs(cf.contenu, "cfRule")) regles.push(regle(r.attr, r.contenu, cf.attr.sqref, false));
  for (const cf of blocs(xml, "x14:conditionalFormatting")) {
    const sqref = /<xm:sqref>([^<]*)<\/xm:sqref>/.exec(cf.contenu)?.[1] ?? "";
    for (const r of blocs(cf.contenu, "x14:cfRule")) {
      const barre = regles.find((x) => x.idExt !== null && x.idExt === r.attr.id);
      if (!barre) {
        regles.push(regle(r.attr, r.contenu, sqref, true));
        continue;
      }
      barre.degrade = balises(r.contenu, "dataBar")[0]?.gradient !== "0";
      barre.negative = couleurXml(balises(r.contenu, "negativeFillColor")[0]) ?? null;
    }
  }
  return { fusions: balises(xml, "mergeCell").map((m) => lirePlage(m.ref)), formulesLiens: formulesLiens(xml), regles: regles.sort((a, b) => a.priorite - b.priorite) };
}
