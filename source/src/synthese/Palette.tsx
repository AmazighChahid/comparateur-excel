// Palette des widgets (carte « Ajouter ») : tuiles avec aperçu ; glissée sur la page, une tuile devient un fantôme à la taille du widget qui se pose à l'endroit du dépôt ; double-clic ou Entrée l'ajoute au centre.
import { animate, AnimatePresence, motion, useMotionValue } from "motion/react";
import { useRef, useState, type PointerEvent, type ReactElement, type RefObject } from "react";
import { createPortal } from "react-dom";
import type { SorteWidget } from "../types";
import { cascade, echelleAppui, echelleSouleve, soulevementSurvol, ressortFerme, transitionImmediate, transitionSortie, useMouvementReduit } from "../ui";
import { FICHES, SORTES } from "./modele";

/** Aperçu dessiné d'une sorte de widget, aux couleurs des séries. */
export function Apercu({ sorte }: { sorte: SorteWidget }) {
  const dessins: Record<SorteWidget, ReactElement> = {
    indicateur: <><rect x="6" y="9" width="30" height="7" rx="2" className="ap-plein" /><rect x="6" y="20" width="16" height="4" rx="2" className="ap-favorable" /><path d="M30 26l6-5 5 3 7-8" className="ap-trait" /></>,
    barres: <>{[[8, 14], [14, 9], [22, 18], [28, 12], [36, 6], [42, 10]].map(([x, h], i) => <rect key={i} x={x} y={28 - h} width="5" height={h} rx="1" className={i % 2 ? "ap-serie2" : "ap-plein"} />)}</>,
    pont: <><rect x="6" y="10" width="6" height="18" rx="1" className="ap-plein" /><rect x="15" y="6" width="6" height="4" rx="1" className="ap-defavorable" /><rect x="24" y="6" width="6" height="7" rx="1" className="ap-favorable" /><rect x="33" y="10" width="6" height="3" rx="1" className="ap-defavorable" /><rect x="42" y="7" width="6" height="21" rx="1" className="ap-plein" /></>,
    tendance: <><path d="M6 24l9-6 8 3 9-10 9 4 7-7" className="ap-trait" /><path d="M6 24l9-6 8 3 9-10 9 4 7-7V29H6Z" className="ap-aire" /></>,
    principaux: <>{[8, 15, 22].map((y, i) => <g key={y}><rect x="6" y={y} width="4" height="4" rx="1" className={i === 1 ? "ap-favorable" : "ap-defavorable"} /><rect x="13" y={y} width={24 - i * 4} height="4" rx="2" className="ap-doux" /><rect x="41" y={y} width="7" height="4" rx="2" className="ap-plein" /></g>)}</>,
    jauge: <><circle cx="27" cy="17" r="10" className="ap-piste" /><path d="M27 7a10 10 0 1 1-9.5 13.1" className="ap-arc" /></>,
    tableau: <>{[7, 13, 19, 25].map((y) => <g key={y}>{[6, 20, 34].map((x) => <rect key={x} x={x} y={y} width="12" height="4" rx="1" className={y === 13 && x === 20 ? "ap-marque" : "ap-doux"} />)}</g>)}</>,
    texte: <><rect x="6" y="8" width="34" height="6" rx="2" className="ap-plein" /><rect x="6" y="18" width="42" height="3" rx="1.5" className="ap-doux" /><rect x="6" y="24" width="28" height="3" rx="1.5" className="ap-doux" /></>,
    forme: <><rect x="6" y="7" width="20" height="16" rx="3" className="ap-contour" /><ellipse cx="38" cy="19" rx="9" ry="7" className="ap-contour" /></>,
    image: <><rect x="6" y="5" width="42" height="24" rx="3" className="ap-doux" /><path d="M10 26l10-10 8 7 5-4 11 7Z" className="ap-plein" /><circle cx="37" cy="11" r="3" className="ap-marque" /></>,
  };
  return <svg className="sy-apercu" viewBox="0 0 54 34" aria-hidden="true">{dessins[sorte]}</svg>;
}

