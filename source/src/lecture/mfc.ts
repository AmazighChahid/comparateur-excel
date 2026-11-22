// Mise en forme conditionnelle évaluée pour les cellules de données : règles par priorité, stopIfTrue respecté, seuils calculés sur toute la plage de chaque règle.
import { formater } from "../formats";
import type { RenduMfc, Valeur } from "../types";
import { dansPlage, type Plage } from "./adresses";
import { melanger, resoudre } from "./couleurs";
import type { RegleMfc, Seuil } from "./feuilleXml";
import { comparaison, comparer, lireExpression, lireOperande, valeurOperande, verifier, type Lecteur, type Operande } from "./formules";
import { renduDxf, type Contexte, type StyleXl } from "./styles";

export interface SourceMfc {
  regles: RegleMfc[]; dxfs: StyleXl[]; lire: Lecteur; ctx: Contexte;
  /** Dernière ligne et dernière colonne utilisées de la feuille : elles bornent les plages entières (« A1:A1048576 »). */
  bornes: { l: number; c: number };
}

/** Effet d'une règle sur une cellule ; null si la règle ne s'y applique pas. */
type Evaluation = (l: number, c: number, v: Valeur) => RenduMfc | null;

const CELLIS: Record<string, string> = { equal: "=", notEqual: "<>", greaterThan: ">", lessThan: "<", greaterThanOrEqual: ">=", lessThanOrEqual: "<=" };

/** Clé d'une valeur pour les doublons : textes sans casse ; une cellule vide n'en a pas. */
const cleDoublon = (v: Valeur): string | null => (v.t === "vide" ? null : v.t === "texte" ? `t${v.v.toLocaleLowerCase("fr")}` : `${v.t}${v.v}`);

/** Texte que SEARCH, LEFT et RIGHT voient dans une cellule ; null pour une erreur. */
const chaine = (v: Valeur): string | null => (v.t === "texte" ? v.v : v.t === "nombre" ? formater(v.v, "General") : v.t === "bool" ? (v.v ? "VRAI" : "FAUX") : v.t === "vide" ? "" : null);

/** PERCENTILE.INC d'une liste triée. */
function centile(n: number[], p: number): number {
  const k = p * (n.length - 1), i = Math.floor(k);
  return n[i] + (n[Math.min(i + 1, n.length - 1)] - n[i]) * (k - i);
}

const avertirRegle = (r: RegleMfc, ctx: Contexte) => ctx.avertir(`Mise en forme conditionnelle non évaluée : règle « ${r.type} » sur ${r.sqref}${r.formules.length ? ` (${r.formules.join(" ; ")})` : ""}.`);

