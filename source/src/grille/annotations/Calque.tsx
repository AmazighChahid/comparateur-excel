// Calque des annotations, posé par le tableau dans son contenu qui défile : formes ancrées aux cellules, tracé d'une nouvelle annotation à la souris.
import { AnimatePresence } from "motion/react";
import { memo, useRef, useState, type PointerEvent } from "react";
import type { Annotation } from "../../types";
import type { Position, Rectangle } from "../tableau";
import { Dessin } from "./Dessin";
import { Forme, type RappelsForme } from "./Forme";
import { aLEndroit, styleCouleur, tracer, type Boite, type Point, type Sorte } from "./modele";

/** Gestes du calque : une boîte est en px du contenu (zoom compris) ; l'ancre est la cellule sous son coin haut gauche, ou null hors des cellules. */
export interface RappelsCalque extends RappelsForme {
  creer(sorte: Sorte, boite: Boite, ancre: Position | null): void;
}

/** Cellule sous un point du contenu, cherchée parmi les cellules affichées ; une cellule figée passe devant celle qui défile dessous : on garde celle dont le rectangle contient le point. */
export function celluleSous(calque: HTMLElement, point: Point, rectangleDe: (p: Position) => Rectangle | null): Position | null {
  const origine = calque.getBoundingClientRect();
  for (const element of document.elementsFromPoint(origine.left + point.x, origine.top + point.y)) {
    if (!(element instanceof HTMLElement) || !element.matches(".te-c[data-cle][data-colonne]")) continue;
    const p = { cle: element.dataset.cle ?? "", colonne: element.dataset.colonne ?? "" }, r = rectangleDe(p);
    if (r && point.x >= r.x && point.x < r.x + r.largeur && point.y >= r.y && point.y < r.y + r.hauteur) return p;
  }
  return null;
}

interface Proprietes {
  annotations: Annotation[]; rectangleDe: (p: Position) => Rectangle | null; zoom: number;
  outil: Sorte | null; choisie: string | null; edition: string | null; nee: string | null; editable: boolean; couleur: string;
  rappels: RappelsCalque;
}

export const Calque = memo(function Calque({ annotations, rectangleDe, zoom, outil, choisie, edition, nee, editable, couleur, rappels }: Proprietes) {
  const racine = useRef<HTMLDivElement>(null);
  const [trace, setTrace] = useState<{ depart: Point; arrivee: Point } | null>(null);
  const point = (e: PointerEvent<HTMLElement>): Point => {
    const r = racine.current?.getBoundingClientRect();
    return { x: e.clientX - (r?.left ?? 0), y: e.clientY - (r?.top ?? 0) };
  };
  const finir = (e: PointerEvent<HTMLDivElement>) => {
    if (!trace || !outil || !racine.current) return;
    setTrace(null);
    const boite = tracer(outil, trace.depart, point(e), zoom);
    rappels.creer(outil, boite, celluleSous(racine.current, aLEndroit(boite), rectangleDe));
  };
  const apercu = trace && outil ? tracer(outil, trace.depart, trace.arrivee, zoom) : null;
  const boiteApercu = apercu && aLEndroit(apercu);

  return (
    <div ref={racine} className="an-calque" data-essai="calque-annotations">
      <AnimatePresence>
        {annotations.map((a) => {
          const ancre = rectangleDe({ cle: a.cle, colonne: a.colonne });
          return ancre && <Forme key={a.id} a={a} ancre={ancre} zoom={zoom} choisie={a.id === choisie} edition={a.id === edition} editable={editable && !outil} nee={a.id === nee} rappels={rappels} />;
        })}
      </AnimatePresence>
      {outil && editable && (
        <div
          className={`an-capture outil-${outil}`} data-essai="capture-annotations"
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.stopPropagation();
            e.currentTarget.setPointerCapture(e.pointerId);
            const p = point(e);
            setTrace({ depart: p, arrivee: p });
          }}
          onPointerMove={(e) => { if (trace) setTrace({ ...trace, arrivee: point(e) }); }}
          onPointerUp={finir}
          onPointerCancel={() => setTrace(null)}
          onContextMenu={(e) => e.preventDefault()}
        >
          {apercu && boiteApercu && (
            <div className={`an-apercu an-forme sorte-${outil}`} style={{ left: boiteApercu.x, top: boiteApercu.y, width: boiteApercu.largeur, height: boiteApercu.hauteur, ...styleCouleur(couleur), fontSize: 13 * zoom }}>
              <Dessin sorte={outil} largeur={boiteApercu.largeur} hauteur={boiteApercu.hauteur} sens={{ x: Math.sign(apercu.largeur) || 1, y: Math.sign(apercu.hauteur) || 1 }} />
            </div>
          )}
        </div>
      )}
    </div>
  );
});
