// Réglages d'un widget dans une carte flottante, posée à côté de lui sans le couvrir ; elle naît du widget, se referme par Échap ou un clic ailleurs.
import type { Widget } from "../types";
import { BoutonIcone, Carte, Icone } from "../ui";
import type { Contexte } from "./donnees";
import { FICHES } from "./modele";
import { ReglagesWidget } from "./ReglagesWidget";
import type { Rappels } from "./widgets/Contenu";

export interface ProprietesCarteReglages {
  widget: Widget; ctx: Contexte; rappels: Rappels;
  onPosition: (changement: Partial<Widget>) => void;
  onDupliquer: () => void;
  onSupprimer: () => void;
  onFermer: () => void;
}

export function CarteReglages({ widget, ctx, rappels, onPosition, onDupliquer, onSupprimer, onFermer }: ProprietesCarteReglages) {
  const ancre = document.querySelector(`.sy-cadre[data-widget="${widget.id}"]`);
  const fiche = FICHES[widget.sorte];
  // À droite du widget, sinon à gauche, sinon dessous ou dessus : jamais sur lui ; hauteur bornée à la fenêtre.
  return (
    <Carte libelle={`Réglages\u00a0: ${fiche.libelle}`} essai="carte-reglages" classe="sy-carte-reglages-corps" ancre={ancre} ouverte onOuverte={(ouverte) => { if (!ouverte) onFermer(); }} placement="right-start" replis={["left-start", "bottom-start", "top-start"]} prendreFocus={false}>
      <header className="sy-reglages-tete">
        <Icone nom={fiche.icone} taille={18} />
        <h2>{fiche.libelle}</h2>
        <BoutonIcone icone="copier" libelle="Dupliquer" raccourci="Ctrl+D" taille="petit" onClick={onDupliquer} />
        <BoutonIcone icone="supprimer" libelle="Supprimer" raccourci="Suppr" taille="petit" onClick={onSupprimer} />
        <BoutonIcone icone="fermer" libelle="Fermer les réglages" raccourci="Échap" taille="petit" onClick={onFermer} />
      </header>
      <ReglagesWidget key={widget.id} widget={widget} ctx={ctx} rappels={rappels} onPosition={onPosition} />
    </Carte>
  );
}
