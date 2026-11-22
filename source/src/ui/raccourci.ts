// Raccourcis clavier écrits à la française (« Ctrl+Maj+Z », « Échap », « ? ») : lecture, comparaison à une frappe, crochet d'écoute.
import { useEffect, useRef } from "react";

// Noms affichés des touches → valeur de KeyboardEvent.key ; « − » (signe moins typographique) s'affiche pour la touche « - ».
const touchesNommees: Record<string, string> = { "Échap": "Escape", "Entrée": "Enter", "Suppr": "Delete", "Retour": "Backspace", "Espace": " ", "Tab": "Tab", "Début": "Home", "Fin": "End", "↑": "ArrowUp", "↓": "ArrowDown", "←": "ArrowLeft", "→": "ArrowRight", "−": "-" };

interface Combinaison { ctrl: boolean; alt: boolean; maj: boolean; touche: string }

/** Ce que la comparaison lit d'une frappe. */
export type Frappe = Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey" | "getModifierState">;

/** Morceaux d'un raccourci, dans l'ordre d'affichage : « Ctrl+Maj+Z » → Ctrl, Maj, Z ; la touche « + » s'écrit seule (« + ») ou en dernier (« Ctrl++ »). */
export const morceauxRaccourci = (raccourci: string): string[] => {
  const plus = raccourci === "+" || raccourci.endsWith("++");
  const morceaux = (plus ? raccourci.slice(0, -1) : raccourci).split("+").filter(Boolean);
  return plus ? [...morceaux, "+"] : morceaux;
};

function lire(raccourci: string): Combinaison {
  const morceaux = morceauxRaccourci(raccourci);
  const touche = morceaux[morceaux.length - 1];
  if (!touche) throw new Error(`Raccourci vide : « ${raccourci} »`);
  return { ctrl: morceaux.includes("Ctrl"), alt: morceaux.includes("Alt"), maj: morceaux.includes("Maj"), touche: (touchesNommees[touche] ?? touche).toLowerCase() };
}

/** Vrai si la frappe correspond au raccourci. Pour un signe (« ? », « + », « . »), Maj est ignorée, et AltGr aussi : sur un clavier AZERTY, ces touches demandent l'une ou l'autre, et Windows rapporte AltGr comme Ctrl+Alt. */
export function correspond(evenement: Frappe, raccourci: string): boolean {
  const attendu = lire(raccourci);
  const signe = attendu.touche.length === 1 && !/[\p{L}\p{N}]/u.test(attendu.touche);
  const altGr = signe && !attendu.ctrl && !attendu.alt && evenement.getModifierState("AltGraph");
  return evenement.key.toLowerCase() === attendu.touche && (altGr || ((evenement.ctrlKey || evenement.metaKey) === attendu.ctrl && evenement.altKey === attendu.alt)) && (signe || evenement.shiftKey === attendu.maj);
}

const estChampDeSaisie = (cible: EventTarget | null): boolean => cible instanceof HTMLElement && (cible.isContentEditable || cible.matches("input, textarea, select"));

export interface OptionsRaccourci {
  /** Le raccourci agit aussi quand le curseur est dans un champ de saisie (Ctrl+S, Ctrl+K). */
  dansLesChamps?: boolean;
  actif?: boolean;
}

/** Écoute un raccourci sur toute la page ; la frappe reconnue n'a plus son effet par défaut. */
export function useRaccourci(raccourci: string, action: (evenement: KeyboardEvent) => void, { dansLesChamps = false, actif = true }: OptionsRaccourci = {}) {
  const rappel = useRef(action);
  useEffect(() => {
    rappel.current = action;
  });
  useEffect(() => {
    if (!actif) return;
    const ecouter = (evenement: KeyboardEvent) => {
      if (!dansLesChamps && estChampDeSaisie(evenement.target)) return;
      if (!correspond(evenement, raccourci)) return;
      evenement.preventDefault();
      rappel.current(evenement);
    };
    window.addEventListener("keydown", ecouter);
    return () => window.removeEventListener("keydown", ecouter);
  }, [raccourci, dansLesChamps, actif]);
}
