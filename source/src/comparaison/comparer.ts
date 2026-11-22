// Comparaison de deux tableaux : lignes rapprochées par le pivot, supprimées et non rapprochées replacées, écarts de cellules, totaux, avertissements.
import type { Avertissement, ColonneLue, Correspondance, Ecart, EcartTotal, EtatLigne, LigneComparee, ReglageColonne, ResultatComparaison, TableauLu } from "../types";
import { comparerCellules, lectureDe, libelleNombre, libelleRelatif } from "./cellules";
import type { AnalyseCles } from "./pivot";
import { analyserCles, indicesDe } from "./pivot";
import { lignesSommables } from "./sommables";

/** Avertissements tirés des clés d'un tableau : un par pivot vide, un par clé en double. */
function avertirCles(tableau: TableauLu, analyse: AnalyseCles, role: string, avertissements: Avertissement[]): void {
  for (const rang of analyse.vides) avertissements.push({ sorte: "pivotVide", message: `Pivot vide à la ligne ${tableau.lignes[rang].numero} de la ${role} (${tableau.nom}) : ligne non rapprochée.`, cle: analyse.cles[rang], colonne: null });
  for (const [cle, nombre] of analyse.occurrences) if (nombre > 1) avertissements.push({ sorte: "pivotDouble", message: `Pivot « ${cle} » en double dans la ${role} (${tableau.nom}, ${nombre} lignes) : lignes rapprochées par rang d'apparition.`, cle, colonne: null });
}

/** Somme compensée (Neumaier) des valeurs numériques d'une colonne sur les lignes données, et somme de leurs valeurs absolues : l'ordre des lignes ne change pas le total. */
function somme(tableau: TableauLu, indice: number, rangs: number[]): { total: number; absolus: number } {
  let [total, compensation, absolus] = [0, 0, 0];
  for (const rang of rangs) {
    const valeur = tableau.lignes[rang].cellules[indice].valeur;
    if (valeur.t !== "nombre") continue;
    const suivant = total + valeur.v;
    compensation += Math.abs(total) >= Math.abs(valeur.v) ? total - suivant + valeur.v : valeur.v - suivant + total;
    total = suivant;
    absolus += Math.abs(valeur.v);
  }
  return { total: total + compensation, absolus };
}

/** Valeur numérique de la ligne de total d'Excel pour une colonne ; null sans ligne de total ou sans nombre. */
function totalLu(colonne: ColonneLue): number | null {
  const valeur = colonne.total?.valeur;
  return valeur?.t === "nombre" ? valeur.v : null;
}

/** Total d'une colonne : celui de la ligne de total d'Excel quand les deux tables en portent un, sinon la somme des lignes sommables (sans double compte des synthèses). */
function ecartTotal(principale: TableauLu, comparee: TableauLu, i: number, j: number, reglage: ReglageColonne, sommables: [number[], number[]]): EcartTotal {
  const [luP, luC] = [totalLu(principale.colonnes[i]), totalLu(comparee.colonnes[j])];
  const origine = luP !== null && luC !== null ? "ligneTotal" : "somme";
  const [p, c] = luP !== null && luC !== null ? [{ total: luP, absolus: Math.abs(luP) }, { total: luC, absolus: Math.abs(luC) }] : [somme(principale, i, sommables[0]), somme(comparee, j, sommables[1])];
  const delta = p.total - c.total;
  const relatif = c.total !== 0 ? delta / Math.abs(c.total) : null;
  // Deux totaux sont égaux à la tolérance de la colonne, ou à l'arrondi des flottants rapporté aux montants additionnés.
  const tendance = Math.abs(delta) <= Math.max(reglage.tolerance, 1e-12 * (p.absolus + c.absolus)) ? "egal" : delta > 0 ? "hausse" : "baisse";
  const format = principale.lignes.find((l) => l.cellules[i].valeur.t === "nombre")?.cellules[i].format ?? "General";
  return { origine, colonne: principale.colonnes[i].nom, principale: p.total, comparee: c.total, delta, relatif, tendance, lecture: lectureDe(reglage.sens, tendance), libelle: tendance === "egal" ? "=" : libelleNombre(delta, format), libelleRelatif: reglage.relatif && relatif !== null ? libelleRelatif(relatif) : null };
}

