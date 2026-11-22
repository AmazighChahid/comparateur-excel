// Bouton Actualiser de la barre de revue (F5) : relit les classeurs changés sur le disque, la grille reste affichée et l'icône tourne ; les cellules dont l'écart a changé pulsent une fois ; un point dit qu'un classeur a changé depuis sa lecture (vérifié au retour dans l'application).
import { useEffect } from "react";
import { useParcours, useSession } from "../../etat";
import { BoutonIcone, mouvementReduitCourant, useRaccourci } from "../../ui";

/** Une pulsation sur chaque cellule affichée dont l'écart a changé. */
function pulser(cellules: { cle: string; colonne: string }[]) {
  if (mouvementReduitCourant()) return;
  for (const c of cellules) {
    const cellule = document.querySelector<HTMLElement>(`.rv-vue [data-cle="${CSS.escape(c.cle)}"][data-colonne="${CSS.escape(c.colonne)}"]`);
    if (!cellule) continue;
    cellule.classList.remove("rv-pulsation");
    void cellule.offsetWidth;
    cellule.classList.add("rv-pulsation");
    cellule.addEventListener("animationend", () => cellule.classList.remove("rv-pulsation"), { once: true });
  }
}

export function Actualiser() {
  const { actualiserRevue, verifierClasseurs, aActualiser = [], actualisation } = useParcours();
  const { lectureSeule, presentation } = useSession();
  // Retour dans l'application (depuis Excel) : les classeurs de la revue sont comparés à leur lecture ; rien n'est relu sans le clic.
  useEffect(() => {
    const surRetour = () => void verifierClasseurs();
    window.addEventListener("focus", surRetour);
    return () => window.removeEventListener("focus", surRetour);
  }, [verifierClasseurs]);
  const lancer = async () => {
    const cellules = await actualiserRevue();
    requestAnimationFrame(() => pulser(cellules));
  };
  useRaccourci("F5", () => void lancer(), { actif: !lectureSeule && !presentation });
  if (lectureSeule) return null;
  const change = aActualiser.length > 0;
  return <BoutonIcone icone="actualiser" taille="petit" libelle={change ? `Le classeur a changé\u00a0: actualiser (${aActualiser.join(", ")})` : "Actualiser\u00a0: relire les classeurs changés sur le disque"} raccourci="F5" className={`rv-actualiser${actualisation ? " en-cours" : ""}${change ? " change" : ""}`} disabled={actualisation} onClick={() => void lancer()} data-essai="actualiser" data-change={change || undefined} />;
}
