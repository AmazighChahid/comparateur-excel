// Formules de mise en forme conditionnelle réduites à des constantes et des références directes, comparées comme Excel.
import type { Valeur } from "../types";
import { numeroColonne } from "./adresses";

export type Operande = { sorte: "constante"; valeur: Valeur } | { sorte: "reference"; feuille: string | null; l: number; c: number; fixeL: boolean; fixeC: boolean };

/** Comparaison seule (`gauche op droite`) ou valeur seule (`op` null). */
export interface Expression { gauche: Operande; op: string | null; droite: Operande | null }

/** Valeur d'une cellule par sa feuille (null = celle de la règle), sa ligne et sa colonne. */
export type Lecteur = (feuille: string | null, l: number, c: number) => Valeur;

/** Constante (nombre, "texte", TRUE, FALSE) ou référence d'une cellule (`$B$2`, `B2`, `'Feuille'!B2`) ; null sinon. */
export function lireOperande(texte: string): Operande | null {
  const t = texte.trim();
  if (/^[+-]?(\d+\.?\d*|\.\d+)(E[+-]?\d+)?$/i.test(t)) return { sorte: "constante", valeur: { t: "nombre", v: Number(t) } };
  const chaine = /^"((?:[^"]|"")*)"$/.exec(t);
  if (chaine) return { sorte: "constante", valeur: { t: "texte", v: chaine[1].replace(/""/g, "\"") } };
  if (/^(TRUE|FALSE)$/i.test(t)) return { sorte: "constante", valeur: { t: "bool", v: t.toUpperCase() === "TRUE" } };
  const ref = /^(?:'((?:[^']|'')+)'!|([^'!"\s()]+)!)?(\$?)([A-Z]{1,3})(\$?)(\d+)$/i.exec(t);
  if (!ref) return null;
  return { sorte: "reference", feuille: ref[1]?.replace(/''/g, "'") ?? ref[2] ?? null, fixeC: ref[3] === "$", c: numeroColonne(ref[4]), fixeL: ref[5] === "$", l: Number(ref[6]) };
}

const OPERATEURS = ["<>", "<=", ">=", "=", "<", ">"];

/** Expression d'une règle « formule » ; null si elle ne se réduit pas à une comparaison de constantes et de références. */
export function lireExpression(formule: string): Expression | null {
  const t = formule.trim().replace(/^=/, "");
  let guillemet: string | null = null;
  for (let i = 0; i < t.length; i++) {
    if (guillemet) {
      if (t[i] === guillemet) guillemet = null;
      continue;
    }
    if (t[i] === "\"" || t[i] === "'") {
      guillemet = t[i];
      continue;
    }
    const op = OPERATEURS.find((o) => t.startsWith(o, i));
    if (!op) continue;
    const gauche = lireOperande(t.slice(0, i)), droite = lireOperande(t.slice(i + op.length));
    return gauche && droite ? { gauche, op, droite } : null;
  }
  const seule = lireOperande(t);
  return seule ? { gauche: seule, op: null, droite: null } : null;
}

/** Valeur d'un opérande pour une cellule décalée de (dl, dc) depuis l'ancre de la règle : les références sans « $ » suivent le décalage. */
export const valeurOperande = (o: Operande, dl: number, dc: number, lire: Lecteur): Valeur => (o.sorte === "constante" ? o.valeur : lire(o.feuille, o.fixeL ? o.l : o.l + dl, o.fixeC ? o.c : o.c + dc));

const RANG: Record<Valeur["t"], number> = { vide: 0, nombre: 0, texte: 1, bool: 2, erreur: 3 };
const neutre = (autre: Valeur): Valeur => (autre.t === "texte" ? { t: "texte", v: "" } : autre.t === "bool" ? { t: "bool", v: false } : { t: "nombre", v: 0 });

/** Ordre d'Excel : nombres, puis textes sans casse, puis booléens ; une cellule vide vaut 0, "" ou FAUX selon l'autre terme ; NaN si une erreur s'en mêle. */
export function comparer(a: Valeur, b: Valeur): number {
  if (a.t === "erreur" || b.t === "erreur") return NaN;
  const x = a.t === "vide" ? neutre(b) : a, y = b.t === "vide" ? neutre(a) : b;
  if (x.t === "nombre" && y.t === "nombre") return x.v - y.v;
  if (x.t === "texte" && y.t === "texte") return x.v.localeCompare(y.v, "fr", { sensitivity: "accent" });
  if (x.t === "bool" && y.t === "bool") return Number(x.v) - Number(y.v);
  return RANG[x.t] - RANG[y.t];
}

const TESTS: Record<string, (d: number) => boolean> = { "=": (d) => d === 0, "<>": (d) => d !== 0, "<": (d) => d < 0, ">": (d) => d > 0, "<=": (d) => d <= 0, ">=": (d) => d >= 0 };

export function comparaison(op: string, a: Valeur, b: Valeur): boolean {
  const d = comparer(a, b);
  return !Number.isNaN(d) && TESTS[op](d);
}

/** Vérité de l'expression ; une valeur seule est vraie si c'est un nombre non nul ou VRAI. */
export function verifier(e: Expression, dl: number, dc: number, lire: Lecteur): boolean {
  const g = valeurOperande(e.gauche, dl, dc, lire);
  if (!e.op || !e.droite) return g.t === "bool" ? g.v : g.t === "nombre" && g.v !== 0;
  return comparaison(e.op, g, valeurOperande(e.droite, dl, dc, lire));
}