export function comparer(principale: TableauLu, comparee: TableauLu, correspondance: Correspondance, pivot: string[], reglages: Record<string, ReglageColonne>): ResultatComparaison {
  const avertissements: Avertissement[] = [];
  // Rang dans la comparée du pendant de chaque colonne de la principale ; null : sans pendant ou ignorée.
  const pendants = principale.colonnes.map((colonne) => {
    const lien = correspondance.liens.find((l) => l.principale === colonne.nom);
    if (!lien || (lien.comparee === null && !lien.ignoree)) avertissements.push({ sorte: "colonneSansPendant", message: `Colonne « ${colonne.nom} » sans pendant dans « ${comparee.nom} » (${comparee.classeur}).`, cle: null, colonne: colonne.nom });
    if (!lien || lien.comparee === null || lien.ignoree) return null;
    if (!reglages[colonne.nom]) throw new Error(`Réglage absent pour la colonne « ${colonne.nom} » du tableau « ${principale.nom} » (${principale.classeur}).`);
    return indicesDe(comparee, [lien.comparee])[0];
  });
  const pivotComparee = pivot.map((nom) => {
    const pendant = correspondance.liens.find((l) => l.principale === nom)?.comparee;
    if (!pendant) throw new Error(`Colonne pivot « ${nom} » sans pendant dans « ${comparee.nom} » (${comparee.classeur}) : rapprochement des lignes impossible.`);
    return pendant;
  });
  const analyseP = analyserCles(principale, pivot, "principale");
  const analyseC = analyserCles(comparee, pivotComparee, "comparee");
  avertirCles(principale, analyseP, "principale", avertissements);
  avertirCles(comparee, analyseC, "comparée", avertissements);
  const [videsP, videsC] = [new Set(analyseP.vides), new Set(analyseC.vides)];

  const rangsC = new Map<string, number>();
  analyseC.cles.forEach((cle, rang) => { if (!videsC.has(rang)) rangsC.set(cle, rang); });
  const communes = new Set(analyseP.cles.filter((cle, rang) => !videsP.has(rang) && rangsC.has(cle)));
  // Chaque ligne de la comparée sans pendant (supprimée, ou non rapprochée faute de pivot) suit la ligne commune qui la précède dans la comparée ; null : en tête.
  const suivantes = new Map<string | null, { rang: number; etat: EtatLigne }[]>();
  let precedente: string | null = null;
  analyseC.cles.forEach((cle, rang) => {
    if (!videsC.has(rang) && communes.has(cle)) {
      precedente = cle;
      return;
    }
    const suite = suivantes.get(precedente) ?? [];
    suite.push({ rang, etat: videsC.has(rang) ? "nonRapprochee" : "supprimee" });
    suivantes.set(precedente, suite);
  });

  const avantDe = (rangC: number | null) => pendants.map((j) => (rangC === null || j === null ? null : comparee.lignes[rangC].cellules[j]));
  const lignes: LigneComparee[] = [];
  const placerSuivantes = (apres: string | null) => { for (const { rang, etat } of suivantes.get(apres) ?? []) lignes.push({ cle: analyseC.cles[rang], etat, principale: null, comparee: rang, avant: avantDe(rang), ecarts: pendants.map(() => null) }); };
  const ecarts: Ecart[] = [];
  const typesChanges = new Map<string, { nombre: number; libelle: string }>();
  placerSuivantes(null);
  analyseP.cles.forEach((cle, rangP) => {
    const rangC = videsP.has(rangP) ? undefined : rangsC.get(cle);
    if (rangC === undefined) {
      lignes.push({ cle, etat: videsP.has(rangP) ? "nonRapprochee" : "ajoutee", principale: rangP, comparee: null, avant: avantDe(null), ecarts: pendants.map(() => null) });
      return;
    }
    const rang = lignes.length;
    const ecartsLigne = pendants.map((j, i): Ecart | null => {
      if (j === null) return null;
      const colonne = principale.colonnes[i].nom;
      const ecart = comparerCellules(principale.lignes[rangP].cellules[i], comparee.lignes[rangC].cellules[j], reglages[colonne]);
      if (!ecart) return null;
      const deja = typesChanges.get(colonne);
      if (ecart.cas === "typeChange") typesChanges.set(colonne, { nombre: (deja?.nombre ?? 0) + 1, libelle: deja?.libelle ?? ecart.libelle });
      return { ...ecart, cle, colonne, rang };
    });
    lignes.push({ cle, etat: "commune", principale: rangP, comparee: rangC, avant: avantDe(rangC), ecarts: ecartsLigne });
    for (const ecart of ecartsLigne) if (ecart) ecarts.push(ecart);
    placerSuivantes(cle);
  });
  for (const [colonne, { nombre, libelle }] of typesChanges) avertissements.push({ sorte: "typeChange", message: `Colonne « ${colonne} » : type de cellule changé sur ${nombre} ligne${nombre > 1 ? "s" : ""} (${libelle}).`, cle: null, colonne });

  const totaux: Record<string, EcartTotal> = {};
  const sommables: [number[], number[]] = [lignesSommables(principale), lignesSommables(comparee)];
  principale.colonnes.forEach((colonne, i) => {
    const j = pendants[i];
    if (j !== null && reglages[colonne.nom].type === "nombre") totaux[colonne.nom] = ecartTotal(principale, comparee, i, j, reglages[colonne.nom], sommables);
  });

  const compter = (etat: EtatLigne) => lignes.filter((l) => l.etat === etat).length;
  const bilan = { communes: compter("commune"), ajoutees: compter("ajoutee"), supprimees: compter("supprimee"), lignesModifiees: lignes.filter((l) => l.ecarts.some(Boolean)).length, ecarts: ecarts.length, significatifs: ecarts.filter((e) => e.significatif).length };
  return { lignes, ecarts, totaux, avertissements, bilan };
}
