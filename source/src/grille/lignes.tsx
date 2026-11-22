// Marques des lignes dans la marge : filet d'une ligne ajoutée, supprimée ou non rapprochée, repère d'un commentaire de ligne (point, coche s'il est justifié, drapeau s'il est à suivre), bouton « Justifier » au survol ; lignes justifiées comptées par état.
import { useCallback, useMemo } from "react";
import { nomDeLigne, type ComparaisonChargee } from "../etat";
import type { LigneComparee } from "../types";
import { cleAncre, type EtatAncre } from "./donnees";
import { MarqueLigne } from "./marques";
import type { LigneAffichee } from "./tableau";

/** Lignes ajoutées et supprimées justifiées : commentaire de ligne courant au statut « justifié ». */
export interface Justifiees { ajoutees: number; supprimees: number }

/** `commentees` : ancres commentées et leur état ; `ouvrir` : carte de la ligne épinglée, `saisie` pour commenter d'emblée. */
export function useMarquesLignes(chargee: ComparaisonChargee, version: string, lignesVersion: Map<string, LigneComparee>, commentees: Map<string, EtatAncre>, lectureSeule: boolean, ouvrir: (cle: string, element: HTMLElement, saisie: boolean) => void) {
  const decorLigne = useCallback((l: LigneAffichee) => {
    const lc = lignesVersion.get(l.cle), commentee = commentees.get(cleAncre(l.cle, null));
    if (!lc || (lc.etat === "commune" && commentee === undefined)) return null;
    const aJustifier = !lectureSeule && (lc.etat === "ajoutee" || lc.etat === "supprimee");
    return <MarqueLigne etat={lc.etat} nom={nomDeLigne(chargee, version, l.cle)} commentaire={commentee ?? null} ouvrir={(el) => ouvrir(l.cle, el, false)} justifier={aJustifier ? (el) => ouvrir(l.cle, el, true) : null} />;
  }, [lignesVersion, commentees, chargee, version, lectureSeule, ouvrir]);
  const justifiees = useMemo(() => {
    const n: Justifiees = { ajoutees: 0, supprimees: 0 };
    for (const [cle, l] of lignesVersion) if (commentees.get(cleAncre(cle, null))?.justifiee && (l.etat === "ajoutee" || l.etat === "supprimee")) n[l.etat === "ajoutee" ? "ajoutees" : "supprimees"]++;
    return n;
  }, [lignesVersion, commentees]);
  return { decorLigne, justifiees };
}
