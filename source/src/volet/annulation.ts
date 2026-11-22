// Message d'une action groupée : « Annuler » n'y reste que tant que l'action est le dernier pas de la pile d'annulation.
import { useEffect, useRef } from "react";
import { useActions, useSession } from "../etat";
import type { Revue } from "../types";
import { useDire, useFermerMessage } from "../ui";

interface Suivi { message: number; avant: Revue | null; apres: Revue | null }

/** Rend `annoncer(faire, texte)` : joue l'action, puis dit le texte avec « Annuler » ; dès que la revue change ensuite (autre modification, Ctrl+Z), le message se ferme et Ctrl+Z reste seul. */
export function useAnnonceAnnulable(): (faire: () => void, texte: string) => void {
  const { revue } = useSession();
  const actions = useActions();
  const dire = useDire();
  const fermer = useFermerMessage();
  const actuelle = useRef(revue);
  const suivi = useRef<Suivi | null>(null);
  useEffect(() => {
    actuelle.current = revue;
    const s = suivi.current;
    if (!s) return;
    // Premier changement : c'est l'action elle-même ; tout changement suivant (autre modification, Ctrl+Z) la recouvre.
    if (s.apres === null) {
      if (revue !== s.avant) s.apres = revue;
      return;
    }
    if (revue === s.apres) return;
    fermer(s.message);
    suivi.current = null;
  }, [revue]);
  return (faire, texte) => {
    if (suivi.current) fermer(suivi.current.message);
    const avant = actuelle.current;
    faire();
    const message = dire(texte, { ton: "succes", action: { libelle: "Annuler", executer: () => { if (suivi.current?.message === message && actuelle.current === suivi.current.apres) actions.annuler(); } } });
    suivi.current = { message, avant, apres: null };
  };
}