interface Fantome { sorte: SorteWidget; depart: DOMRect; prise: { fx: number; fy: number }; dedans: boolean }

export interface ProprietesPalette {
  pageRef: RefObject<HTMLDivElement | null>; zoom: number;
  /** Début et fin d'un glisser : la carte qui porte la palette s'efface, puis se ferme. */
  onDebut: () => void; onFin: () => void;
  /** Coin haut gauche voulu du widget glissé, en px de la page ; null hors de la page. */
  onGlisse: (sorte: SorteWidget, coin: { x: number; y: number } | null) => void;
  /** Dépôt sur la page : le widget naît du fantôme. */
  onPoser: (sorte: SorteWidget, coin: { x: number; y: number }, depuis: DOMRect) => void;
  /** Double-clic ou Entrée : au centre de la vue, né de la tuile. */
  onAjouter: (sorte: SorteWidget, depuis: DOMRect) => void;
}

export function Palette({ pageRef, zoom, onDebut, onFin, onGlisse, onPoser, onAjouter }: ProprietesPalette) {
  const reduit = useMouvementReduit();
  const [fantome, setFantome] = useState<Fantome | null>(null);
  // Posé sur la page, le fantôme s'efface d'un coup : le widget naît à sa place ; lâché ailleurs, il retourne à sa tuile.
  const [pose, setPose] = useState(false);
  const appui = useRef<{ sorte: SorteWidget; x: number; y: number; tuile: DOMRect } | null>(null);
  const element = useRef<HTMLDivElement>(null);
  const x = useMotionValue(0), y = useMotionValue(0), largeur = useMotionValue(0), hauteur = useMotionValue(0);

  /** Taille du fantôme : celle de la tuile hors de la page, celle du widget zoomé sur la page. */
  const tailleDe = (f: Fantome, dedans: boolean) => (dedans ? { l: FICHES[f.sorte].largeur * zoom, h: FICHES[f.sorte].hauteur * zoom } : { l: f.depart.width, h: f.depart.height });
  const sur = (px: number, py: number) => {
    const cadre = pageRef.current?.getBoundingClientRect();
    return !!cadre && px >= cadre.left && px <= cadre.right && py >= cadre.top && py <= cadre.bottom;
  };
  const coinDe = (f: Fantome, px: number, py: number) => {
    const cadre = pageRef.current?.getBoundingClientRect();
    if (!cadre) return { x: 0, y: 0 };
    return { x: (px - cadre.left) / zoom - FICHES[f.sorte].largeur * f.prise.fx, y: (py - cadre.top) / zoom - FICHES[f.sorte].hauteur * f.prise.fy };
  };

  // Le fantôme courant, lu par les écouteurs de la fenêtre posés à l'appui.
  const courant = useRef<Fantome | null>(null);
  const poserFantome = (f: Fantome | null) => {
    courant.current = f;
    setFantome(f);
  };
  // Le geste se suit sur toute la fenêtre, de l'appui sur la tuile au relâchement.
  const appuyer = (e: PointerEvent<HTMLButtonElement>, sorte: SorteWidget) => {
    if (e.button !== 0) return;
    // Le geste ne sélectionne pas le texte voisin.
    e.preventDefault();
    appui.current = { sorte, x: e.clientX, y: e.clientY, tuile: e.currentTarget.getBoundingClientRect() };
    const fin = (evenement: globalThis.PointerEvent) => {
      window.removeEventListener("pointermove", deplacer);
      window.removeEventListener("pointerup", fin);
      window.removeEventListener("pointercancel", fin);
      lacher(evenement);
    };
    window.addEventListener("pointermove", deplacer);
    window.addEventListener("pointerup", fin);
    window.addEventListener("pointercancel", fin);
  };
  const deplacer = (e: globalThis.PointerEvent) => {
    const a = appui.current;
    if (!a) return;
    let f = courant.current;
    if (!f) {
      if (Math.hypot(e.clientX - a.x, e.clientY - a.y) < 4) return;
      f = { sorte: a.sorte, depart: a.tuile, prise: { fx: (a.x - a.tuile.left) / a.tuile.width, fy: (a.y - a.tuile.top) / a.tuile.height }, dedans: false };
      largeur.jump(a.tuile.width);
      hauteur.jump(a.tuile.height);
      onDebut();
    }
    const dedans = sur(e.clientX, e.clientY);
    if (dedans !== f.dedans || f !== courant.current) {
      f = { ...f, dedans };
      poserFantome(f);
      const t = tailleDe(f, dedans);
      if (reduit) {
        largeur.jump(t.l);
        hauteur.jump(t.h);
      } else {
        animate(largeur, t.l, ressortFerme);
        animate(hauteur, t.h, ressortFerme);
      }
    }
    // Le point saisi reste sous le pointeur pendant que le fantôme change de taille.
    x.jump(e.clientX - f.prise.fx * largeur.get());
    y.jump(e.clientY - f.prise.fy * hauteur.get());
    onGlisse(f.sorte, dedans ? coinDe(f, e.clientX, e.clientY) : null);
  };
  const lacher = (e: globalThis.PointerEvent) => {
    const f = courant.current;
    appui.current = null;
    if (!f) return;
    onGlisse(f.sorte, null);
    const dedans = sur(e.clientX, e.clientY) && element.current !== null;
    if (dedans && element.current) onPoser(f.sorte, coinDe(f, e.clientX, e.clientY), element.current.getBoundingClientRect());
    setPose(dedans);
    poserFantome(null);
    onFin();
  };

  return (
    <div className="sy-palette" role="list" aria-label="Widgets à poser sur la page" data-essai="palette">
      {SORTES.map((sorte, i) => {
        const fiche = FICHES[sorte];
        return (
          <motion.button
            key={sorte} type="button" role="listitem" className="sy-tuile" data-sorte={sorte} aria-label={`${fiche.libelle}\u00a0: ${fiche.detail}. Entrée pour l'ajouter au centre de la page.`}
            variants={cascade} custom={i} initial="cache" animate="visible" whileHover={{ y: soulevementSurvol }} whileTap={{ scale: echelleAppui }}
            onPointerDown={(e) => appuyer(e, sorte)}
            onDoubleClick={(e) => onAjouter(sorte, e.currentTarget.getBoundingClientRect())}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onAjouter(sorte, e.currentTarget.getBoundingClientRect()); } }}
          >
            <Apercu sorte={sorte} />
            <span>{fiche.libelle}</span>
          </motion.button>
        );
      })}
      <p className="sy-palette-aide">Glissez un widget sur la page, ou double-cliquez pour l'ajouter au centre.</p>
      {createPortal(
        <AnimatePresence custom={pose}>
          {fantome && (
            <motion.div
              ref={element} key="fantome" className={`sy-fantome${fantome.dedans ? " dedans" : ""}`} aria-hidden="true"
              style={{ x, y, width: largeur, height: hauteur }}
              initial={{ opacity: 0.6, scale: 1, rotate: 0 }} animate={{ opacity: 0.94, scale: echelleSouleve, rotate: fantome.dedans || reduit ? 0 : -2 }}
              variants={{ sortie: (posee: boolean) => (posee ? { opacity: 0, transition: transitionImmediate } : { opacity: 0, x: fantome.depart.left, y: fantome.depart.top, width: fantome.depart.width, height: fantome.depart.height, transition: reduit ? transitionSortie : ressortFerme }) }}
              exit="sortie"
            >
              <Apercu sorte={fantome.sorte} />
              <span>{FICHES[fantome.sorte].libelle}</span>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </div>
  );
}
