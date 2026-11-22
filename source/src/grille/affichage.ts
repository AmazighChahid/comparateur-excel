// Affichage de la grille (zoom, écarts seulement, vue fidèle, groupes, tri, filtres…) : le geste se voit au rendu urgent, la revue suit en transition, les calculs lourds lisent la valeur différée.
import { startTransition, useCallback, useDeferredValue, useMemo, useState } from "react";
import { useActions } from "../etat";
import type { Affichage, Comparaison } from "../types";

/** Affichage de la comparaison pour la grille : `affichage` montre tout de suite le dernier geste (bascule, en-tête, pied), `differe` sert aux calculs lourds, `modifier` pose le changement dans la revue (ou, en page figée, dans la grille seule). */
export function useAffichage(comparaison: Comparaison, lectureSeule: boolean) {
  const actions = useActions();
  // Page figée : l'affichage change dans la grille seule, la revue reste telle qu'elle a été figée.
  const [local, setLocal] = useState<{ id: string; affichage: Affichage } | null>(null);
  const base = lectureSeule && local?.id === comparaison.id ? local.affichage : comparaison.affichage;
  // Geste en attente de la revue : il vaut tant que l'affichage qu'il modifie est le courant ; dès que l'affichage change (revue suivie, Ctrl+Z), il s'efface.
  const [geste, setGeste] = useState<{ base: Affichage; patch: Partial<Affichage> } | null>(null);
  const [suivi, setSuivi] = useState(base);
  if (suivi !== base) {
    setSuivi(base);
    setGeste(null);
  }
  const affichage = useMemo(() => (geste && geste.base === base ? { ...base, ...geste.patch } : base), [geste, base]);
  const differe = useDeferredValue(affichage);
  const modifier = useCallback((patch: Partial<Affichage>) => {
    setGeste((g) => ({ base, patch: { ...(g && g.base === base ? g.patch : {}), ...patch } }));
    startTransition(() => {
      if (lectureSeule) setLocal((l) => ({ id: comparaison.id, affichage: { ...(l?.id === comparaison.id ? l.affichage : comparaison.affichage), ...patch } }));
      else actions.modifierComparaison(comparaison.id, (c) => ({ ...c, affichage: { ...c.affichage, ...patch } }));
    });
  }, [actions, base, comparaison.id, comparaison.affichage, lectureSeule]);
  return { affichage, differe, modifier };
}
