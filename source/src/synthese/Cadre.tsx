// Cadre d'un widget sur le canevas (react-rnd) : déplacement et redimensionnement aimantés, objet soulevé et incliné selon la vitesse, pose en ressort, naissance depuis la palette.
import { animate, motion, useMotionValue, type MotionValue } from "motion/react";
import { startTransition, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { Rnd } from "react-rnd";
import type { Widget } from "../types";
import { cascadeEcart, cascadeMaximum, echelleSouleve, MenuContextuel, ressortRebond, Squelette, transitionRebond, transitionSortie, transitionSouple, useMouvementReduit, type ElementMenu } from "../ui";
import type { Rect } from "./aimantation";
import { FICHES, tailleMin } from "./modele";
import { Contenu, type Rappels } from "./widgets/Contenu";

export type Direction = "top" | "right" | "bottom" | "left" | "topRight" | "bottomRight" | "bottomLeft" | "topLeft";

/** Gestes que le canevas mène pour tous les widgets : il connaît la sélection, les voisins et le zoom. */
export interface Gestes {
  /** Appui sur un widget : sélection, puis départ d'un déplacement possible. */
  saisir(id: string, x: number, y: number, ajouter: boolean): void;
  /** Pointeur déplacé : rend la position aimantée du widget mené. */
  glisser(id: string, x: number, y: number): { x: number; y: number };
  lacher(id: string): void;
  /** Début d'un redimensionnement : tailles d'arrêt de chaque axe étiré (re-resizable `snap`). */
  etirerDebut(id: string, direction: Direction): { x?: number[]; y?: number[] };
  etirer(id: string, rect: Rect): void;
  etirerFin(id: string, rect: Rect): void;
}

interface Proprietes {
  widget: Widget; rang: number; zoom: number;
  choisi: boolean; poignees: boolean; souleve: boolean; edition: boolean;
  inclinaison: MotionValue<number>;
  /** Rectangle (en px de la fenêtre) d'où le widget naît : tuile ou fantôme de la palette. */
  naissance: DOMRect | null;
  /** Rang d'entrée parmi les widgets qui paraissent ensemble : retard de la cascade. */
  entree: number;
  onNe: (id: string) => void;
  gestes: Gestes; rappels: Rappels;
  menu: () => ElementMenu[];
  onEditer: (id: string) => void;
  onTouche: (id: string, evenement: KeyboardEvent<HTMLDivElement>) => void;
  /** Widget atteint au clavier (Tab) ou par un clic droit : il devient la sélection s'il n'en est pas. */
  onAtteint: (id: string) => void;
}

const DIRECTIONS: Direction[] = ["top", "right", "bottom", "left", "topRight", "bottomRight", "bottomLeft", "topLeft"];

export function Cadre({ entree, widget, rang, zoom, choisi, poignees, souleve, edition, inclinaison, naissance, onNe, gestes, rappels, menu, onEditer, onTouche, onAtteint }: Proprietes) {
  const rnd = useRef<Rnd>(null);
  const carte = useRef<HTMLDivElement>(null);
  const reduit = useMouvementReduit();
  const [arrets, setArrets] = useState<{ x?: number[]; y?: number[] }>({});
  // Le retard de la cascade ne vaut que pour l'entrée.
  const monte = useRef(false);
  useEffect(() => { monte.current = true; }, []);
  // Un widget de données paraît d'abord en squelette : sa pose répond tout de suite, ses données se calculent ensuite, sans bloquer l'image.
  const [pret, setPret] = useState(!FICHES[widget.sorte].donnees);
  useEffect(() => { startTransition(() => setPret(true)); }, []);
  // Naissance : la carte part du rectangle de la palette et se pose en ressort à sa place (FLIP, en px de la page zoomée).
  const nx = useMotionValue(0), ny = useMotionValue(0), sx = useMotionValue(1), sy = useMotionValue(1);
  useLayoutEffect(() => {
    if (!naissance || !carte.current) return;
    onNe(widget.id);
    if (reduit) return;
    const ici = carte.current.getBoundingClientRect();
    nx.jump((naissance.left - ici.left) / zoom);
    ny.jump((naissance.top - ici.top) / zoom);
    sx.jump(naissance.width / ici.width);
    sy.jump(naissance.height / ici.height);
    for (const [valeur, cible] of [[nx, 0], [ny, 0], [sx, 1], [sy, 1]] as const) animate(valeur, cible, ressortRebond);
  }, [naissance]);
  const [min0, min1] = tailleMin(widget.sorte, widget.reglages);
  // Zones de prise centrées sur le bord, 12 px à l'écran mais 16 px de la page au plus : elles laissent l'intérieur d'un petit widget au double-clic ; sur un trait plus fin, les deux bords opposés ne se chevauchent pas.
  const t = Math.max(6, Math.min(12 / zoom, 16)), c = t * 1.6;
  const tv = Math.min(t, Math.max(2, widget.hauteur / 2)), th = Math.min(t, Math.max(2, widget.largeur / 2));
  const bord = { top: { top: -tv / 2, height: tv }, bottom: { bottom: -tv / 2, height: tv }, left: { left: -th / 2, width: th }, right: { right: -th / 2, width: th } };
  const coin = (v: "top" | "bottom", h: "left" | "right") => ({ [v]: -c / 2, [h]: -c / 2, width: c, height: c });
  const zones = { ...bord, topLeft: coin("top", "left"), topRight: coin("top", "right"), bottomLeft: coin("bottom", "left"), bottomRight: coin("bottom", "right") };
  const estimer = (taille: HTMLElement, position: { x: number; y: number }): Rect => ({ x: Math.round(position.x), y: Math.round(position.y), largeur: Math.round(taille.offsetWidth), hauteur: Math.round(taille.offsetHeight) });
  return (
    <Rnd
      ref={rnd} className={`sy-cadre${choisi ? " choisi" : ""}${souleve ? " souleve" : ""}${edition ? " edition" : ""}`}
      data-widget={widget.id} data-sorte={widget.sorte} data-rect={`${widget.x},${widget.y},${widget.largeur},${widget.hauteur}`} data-selectionne={choisi || undefined}
      style={{ zIndex: souleve ? 1000 + rang : rang + 1 }}
      scale={zoom} bounds="parent" position={{ x: widget.x, y: widget.y }} size={{ width: widget.largeur, height: widget.hauteur }} minWidth={min0} minHeight={min1}
      cancel=".sy-sans-glisse" disableDragging={edition}
      enableResizing={poignees && !edition} resizeHandleStyles={zones} resizeHandleComponent={Object.fromEntries(DIRECTIONS.map((d) => [d, <span className={`sy-poignee ${d}`} />]))}
      snap={arrets} snapGap={0}
      onDragStart={(e) => {
        if ("clientX" in e) gestes.saisir(widget.id, e.clientX, e.clientY, e.shiftKey);
      }}
      onDrag={(e) => {
        if (!("clientX" in e)) return;
        const position = gestes.glisser(widget.id, e.clientX, e.clientY);
        // react-draggable pose sa propre position après ce rappel : la position aimantée la remplace juste après.
        queueMicrotask(() => rnd.current?.updatePosition(position));
      }}
      onDragStop={() => gestes.lacher(widget.id)}
      onResizeStart={(_e, direction) => setArrets(gestes.etirerDebut(widget.id, direction))}
      onResize={(_e, _d, element, _delta, position) => gestes.etirer(widget.id, estimer(element, position))}
      onResizeStop={(_e, _d, element, _delta, position) => {
        setArrets({});
        gestes.etirerFin(widget.id, estimer(element, position));
      }}
    >
      <motion.div className="sy-naissance" style={{ x: nx, y: ny, scaleX: sx, scaleY: sy, transformOrigin: "0 0" }}>
        <MenuContextuel elements={menu}>
          <motion.div
            ref={carte} className={`sy-carte sorte-${widget.sorte}`} tabIndex={0} role="group" aria-label={`${FICHES[widget.sorte].libelle}${typeof widget.reglages.titre === "string" && widget.reglages.titre ? `\u00a0: ${widget.reglages.titre}` : ""}`} aria-busy={!pret || undefined}
            initial={naissance ? false : { opacity: 0, scale: 0.96, y: 8 }} animate={{ opacity: 1, y: 0, scale: souleve ? echelleSouleve : 1 }} exit={{ opacity: 0, scale: 0.96, transition: transitionSortie }}
            transition={{ ...(souleve ? transitionSouple : transitionRebond), delay: monte.current ? 0 : Math.min(entree, cascadeMaximum - 1) * cascadeEcart * 2 }} style={{ rotate: souleve ? inclinaison : 0 }}
            onDoubleClick={() => onEditer(widget.id)} onKeyDown={(e) => { if (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) e.stopPropagation(); else onTouche(widget.id, e); }}
            onContextMenu={(e) => { e.stopPropagation(); onAtteint(widget.id); }}
            onFocus={(e) => { if (e.target === e.currentTarget && e.currentTarget.matches(":focus-visible")) onAtteint(widget.id); }}
          >
            {pret ? <Contenu id={widget.id} sorte={widget.sorte} reglages={widget.reglages} largeur={widget.largeur} hauteur={widget.hauteur} edition={edition} rappels={rappels} /> : <div className="sy-w sy-attente" data-essai="widget-en-attente"><Squelette lignes={2} /><Squelette forme="bloc" hauteur="100%" /></div>}
          </motion.div>
        </MenuContextuel>
      </motion.div>
    </Rnd>
  );
}
