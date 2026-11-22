// Changement du pivot d'une comparaison déjà faite : commentaires et annotations rattachés ligne par ligne à leur nouvelle clé.
import { comparer } from "../comparaison";
import type { Revue } from "../types";
import type { ComparaisonChargee } from "./contrat";

export interface ChangementPivot { revue: Revue; reattaches: number; orphelins: number }

/** Colonnes du pivot proposé qui n'ont pas de pendant dans une version comparée ; vide : le pivot est possible. */
export function colonnesSansPendant(chargee: ComparaisonChargee, pivot: string[]): string[] {
  const manquantes = new Set<string>();
  for (const v of chargee.versions) {
    const liens = chargee.comparaison.parVersion[v.ref.id]?.correspondance.liens ?? [];
    for (const nom of pivot) if (!liens.some((l) => l.principale === nom && l.comparee !== null && !l.ignoree)) manquantes.add(nom);
  }
  return [...manquantes];
}

/** Revue où la comparaison prend le pivot donné ; chaque ancre (commentaire, annotation) passe de l'ancienne clé à la nouvelle par le rang de sa ligne dans la principale, ou dans la comparée pour une ligne supprimée. */
export function changerPivot(revue: Revue, chargee: ComparaisonChargee, pivot: string[]): ChangementPivot {
  const id = chargee.comparaison.id;
  // Par version : ancienne clé → nouvelle clé.
  const parVersion = new Map<string, Map<string, string>>();
  const principale = new Map<string, string>();
  for (const v of chargee.versions) {
    const rapprochement = chargee.comparaison.parVersion[v.ref.id];
    if (!rapprochement) continue;
    const nouveau = comparer(chargee.principale, v.tableau, rapprochement.correspondance, pivot, chargee.comparaison.reglages);
    const parRangP = new Map<number, string>(), parRangC = new Map<number, string>();
    for (const l of nouveau.lignes) {
      if (l.principale !== null) parRangP.set(l.principale, l.cle);
      else if (l.comparee !== null) parRangC.set(l.comparee, l.cle);
    }
    const table = new Map<string, string>();
    for (const l of v.resultat.lignes) {
      const cle = l.principale !== null ? parRangP.get(l.principale) : l.comparee !== null ? parRangC.get(l.comparee) : undefined;
      if (cle === undefined) continue;
      table.set(l.cle, cle);
      if (l.principale !== null) principale.set(l.cle, cle);
    }
    parVersion.set(v.ref.id, table);
  }
  let reattaches = 0, orphelins = 0;
  const commentaires = revue.commentaires.map((c) => {
    if (c.comparaison !== id) return c;
    const cle = (c.version !== null ? parVersion.get(c.version)?.get(c.cle) : undefined) ?? principale.get(c.cle);
    if (cle === undefined) {
      orphelins++;
      return c;
    }
    reattaches++;
    return { ...c, cle };
  });
  const comparaisons = revue.comparaisons.map((c) => (c.id !== id ? c : { ...c, pivot, annotations: c.annotations.map((a) => ({ ...a, cle: principale.get(a.cle) ?? a.cle })) }));
  return { revue: { ...revue, comparaisons, commentaires }, reattaches, orphelins };
}
