// Aide de l'outil : feuille des raccourcis (?), panneau d'aide (F1), préférences (Ctrl+,), à propos (version, mentions légales, licence, journal des versions), visite guidée et astuces ; table unique des raccourcis.
import { useEffect, useState } from "react";
import { useSession } from "../etat";
import { correspond, usePreference, useRaccourci } from "../ui";
import "./aide.css";
import { APropos } from "./APropos";
import { Astuces } from "./Astuces";
import { ouvrirAide, rejouerVisite, useEtatAide } from "./etat";
import { Feuille } from "./Feuille";
import { Panneau } from "./Panneau";
import { Preferences } from "./Preferences";
import { useRepos } from "./repos";
import { Visite } from "./Visite";

export { BarreAide } from "./Barre";
export { ouvrirAide, rejouerVisite, type CoucheAide } from "./etat";
/** Champ où « ? » s'écrit : seul lui retient la touche (un bouton, un choix, un onglet ne la retiennent pas). */
const saisieDeTexte = (cible: EventTarget | null): boolean => cible instanceof HTMLElement && (cible.isContentEditable || cible instanceof HTMLTextAreaElement || (cible instanceof HTMLInputElement && ["text", "search", "email", "url", "tel", "password", "number", ""].includes(cible.type)));

export { RACCOURCIS, type EcranRaccourci, type Raccourci } from "./raccourcis";

/** Feuille des raccourcis (touche ?), visite guidée du premier lancement, panneau d'aide, fenêtre des préférences, à propos : montés une fois par la coque. Sans propriété. */
export function Aide() {
  const { couche } = useEtatAide();
  const { palette, presentation } = useSession();
  const [visite, setVisite] = useState(false);
  const repos = useRepos();
  const [epure] = usePreference("revue.epure", false);
  const fermer = () => ouvrirAide(null);
  useEffect(() => {
    const ecouter = (e: KeyboardEvent) => {
      if (!correspond(e, "?") || saisieDeTexte(e.target)) return;
      e.preventDefault();
      ouvrirAide("raccourcis");
    };
    window.addEventListener("keydown", ecouter);
    return () => window.removeEventListener("keydown", ecouter);
  }, []);
  useRaccourci("F1", () => ouvrirAide(couche === "aide" ? null : "aide"), { dansLesChamps: true, actif: !presentation });
  useRaccourci("Ctrl+,", () => ouvrirAide("preferences"), { dansLesChamps: true });
  return (
    <>
      <Feuille ouverte={couche === "raccourcis"} fermer={fermer} />
      <Panneau ouvert={couche === "aide"} fermer={fermer} raccourcis={() => ouvrirAide("raccourcis")} visite={rejouerVisite} />
      <Preferences ouverte={couche === "preferences"} fermer={fermer} />
      <APropos ouverte={couche === "apropos"} fermer={fermer} />
      <Visite surEnCours={setVisite} repos={repos} />
      <Astuces actif={couche === null && !palette && !visite && !presentation && !epure && !repos.modale && !repos.appui} />
    </>
  );
}
