// Emplacements : une zone de l'écran (barre de la revue, pied) où un autre composant vient poser son contenu, sans que l'un connaisse l'autre.
import { useCallback, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";

export type NomEmplacement = "outils" | "pied";

const cibles = new Map<NomEmplacement, HTMLElement>();
const abonnes = new Set<() => void>();
const abonner = (abonne: () => void) => {
  abonnes.add(abonne);
  return () => { abonnes.delete(abonne); };
};

/** Zone qui reçoit ce que pose `DansEmplacement` ; une seule par nom à l'écran. */
export function Emplacement({ nom, className }: { nom: NomEmplacement; className?: string }) {
  const poser = useCallback((element: HTMLDivElement | null) => {
    if (element) cibles.set(nom, element); else cibles.delete(nom);
    abonnes.forEach((abonne) => abonne());
  }, [nom]);
  return <div ref={poser} className={className} data-emplacement={nom} />;
}

/** Pose ses enfants dans l'emplacement nommé ; ne rend rien tant que l'emplacement n'est pas à l'écran. */
export function DansEmplacement({ nom, children }: { nom: NomEmplacement; children: ReactNode }) {
  const cible = useSyncExternalStore(abonner, () => cibles.get(nom) ?? null);
  return cible ? createPortal(children, cible) : null;
}
