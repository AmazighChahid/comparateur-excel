// Résultats de la revue, recalculés seulement quand un tableau, le pivot, la correspondance ou les réglages d'une comparaison changent.
import { comparer } from "../comparaison";
import type { Comparaison, ResultatComparaison, Resultats, Revue, TableauLu } from "../types";
import { cleTableau, type ComparaisonChargee } from "./contrat";

// Par tableau principal, puis tableau comparé, puis rapprochement (pivot, correspondance, réglages en JSON) : une modification des commentaires ne recalcule rien.
const memoire = new WeakMap<TableauLu, WeakMap<TableauLu, Map<string, ResultatComparaison>>>();

function resultat(principale: TableauLu, comparee: TableauLu, comparaison: Comparaison, version: string): ResultatComparaison {
  const { correspondance } = comparaison.parVersion[version];
  const cle = JSON.stringify([comparaison.pivot, correspondance, comparaison.reglages]);
  let parComparee = memoire.get(principale);
  if (!parComparee) memoire.set(principale, (parComparee = new WeakMap()));
  let parCle = parComparee.get(comparee);
  if (!parCle) parComparee.set(comparee, (parCle = new Map()));
  let calcule = parCle.get(cle);
  if (!calcule) parCle.set(cle, (calcule = comparer(principale, comparee, correspondance, comparaison.pivot, comparaison.reglages)));
  return calcule;
}

// Dernière comparaison chargée de chaque comparaison : rendue telle quelle si ses tableaux, ses versions et ses résultats n'ont pas changé.
const chargees = new WeakMap<Comparaison, ComparaisonChargee>();

const memeChargee = (a: ComparaisonChargee, principale: TableauLu, versions: ComparaisonChargee["versions"]): boolean => a.principale === principale && a.versions.length === versions.length && a.versions.every((v, i) => v.ref === versions[i].ref && v.tableau === versions[i].tableau && v.resultat === versions[i].resultat);

/** Comparaisons dont les tableaux sont lus, chacune avec ses versions dans l'ordre de la revue ; une version sans tableau lu est laissée de côté. Un commentaire ne change aucun objet rendu : comparaison, versions et résultats gardent leur identité. */
export function comparaisonsChargees(revue: Revue | null, tableaux: Record<string, TableauLu>): ComparaisonChargee[] {
  if (!revue) return [];
  return revue.comparaisons.flatMap((comparaison) => {
    const principale = tableaux[cleTableau(revue.principal.classeur, comparaison.tableau)];
    if (!principale) return [];
    const versions = revue.versions.flatMap((ref) => {
      const lien = comparaison.parVersion[ref.id];
      const tableau = lien && tableaux[cleTableau(ref.classeur, lien.tableau)];
      return tableau ? [{ ref, tableau, resultat: resultat(principale, tableau, comparaison, ref.id) }] : [];
    });
    const precedente = chargees.get(comparaison);
    if (precedente && memeChargee(precedente, principale, versions)) return [precedente];
    const chargee = { comparaison, principale, versions };
    chargees.set(comparaison, chargee);
    return [chargee];
  });
}

/** Même liste que `precedentes` si elle porte les mêmes objets : les écrans ne recalculent rien. */
export const stabiliser = (nouvelles: ComparaisonChargee[], precedentes: ComparaisonChargee[]): ComparaisonChargee[] => (nouvelles.length === precedentes.length && nouvelles.every((c, i) => c === precedentes[i]) ? precedentes : nouvelles);

export function resultatsDe(chargees: ComparaisonChargee[]): Resultats {
  return Object.fromEntries(chargees.map((c) => [c.comparaison.id, Object.fromEntries(c.versions.map((v) => [v.ref.id, v.resultat]))]));
}

/** Tableaux de la revue, par `cleTableau` : ce que la page figée embarque. */
export function tableauxDeRevue(revue: Revue, tableaux: Record<string, TableauLu>): Record<string, TableauLu> {
  const cles = revue.comparaisons.flatMap((c) => [cleTableau(revue.principal.classeur, c.tableau), ...revue.versions.flatMap((v) => (c.parVersion[v.id] ? [cleTableau(v.classeur, c.parVersion[v.id].tableau)] : []))]);
  return Object.fromEntries(cles.filter((cle) => tableaux[cle]).map((cle) => [cle, tableaux[cle]]));
}
