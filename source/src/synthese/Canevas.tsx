// Canevas de la page : fond tramé, zoom, widgets déplacés et étirés à la souris (un geste = une entrée d'annulation), sélection au clic et au rectangle, guides d'alignement.
import { AnimatePresence, motion, useSpring } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type DragEvent, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject } from "react";
import type { Widget } from "../types";
import { fondu, MenuContextuel, ressortSouple, useMouvementReduit, type ElementMenu } from "../ui";
import { aimanter, arretsDeTaille, ciblesDe, guidesDe, type Guide, type Rect } from "./aimantation";
import { Cadre, type Direction, type Gestes } from "./Cadre";
import { GRILLE, PAGE, tailleMin } from "./modele";
import type { Rappels } from "./widgets/Contenu";

/** Seuil d'aimantation aux voisins, en px de l'écran. */
const SEUIL = 6;
/** Au-delà de cette distance (px de l'écran), un appui devient un déplacement. */
const DEPART = 3;

export interface ProprietesCanevas {
  /** Page affichée : changer de page remplace les widgets d'un coup, les nouveaux entrent en cascade. */
  pageId: string; widgets: Widget[]; zoom: number;
  pageRef: RefObject<HTMLDivElement | null>; sceneRef: RefObject<HTMLDivElement | null>;
  selection: string[]; setSelection: (ids: string[]) => void;
  edition: string | null;
  /** Emplacement d'un widget glissé depuis la palette, et ses guides. */
  depot: { rect: Rect; guides: Guide[] } | null;
  naissances: Record<string, DOMRect>; onNe: (id: string) => void;
  rappels: Rappels;
  menuWidget: (id: string) => ElementMenu[]; menuPage: () => ElementMenu[];
  onModifier: (changements: Record<string, Partial<Widget>>) => void;
  onEditer: (id: string) => void;
  onTouche: (id: string, evenement: KeyboardEvent<HTMLDivElement>) => void;
  onZoomMolette: (facteur: number, ancre: { x: number; y: number }) => void;
  onFichiers: (fichiers: File[], x: number, y: number) => void;
  vide: ReactNode;
}

interface Geste { ids: string[]; depart: Record<string, { x: number; y: number }>; pointeur: { x: number; y: number }; bouge: boolean; dernier: { x: number; t: number } }
interface Lasso { x0: number; y0: number; x1: number; y1: number; base: string[] }

const coupe = (a: Rect, b: Rect) => a.x < b.x + b.largeur && b.x < a.x + a.largeur && a.y < b.y + b.hauteur && b.y < a.y + a.hauteur;
const rectDeLasso = (l: Lasso): Rect => ({ x: Math.min(l.x0, l.x1), y: Math.min(l.y0, l.y1), largeur: Math.abs(l.x1 - l.x0), hauteur: Math.abs(l.y1 - l.y0) });

