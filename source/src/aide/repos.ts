// Écran au repos ou non : fenêtre modale ouverte (fenêtre, palette, présentation), bouton de la souris enfoncé (clic, glisser) ; la visite et les astuces attendent le repos.
import { useEffect, useState } from "react";

export interface Repos { modale: boolean; appui: boolean }

/** Voile d'une `Fenetre` ou de la palette, présentation (dialogue modal). */
const modaleOuverte = () => !!document.querySelector(".voile, .cm-voile, [aria-modal='true']");

export function useRepos(): Repos {
  const [repos, setRepos] = useState<Repos>({ modale: false, appui: false });
  useEffect(() => {
    let appui = false, image = 0;
    const relever = () => {
      cancelAnimationFrame(image);
      image = requestAnimationFrame(() => {
        const modale = modaleOuverte();
        setRepos((r) => (r.modale === modale && r.appui === appui ? r : { modale, appui }));
      });
    };
    const enfonce = () => { appui = true; relever(); };
    const relache = () => { appui = false; relever(); };
    const observateur = new MutationObserver(relever);
    observateur.observe(document.body, { childList: true, subtree: true });
    document.addEventListener("pointerdown", enfonce, true);
    document.addEventListener("pointerup", relache, true);
    document.addEventListener("pointercancel", relache, true);
    relever();
    return () => {
      observateur.disconnect();
      document.removeEventListener("pointerdown", enfonce, true);
      document.removeEventListener("pointerup", relache, true);
      document.removeEventListener("pointercancel", relache, true);
      cancelAnimationFrame(image);
    };
  }, []);
  return repos;
}
