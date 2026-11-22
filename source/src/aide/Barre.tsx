// Accès de la barre de chaque écran : habillage (dévoilement circulaire parti du bouton), menu d'aide, préférences.
import type { MouseEvent } from "react";
import { basculerHabillage, BoutonIcone, Menu, useDire, useHabillage } from "../ui";
import { ouvrirAide, rejouerVisite } from "./etat";

/** Boutons d'habillage, d'aide et de préférences, posés au bout de la barre de l'accueil, du montage et de la revue. */
export function BarreAide() {
  const dire = useDire();
  const habillage = useHabillage();
  const basculer = (evenement: MouseEvent<HTMLButtonElement>) => {
    const cadre = evenement.currentTarget.getBoundingClientRect();
    basculerHabillage({ x: cadre.left + cadre.width / 2, y: cadre.top + cadre.height / 2 }).catch((e: unknown) => dire(`Habillage non changé\u00a0: ${e instanceof Error ? e.message : String(e)}`, { ton: "erreur" }));
  };
  return (
    <>
      <BoutonIcone icone={habillage === "sombre" ? "soleil" : "lune"} libelle={habillage === "sombre" ? "Passer en habillage clair" : "Passer en habillage sombre"} onClick={basculer} data-essai="habillage" />
      <Menu placement="bottom-end" elements={[{ type: "titre", libelle: "Aide" }, { libelle: "Mode d'emploi", icone: "aide", raccourci: "F1", action: () => ouvrirAide("aide") }, { libelle: "Raccourcis clavier", icone: "clavier", raccourci: "?", action: () => ouvrirAide("raccourcis") }, { libelle: "Rejouer la visite", icone: "presenter", action: rejouerVisite }, { type: "separateur" }, { libelle: "À propos du Comparateur Excel", icone: "info", action: () => ouvrirAide("apropos") }]}>
        <BoutonIcone icone="aide" libelle="Aide" data-essai="menu-aide" />
      </Menu>
      <BoutonIcone icone="reglages" libelle="Préférences" raccourci="Ctrl+," onClick={() => ouvrirAide("preferences")} data-essai="reglages" />
    </>
  );
}