export function Canevas(p: ProprietesCanevas) {
  const { widgets, zoom, selection, setSelection } = p;
  const reduit = useMouvementReduit();
  const [provisoire, setProvisoire] = useState<Record<string, Partial<Widget>>>({});
  const [guides, setGuides] = useState<Guide[]>([]);
  const [mesure, setMesure] = useState<{ rect: Rect; sorte: "position" | "taille" } | null>(null);
  const [souleves, setSouleves] = useState<string[]>([]);
  const [lasso, setLasso] = useState<Lasso | null>(null);
  const geste = useRef<Geste | null>(null);
  const courant = useRef(provisoire);
  courant.current = provisoire;
  const inclinaison = useSpring(0, ressortSouple);
  const affiches = widgets.map((w) => (provisoire[w.id] ? { ...w, ...provisoire[w.id] } : w));
  // Widgets qui paraissent ensemble (page changée, composition posée) : ils entrent en cascade, dans l'ordre de la page.
  const connus = useRef(new Set<string>());
  const nouveaux = affiches.filter((w) => !connus.current.has(w.id)).map((w) => w.id);
  useEffect(() => { for (const w of affiches) connus.current.add(w.id); });
  const voisinsDe = (ids: string[]) => widgets.filter((w) => !ids.includes(w.id));

  const versPage = (x: number, y: number) => {
    const cadre = p.pageRef.current?.getBoundingClientRect();
    return cadre ? { x: (x - cadre.left) / zoom, y: (y - cadre.top) / zoom } : { x: 0, y: 0 };
  };

  const gestes: Gestes = {
    saisir(id, x, y, ajouter) {
      const choisie = ajouter ? (selection.includes(id) ? selection.filter((s) => s !== id) : [...selection, id]) : selection.includes(id) ? selection : [id];
      if (choisie !== selection) setSelection(choisie);
      const ids = choisie.includes(id) ? choisie : [id];
      geste.current = { ids, depart: Object.fromEntries(widgets.filter((w) => ids.includes(w.id)).map((w) => [w.id, { x: w.x, y: w.y }])), pointeur: { x, y }, bouge: false, dernier: { x, t: performance.now() } };
    },
    glisser(id, x, y) {
      const g = geste.current;
      const w = widgets.find((v) => v.id === id);
      if (!g || !w) return { x: w?.x ?? 0, y: w?.y ?? 0 };
      if (!g.bouge && Math.hypot(x - g.pointeur.x, y - g.pointeur.y) < DEPART) return g.depart[id];
      if (!g.bouge) setSouleves(g.ids);
      g.bouge = true;
      const brut = { x: g.depart[id].x + (x - g.pointeur.x) / zoom, y: g.depart[id].y + (y - g.pointeur.y) / zoom, largeur: w.largeur, hauteur: w.hauteur };
      const aimante = aimanter(brut, voisinsDe(g.ids), SEUIL / zoom);
      // Le groupe se déplace d'un seul bloc et reste dans la page.
      const groupe = widgets.filter((v) => g.ids.includes(v.id));
      const bornes = { gauche: Math.min(...groupe.map((v) => g.depart[v.id].x)), haut: Math.min(...groupe.map((v) => g.depart[v.id].y)), droite: Math.max(...groupe.map((v) => g.depart[v.id].x + v.largeur)), bas: Math.max(...groupe.map((v) => g.depart[v.id].y + v.hauteur)) };
      const dx = Math.min(Math.max(aimante.x - g.depart[id].x, -bornes.gauche), PAGE.largeur - bornes.droite), dy = Math.min(Math.max(aimante.y - g.depart[id].y, -bornes.haut), PAGE.hauteur - bornes.bas);
      setProvisoire(Object.fromEntries(g.ids.map((i) => [i, { x: g.depart[i].x + dx, y: g.depart[i].y + dy }])));
      setGuides(aimante.guides);
      setMesure({ rect: { ...brut, x: g.depart[id].x + dx, y: g.depart[id].y + dy }, sorte: "position" });
      // Inclinaison selon la vitesse horizontale : quelques degrés au plus, ramenée en ressort.
      const t = performance.now(), vitesse = (x - g.dernier.x) / Math.max(8, t - g.dernier.t);
      g.dernier = { x, t };
      if (!reduit) inclinaison.set(Math.max(-4, Math.min(4, vitesse * 3)));
      return { x: g.depart[id].x + dx, y: g.depart[id].y + dy };
    },
    lacher() {
      const g = geste.current;
      geste.current = null;
      inclinaison.set(0);
      setSouleves([]);
      setGuides([]);
      setMesure(null);
      if (g?.bouge) p.onModifier(courant.current);
      setProvisoire({});
    },
    etirerDebut(id, direction: Direction) {
      const w = widgets.find((v) => v.id === id);
      if (!w) return {};
      setSelection([id]);
      const voisins = voisinsDe([id]), seuil = SEUIL / zoom;
      const arrets: { x?: number[]; y?: number[] } = {};
      if (/right/i.test(direction)) arrets.x = arretsDeTaille(w.x, 1, ciblesDe(voisins, "x"), PAGE.largeur, seuil);
      if (/left/i.test(direction)) arrets.x = arretsDeTaille(w.x + w.largeur, -1, ciblesDe(voisins, "x"), PAGE.largeur, seuil);
      if (/bottom/i.test(direction)) arrets.y = arretsDeTaille(w.y, 1, ciblesDe(voisins, "y"), PAGE.hauteur, seuil);
      if (/top/i.test(direction)) arrets.y = arretsDeTaille(w.y + w.hauteur, -1, ciblesDe(voisins, "y"), PAGE.hauteur, seuil);
      // Un trait plus fin que la grille s'étire au pixel près entre son épaisseur et 8 px.
      const [minX, minY] = tailleMin(w.sorte, w.reglages), fins = (min: number) => Array.from({ length: Math.max(0, GRILLE - min) }, (_, i) => min + i);
      if (arrets.x) arrets.x = [...fins(minX), ...arrets.x];
      if (arrets.y) arrets.y = [...fins(minY), ...arrets.y];
      return arrets;
    },
    etirer(id, rect) {
      setGuides(guidesDe(rect, voisinsDe([id])));
      setMesure({ rect, sorte: "taille" });
    },
    etirerFin(id, rect) {
      setGuides([]);
      setMesure(null);
      p.onModifier({ [id]: rect });
    },
  };

  // Rectangle de sélection, tiré depuis le fond de la page.
  const tirer = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || e.target !== e.currentTarget) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    p.sceneRef.current?.focus({ preventScroll: true });
    const { x, y } = versPage(e.clientX, e.clientY);
    const base = e.shiftKey ? selection : [];
    setLasso({ x0: x, y0: y, x1: x, y1: y, base });
    setSelection(base);
  };
  const etendre = (e: PointerEvent<HTMLDivElement>) => {
    if (!lasso) return;
    const { x, y } = versPage(e.clientX, e.clientY);
    const suivant = { ...lasso, x1: x, y1: y }, zone = rectDeLasso(suivant);
    setLasso(suivant);
    setSelection([...new Set([...lasso.base, ...widgets.filter((w) => coupe(w, zone)).map((w) => w.id)])]);
  };

  // Molette avec Ctrl : zoom autour du pointeur ; le navigateur ne zoome pas la page entière.
  useEffect(() => {
    const scene = p.sceneRef.current;
    if (!scene) return;
    const molette = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      p.onZoomMolette(Math.exp(-e.deltaY * 0.0015), { x: e.clientX, y: e.clientY });
    };
    scene.addEventListener("wheel", molette, { passive: false });
    return () => scene.removeEventListener("wheel", molette);
  }, [p.onZoomMolette]);

  const deposer = (e: DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer.types.includes("Files")) return;
    e.preventDefault();
    const { x, y } = versPage(e.clientX, e.clientY);
    p.onFichiers([...e.dataTransfer.files], x, y);
  };

  const seul = selection.length === 1;
  // Le zoom passe aux poignées et aux guides, qui gardent leur épaisseur à l'écran.
  const stylePage: CSSProperties & { "--zoom": number } = { transform: `scale(${zoom})`, "--zoom": zoom };
  const zoneLasso = lasso ? rectDeLasso(lasso) : null;
  const tousGuides = p.depot ? p.depot.guides : guides;
  return (
    <div ref={p.sceneRef} className="sy-scene" tabIndex={-1} data-essai="scene" onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) e.preventDefault(); }} onDrop={deposer} onPointerDown={(e) => { if (e.target === e.currentTarget) setSelection([]); }}>
      <div className="sy-feuille" style={{ width: PAGE.largeur * zoom, height: PAGE.hauteur * zoom }}>
        <MenuContextuel elements={p.menuPage}>
          <div ref={p.pageRef} className="sy-page" data-essai="page" style={stylePage} onPointerDown={tirer} onPointerMove={etendre} onPointerUp={() => setLasso(null)} onPointerCancel={() => setLasso(null)}>
            <AnimatePresence key={p.pageId}>
            {affiches.map((w, rang) => (
              <Cadre entree={Math.max(0, nouveaux.indexOf(w.id))}
                key={w.id} widget={w} rang={rang} zoom={zoom} choisi={selection.includes(w.id)} poignees={seul && selection[0] === w.id} souleve={souleves.includes(w.id)} edition={p.edition === w.id}
                inclinaison={inclinaison} naissance={p.naissances[w.id] ?? null} onNe={p.onNe} gestes={gestes} rappels={p.rappels} menu={() => p.menuWidget(w.id)}
                onEditer={p.onEditer} onTouche={p.onTouche} onAtteint={(id) => { if (!selection.includes(id)) setSelection([id]); }}
              />
            ))}
            </AnimatePresence>
            {p.depot && <motion.div className="sy-emplacement" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={fondu} style={{ left: p.depot.rect.x, top: p.depot.rect.y, width: p.depot.rect.largeur, height: p.depot.rect.hauteur }} />}
            <AnimatePresence>
              {tousGuides.map((g) => (
                <motion.div key={`${g.axe}${g.position}`} className={`sy-guide ${g.axe}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={fondu} style={g.axe === "x" ? { left: g.position, top: g.debut, height: g.fin - g.debut } : { top: g.position, left: g.debut, width: g.fin - g.debut }} />
              ))}
            </AnimatePresence>
            {zoneLasso && <div className="sy-lasso" style={{ left: zoneLasso.x, top: zoneLasso.y, width: zoneLasso.largeur, height: zoneLasso.hauteur }} />}
            <AnimatePresence>
              {mesure && (
                <motion.div key="mesure" className="sy-mesure chiffres" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={fondu} style={{ left: mesure.rect.x, top: mesure.rect.y + mesure.rect.hauteur }}>
                  {mesure.sorte === "position" ? `x ${Math.round(mesure.rect.x)} · y ${Math.round(mesure.rect.y)}` : `${Math.round(mesure.rect.largeur)} × ${Math.round(mesure.rect.hauteur)}`}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </MenuContextuel>
        {p.vide}
      </div>
    </div>
  );
}

/** Zoom qui fait tenir la page entière dans la scène, marges comprises. */
export function zoomAjuste(largeur: number, hauteur: number): number {
  return Math.max(0.2, Math.min(2, (largeur - 64) / PAGE.largeur, (hauteur - 64) / PAGE.hauteur));
}

/** Taille de la scène, suivie au redimensionnement. */
export function useTailleScene(scene: RefObject<HTMLDivElement | null>) {
  const [taille, setTaille] = useState({ largeur: 0, hauteur: 0 });
  useLayoutEffect(() => {
    const element = scene.current;
    if (!element) return;
    const relever = () => setTaille({ largeur: element.clientWidth, hauteur: element.clientHeight });
    const observateur = new ResizeObserver(relever);
    observateur.observe(element);
    relever();
    return () => observateur.disconnect();
  }, []);
  return taille;
}
