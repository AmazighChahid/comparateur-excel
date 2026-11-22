// Mini-carte au survol seulement Ctrl tenu : elle paraît sur la cellule en écart (ou, sur une ligne ajoutée, supprimée ou non rapprochée, la carte de la ligne) et suit le pointeur tant que Ctrl est tenu ; relâcher Ctrl la ferme, sauf pointeur dans la carte ou carte épinglée. Deux appuis sur Ctrl verrouillent ce survol (plus besoin de tenir Ctrl), deux autres le déverrouillent.
import { useCallback, useEffect, useRef, type RefObject } from "react";
import type { LigneComparee } from "../types";
import { usePreference } from "../ui";
import type { Carte } from "./MiniCarte";
import type { Position } from "./tableau";

/** Délai maximal entre les deux appuis sur Ctrl qui verrouillent ou déverrouillent le survol. */
const DOUBLE_APPUI = 400;

const pointeurDansCarte = () => !!document.querySelector('[data-essai="mini-carte"]:hover');

/** Rend le rappel de survol du tableau et l'état du verrou ; lignesVersion et colonneDe disent si une cellule est en écart, carteCourante et changerCarte lisent et posent la carte. */
export function useCarteCtrl(lignesVersion: Map<string, LigneComparee>, colonneDe: Map<string, number>, carteCourante: RefObject<Carte | null>, changerCarte: (carte: Carte | null) => void, surVerrou: (verrouille: boolean) => void) {
  const survolee = useRef<{ position: Position; element: HTMLElement } | null>(null);
  const ctrlTenu = useRef(false);
  const [verrou, setVerrou] = usePreference("grille.survolVerrouille", false);
  const verrouille = useRef(verrou);
  verrouille.current = verrou;
  const actif = () => ctrlTenu.current || verrouille.current;
  const montrerSurvolee = () => {
    const s = survolee.current, c = carteCourante.current;
    const lc = s && lignesVersion.get(s.position.cle);
    if (!s || !lc || c?.epinglee) return;
    const ecart = !!lc.ecarts[colonneDe.get(s.position.colonne) ?? -1];
    if (!ecart && lc.etat === "commune") {
      // Cellule sans écart : la carte de survol se retire, sauf pointeur dedans.
      if (c && !pointeurDansCarte()) changerCarte(null);
      return;
    }
    const colonne = ecart ? s.position.colonne : null;
    if (c && c.cle === s.position.cle && c.colonne === colonne) return;
    changerCarte({ cle: s.position.cle, colonne, element: s.element, epinglee: false, saisie: false });
  };
  const montrer = useRef(montrerSurvolee);
  montrer.current = montrerSurvolee;
  const basculer = useCallback(() => {
    const suivant = !verrouille.current;
    setVerrou(suivant);
    verrouille.current = suivant;
    surVerrou(suivant);
    if (suivant) montrer.current();
    else if (!ctrlTenu.current) {
      const c = carteCourante.current;
      if (c && !c.epinglee && !pointeurDansCarte()) changerCarte(null);
    }
  }, [setVerrou, surVerrou, carteCourante, changerCarte]);
  const surSurvol = useCallback((position: Position | null, element: HTMLElement | null) => {
    survolee.current = position && element ? { position, element } : null;
    if (actif()) montrer.current();
  }, []);
  useEffect(() => {
    // Double appui : deux appuis sur Ctrl seul, sans autre touche entre eux, à moins de DOUBLE_APPUI ms.
    let dernierAppui = 0;
    let autreTouche = false;
    const appui = (e: KeyboardEvent) => {
      if (e.key !== "Control") {
        autreTouche = true;
        return;
      }
      if (e.repeat) return;
      const maintenant = performance.now();
      if (!autreTouche && maintenant - dernierAppui < DOUBLE_APPUI) {
        dernierAppui = 0;
        basculer();
      } else dernierAppui = maintenant;
      autreTouche = false;
      ctrlTenu.current = true;
      montrer.current();
    };
    const relache = (e: KeyboardEvent) => {
      if (e.key !== "Control") return;
      ctrlTenu.current = false;
      const c = carteCourante.current;
      if (!verrouille.current && c && !c.epinglee && !pointeurDansCarte()) changerCarte(null);
    };
    const pointeur = (e: PointerEvent) => { ctrlTenu.current = e.ctrlKey; };
    const perdu = () => { ctrlTenu.current = false; };
    window.addEventListener("keydown", appui, true);
    window.addEventListener("keyup", relache, true);
    window.addEventListener("pointermove", pointeur, true);
    window.addEventListener("blur", perdu);
    return () => {
      window.removeEventListener("keydown", appui, true);
      window.removeEventListener("keyup", relache, true);
      window.removeEventListener("pointermove", pointeur, true);
      window.removeEventListener("blur", perdu);
    };
  }, [changerCarte, basculer, carteCourante]);
  return { surSurvol, verrouille: verrou, basculer };
}
