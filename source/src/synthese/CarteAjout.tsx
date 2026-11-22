// Bouton « Ajouter » et sa carte : la palette des widgets avec aperçus ; on glisse une tuile sur la page (la carte s'efface dès que le glisser commence), double-clic ou Entrée l'ajoute au centre.
import { useState, type RefObject } from "react";
import type { SorteWidget } from "../types";
import { Bouton, Carte } from "../ui";
import { Palette } from "./Palette";

export interface ProprietesCarteAjout {
  pageRef: RefObject<HTMLDivElement | null>; zoom: number;
  onGlisse: (sorte: SorteWidget, coin: { x: number; y: number } | null) => void;
  onPoser: (sorte: SorteWidget, coin: { x: number; y: number }, depuis: DOMRect) => void;
  onAjouter: (sorte: SorteWidget, depuis: DOMRect) => void;
}

export function CarteAjout({ pageRef, zoom, onGlisse, onPoser, onAjouter }: ProprietesCarteAjout) {
  const [ouverte, setOuverte] = useState(false);
  // Pendant un glisser, la carte est effacée mais reste montée : la palette mène le fantôme jusqu'au dépôt.
  const [glisse, setGlisse] = useState(false);
  const finir = () => {
    setGlisse(false);
    setOuverte(false);
  };
  return (
    <Carte libelle="Ajouter un widget" essai="carte-ajout" classe="sy-carte-ajout" placement="bottom-start" ouverte={ouverte} onOuverte={setOuverte} effacee={glisse} prendreFocus={false} declencheur={<Bouton variante="secondaire" taille="petit" icone="plus" data-essai="ajouter-widget">Ajouter</Bouton>}>
      <Palette pageRef={pageRef} zoom={zoom} onGlisse={onGlisse} onDebut={() => setGlisse(true)} onFin={finir} onPoser={onPoser} onAjouter={(sorte, depuis) => { onAjouter(sorte, depuis); setOuverte(false); }} />
    </Carte>
  );
}
