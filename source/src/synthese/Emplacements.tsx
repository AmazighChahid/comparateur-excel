// Outils de la synthèse posés dans la barre de la revue (Ajouter, compositions, ajuster, aligner et répartir une sélection) et pied (pages, zoom).
import { AnimatePresence, motion } from "motion/react";
import type { RefObject } from "react";
import type { PageSynthese, SorteWidget } from "../types";
import { apparition, Bouton, BoutonIcone, DansEmplacement, Infobulle, Menu } from "../ui";
import { CarteAjout } from "./CarteAjout";
import { COMPOSITIONS } from "./creation";
import { ALIGNEMENTS, BoutonOutil } from "./Outil";
import { Pages, type ModificationsPages } from "./Pages";

export interface ProprietesOutils {
  pageRef: RefObject<HTMLDivElement | null>; zoom: number; ajuste: boolean; choisis: number;
  onGlisse: (sorte: SorteWidget, coin: { x: number; y: number } | null) => void;
  onPoser: (sorte: SorteWidget, coin: { x: number; y: number }, depuis: DOMRect) => void;
  onAjouter: (sorte: SorteWidget, depuis: DOMRect) => void;
  onComposer: (id: string) => void;
  onAjuster: () => void;
  onAligner: (bord: (typeof ALIGNEMENTS)[number]["bord"]) => void;
  onRepartir: (axe: "x" | "y") => void;
}

export function OutilsSynthese(p: ProprietesOutils) {
  return (
    <DansEmplacement nom="outils">
      <div className="sy-outils" role="toolbar" aria-label="Outils de la page de synthèse" data-essai="outils-synthese">
        <CarteAjout pageRef={p.pageRef} zoom={p.zoom} onGlisse={p.onGlisse} onPoser={p.onPoser} onAjouter={p.onAjouter} />
        <Menu elements={COMPOSITIONS.map((c) => ({ libelle: c.titre, icone: "tableauDeBord", action: () => p.onComposer(c.id) }))}>
          <Bouton variante="discret" taille="petit" iconeFin="chevronBas" data-essai="compositions">Compositions</Bouton>
        </Menu>
        <BoutonIcone icone="pleinEcran" libelle="Ajuster la page à la fenêtre" raccourci="F" taille="petit" actif={p.ajuste} onClick={p.onAjuster} />
        <AnimatePresence>
          {p.choisis > 1 && (
            <motion.span key="aligner" className="sy-outils-groupe" variants={apparition} initial="cache" animate="visible" exit="sortie">
              <span className="sy-outils-filet" />
              {ALIGNEMENTS.map((a) => <BoutonOutil key={a.bord} nom={a.bord} libelle={a.libelle} raccourci={a.raccourci} onClick={() => p.onAligner(a.bord)} />)}
              <BoutonOutil nom="repartirH" libelle="Répartir horizontalement" raccourci="Alt+Maj+H" desactive={p.choisis < 3} onClick={() => p.onRepartir("x")} />
              <BoutonOutil nom="repartirV" libelle="Répartir verticalement" raccourci="Alt+Maj+V" desactive={p.choisis < 3} onClick={() => p.onRepartir("y")} />
            </motion.span>
          )}
        </AnimatePresence>
      </div>
    </DansEmplacement>
  );
}

export interface ProprietesPied {
  pages: PageSynthese[]; courante: string; onChoisir: (id: string) => void; modifications?: ModificationsPages;
  /** Zoom du canevas ; absent en lecture seule. */
  zoom?: { valeur: number; plus: () => void; moins: () => void; reel: () => void };
}

export function PiedSynthese({ pages, courante, onChoisir, modifications, zoom }: ProprietesPied) {
  return (
    <DansEmplacement nom="pied">
      <div className="sy-pied" data-essai="pied-synthese">
        <Pages pages={pages} courante={courante} onChoisir={onChoisir} modifications={modifications} />
        {zoom && (
          <div className="sy-zoom-groupe" role="group" aria-label="Zoom de la page">
            <BoutonIcone icone="zoomMoins" libelle="Zoom arrière (touche −)" taille="petit" onClick={zoom.moins} />
            <Infobulle contenu="Taille réelle" raccourci="0"><button type="button" className="sy-zoom chiffres" data-essai="zoom" onClick={zoom.reel}>{Math.round(zoom.valeur * 100)} %</button></Infobulle>
            <BoutonIcone icone="zoomPlus" libelle="Zoom avant (touche +)" taille="petit" onClick={zoom.plus} />
          </div>
        )}
      </div>
    </DansEmplacement>
  );
}
