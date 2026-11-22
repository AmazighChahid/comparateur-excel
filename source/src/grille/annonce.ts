// Messages de la saisie de la mini-carte : commentaire posé à la fermeture, annulable tant qu'il reste le dernier changement ; saisie abandonnée par Échap, rendue par « Annuler ».
import { useEffect, useRef } from "react";
import { useActions, type SaisieCommentaire } from "../etat";
import type { Revue } from "../types";
import { useDire, useFermerMessage } from "../ui";

/** `revue` : revue courante de la session. Rend `poser(saisie)` et `abandonner(rendre)` ; « Annuler » de `poser` ne défait le commentaire que si la revue n'a pas changé depuis. */
export function useAnnonceSaisie(revue: Revue | null) {
  const actions = useActions();
  const dire = useDire();
  const fermer = useFermerMessage();
  const actuelle = useRef(revue);
  const suivi = useRef<{ message: number; avant: Revue | null; apres: Revue | null } | null>(null);
  useEffect(() => {
    actuelle.current = revue;
    const s = suivi.current;
    if (!s) return;
    // Premier changement : le commentaire posé ; tout changement suivant le recouvre, le message se ferme.
    if (s.apres === null) {
      if (revue !== s.avant) s.apres = revue;
      return;
    }
    if (revue === s.apres) return;
    fermer(s.message);
    suivi.current = null;
  }, [revue]);
  const poser = (saisie: SaisieCommentaire) => {
    if (suivi.current) fermer(suivi.current.message);
    const avant = actuelle.current;
    actions.commenter(saisie);
    const message = dire("Commentaire enregistré en quittant la carte.", { ton: "succes", action: { libelle: "Annuler", executer: () => { if (suivi.current?.message === message && actuelle.current === suivi.current.apres) actions.annuler(); } } });
    suivi.current = { message, avant, apres: null };
  };
  const abandonner = (rendre: () => void) => {
    dire("Saisie abandonnée.", { action: { libelle: "Annuler", executer: rendre } });
  };
  return { poser, abandonner };
}