function preparer(r: RegleMfc, source: SourceMfc): Evaluation | null {
  const { ctx, lire } = source;
  const ancre = r.plages[0];
  // Règle à format : sans format lisible (absent, ou bordure et format de nombre seuls), elle n'a pas d'effet et se signale.
  const format = r.dxf !== null ? source.dxfs[r.dxf] : r.dxfEnLigne, dxf = format ? renduDxf(format, ctx) : {};
  const si = (test: (l: number, c: number, v: Valeur) => boolean): Evaluation | null => (Object.keys(dxf).length ? (l, c, v) => (test(l, c, v) ? dxf : null) : null);
  const masquee: RenduMfc = r.valeurMasquee ? { valeurMasquee: true } : {};
  const valeur = (o: Operande, l: number, c: number) => valeurOperande(o, l - ancre.l1, c - ancre.c1, lire);

  // Valeurs de toute la plage de la règle, lues une fois.
  let stats: { nombres: number[]; occurrences: Map<string, number>; moyenne: number; ecart: number } | null = null;
  const statistiques = () => {
    if (stats) return stats;
    const nombres: number[] = [], occurrences = new Map<string, number>();
    for (const p of r.plages) for (let l = p.l1; l <= Math.min(p.l2, source.bornes.l); l++) for (let c = p.c1; c <= Math.min(p.c2, source.bornes.c); c++) {
      const v = lire(null, l, c), cle = cleDoublon(v);
      if (v.t === "nombre") nombres.push(v.v);
      if (cle) occurrences.set(cle, (occurrences.get(cle) ?? 0) + 1);
    }
    nombres.sort((a, b) => a - b);
    const moyenne = nombres.reduce((s, x) => s + x, 0) / nombres.length;
    return (stats = { nombres, occurrences, moyenne, ecart: Math.sqrt(nombres.reduce((s, x) => s + (x - moyenne) ** 2, 0) / nombres.length) });
  };

  // Seuils des échelles, barres et icônes ; null (et un avertissement) si l'un d'eux ne se calcule pas.
  let seuils: number[] | null | undefined;
  const valeurSeuil = (s: Seuil, n: number[]): number | null => {
    const o = s.val === null ? null : lireOperande(s.val), v = o ? valeur(o, ancre.l1, ancre.c1) : null;
    const val = v?.t === "nombre" ? v.v : null;
    switch (s.type) {
      case "min": return n[0];
      case "max": return n[n.length - 1];
      case "autoMin": return Math.min(0, n[0]);
      case "autoMax": return Math.max(0, n[n.length - 1]);
      case "num": case "formula": return val;
      case "percent": return val === null ? null : n[0] + ((n[n.length - 1] - n[0]) * val) / 100;
      case "percentile": return val === null ? null : centile(n, val / 100);
      default: return null;
    }
  };
  const lesSeuils = (): number[] | null => {
    if (seuils !== undefined) return seuils;
    const n = statistiques().nombres, s = r.seuils.map((x) => valeurSeuil(x, n)), calcules = s.filter((x) => x !== null);
    seuils = n.length && calcules.length === s.length ? calcules : null;
    if (n.length && !seuils) avertirRegle(r, ctx);
    return seuils;
  };

  switch (r.type) {
    case "cellIs": {
      const ops = r.formules.map(lireOperande).filter((o) => o !== null), op = r.operateur ?? "";
      if (!ops.length || ops.length !== r.formules.length) return null;
      if (op === "between" || op === "notBetween") {
        return si((l, c, v) => {
          const [a, b] = ops.map((o) => valeur(o, l, c)), [bas, haut] = comparer(a, b) <= 0 ? [a, b] : [b, a];
          return op === "between" ? comparaison(">=", v, bas) && comparaison("<=", v, haut) : comparaison("<", v, bas) || comparaison(">", v, haut);
        });
      }
      return CELLIS[op] ? si((l, c, v) => comparaison(CELLIS[op], v, valeur(ops[0], l, c))) : null;
    }
    case "expression": {
      const e = lireExpression(r.formules[0] ?? "");
      return e ? si((l, c) => verifier(e, l - ancre.l1, c - ancre.c1, lire)) : null;
    }
    case "containsText": case "notContainsText": case "beginsWith": case "endsWith": {
      if (r.texte === null) return null;
      const cherche = r.texte.toLocaleLowerCase("fr"), type = r.type;
      return si((_l, _c, v) => {
        const s = chaine(v)?.toLocaleLowerCase("fr") ?? null;
        if (type === "notContainsText") return s === null || !s.includes(cherche);
        return s !== null && (type === "containsText" ? s.includes(cherche) : type === "beginsWith" ? s.startsWith(cherche) : s.endsWith(cherche));
      });
    }
    case "containsBlanks": return si((_l, _c, v) => v.t === "vide" || (v.t === "texte" && !v.v.trim()));
    case "notContainsBlanks": return si((_l, _c, v) => !(v.t === "vide" || (v.t === "texte" && !v.v.trim())));
    case "containsErrors": return si((_l, _c, v) => v.t === "erreur");
    case "notContainsErrors": return si((_l, _c, v) => v.t !== "erreur");
    case "top10": return si((_l, _c, v) => {
      const n = statistiques().nombres;
      if (v.t !== "nombre" || !n.length) return false;
      const k = Math.max(1, Math.min(n.length, r.pourcent ? Math.floor((n.length * r.rang) / 100) : r.rang));
      return r.bas ? v.v <= n[k - 1] : v.v >= n[n.length - k];
    });
    case "aboveAverage": return si((_l, _c, v) => {
      if (v.t !== "nombre") return false;
      const { moyenne, ecart } = statistiques(), seuil = moyenne + (r.dessus ? 1 : -1) * r.ecarts * ecart;
      return r.dessus ? (r.egal ? v.v >= seuil : v.v > seuil) : r.egal ? v.v <= seuil : v.v < seuil;
    });
    case "duplicateValues": case "uniqueValues": return si((_l, _c, v) => {
      const cle = cleDoublon(v), n = cle ? statistiques().occurrences.get(cle) ?? 0 : 0;
      return cle !== null && (r.type === "duplicateValues" ? n > 1 : n === 1);
    });
    case "colorScale": {
      const couleurs = r.couleurs.map((c) => resoudre(c, ctx.theme) ?? "#FFFFFF");
      return (_l, _c, v) => {
        const s = v.t === "nombre" ? lesSeuils() : null;
        if (v.t !== "nombre" || !s) return null;
        if (v.v <= s[0]) return { fond: couleurs[0] };
        for (let i = 1; i < s.length; i++) if (v.v <= s[i]) return { fond: melanger(couleurs[i], couleurs[i - 1], s[i] === s[i - 1] ? 1 : (v.v - s[i - 1]) / (s[i] - s[i - 1])) };
        return { fond: couleurs[s.length - 1] };
      };
    }
    case "dataBar": {
      const couleur = resoudre(r.couleurs[0], ctx.theme) ?? "#638EC6", negative = resoudre(r.negative ?? undefined, ctx.theme) ?? "#FF0000";
      const borner = (x: number) => Math.min(1, Math.max(0, x));
      return (_l, _c, v) => {
        const s = v.t === "nombre" ? lesSeuils() : null;
        if (v.t !== "nombre" || !s) return null;
        const [min, max] = s, base = min < 0 ? 0 : min;
        // Valeurs négatives : barre de la couleur des négatifs, à gauche de l'axe, proportionnelle au minimum.
        if (v.v < 0 && min < 0) return { barreDonnees: { part: borner(v.v / min), couleur: negative, negatif: true, degrade: r.degrade }, ...masquee };
        return { barreDonnees: { part: max === base ? 1 : borner((v.v - base) / (max - base)), couleur, negatif: false, degrade: r.degrade }, ...masquee };
      };
    }
    case "iconSet": {
      const sur = r.seuils.length;
      return (_l, _c, v) => {
        const s = v.t === "nombre" ? lesSeuils() : null;
        if (v.t !== "nombre" || !s) return null;
        let k = 0;
        for (let i = 1; i < s.length; i++) if (v.v > s[i] || (r.seuils[i].gte && v.v === s[i])) k = i;
        return { icone: { jeu: r.jeu, rang: r.inverse ? sur - 1 - k : k, sur }, ...masquee };
      };
    }
    default: return null;
  }
}

/** Évaluation de la MFC d'une cellule de la zone ; les règles qui ne touchent pas la zone sont écartées, celles qui ne s'évaluent pas sont signalées. */
export function preparerMfc(source: SourceMfc, zone: Plage): Evaluation {
  const actives: { regle: RegleMfc; evaluer: Evaluation }[] = [];
  for (const regle of source.regles) {
    if (!regle.plages.some((p) => p.l1 <= zone.l2 && p.l2 >= zone.l1 && p.c1 <= zone.c2 && p.c2 >= zone.c1)) continue;
    const evaluer = preparer(regle, source);
    if (evaluer) actives.push({ regle, evaluer });
    else avertirRegle(regle, source.ctx);
  }
  return (l, c, v) => {
    let rendu: RenduMfc = {};
    for (const { regle, evaluer } of actives) {
      if (!regle.plages.some((p) => dansPlage(p, l, c))) continue;
      const effet = evaluer(l, c, v);
      if (!effet) continue;
      // Les règles sont parcourues de la plus forte à la plus faible : un effet déjà posé l'emporte.
      rendu = { ...effet, ...rendu };
      if (regle.arret) break;
    }
    return Object.keys(rendu).length ? rendu : null;
  };
}
