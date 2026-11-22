// Menus (Floating UI) : menu déroulant, menu contextuel et menu ouvert à un point ; sous-menus, séparateurs, titres, raccourcis ; clavier complet ; ils naissent de leur point d'ancrage.
import { autoUpdate, flip, FloatingFocusManager, FloatingList, FloatingNode, FloatingPortal, offset, safePolygon, shift, size, useClick, useDismiss, useFloating, useFloatingNodeId, useFloatingParentNodeId, useFloatingTree, useHover, useInteractions, useListItem, useListNavigation, useMergeRefs, useRole, useTypeahead, type Placement } from "@floating-ui/react";
import { AnimatePresence, motion } from "motion/react";
import { cloneElement, createContext, useContext, useEffect, useId, useRef, useState, type HTMLProps, type KeyboardEvent, type MouseEvent } from "react";
import { origineDe } from "./flottant";
import { Icone, type NomIcone } from "./icones";
import type { Ancre } from "./Infobulle";
import { naissance, transitionFerme } from "./mouvement";
import { Touche } from "./Touche";

/** Élément d'un menu : action (le type peut s'omettre), sous-menu, séparateur ou titre de groupe. */
export type ElementMenu =
  | { type?: "action"; libelle: string; action: () => void; icone?: NomIcone; raccourci?: string; danger?: boolean; desactive?: boolean; /** Case cochée ou non : élément à cocher. */ coche?: boolean }
  | { type: "sousMenu"; libelle: string; elements: ElementMenu[]; icone?: NomIcone }
  | { type: "separateur" }
  | { type: "titre"; libelle: string };

interface ListeOuverte {
  active: number | null;
  getItemProps: (proprietes?: HTMLProps<HTMLElement>) => Record<string, unknown>;
  pastille: string;
}
const ContexteMenu = createContext<ListeOuverte | null>(null);

function useListeOuverte(): ListeOuverte {
  const liste = useContext(ContexteMenu);
  if (!liste) throw new Error("Élément de menu rendu hors d'un menu");
  return liste;
}

/** Hauteur d'un menu : celle de son contenu tant qu'il tient, sinon la place disponible, et il défile. Le plafond est retiré dès que le contenu tient : flip mesure ainsi la hauteur entière et replace le menu (au-dessus, puis à côté) avant de le faire défiler. */
function borner({ availableHeight, elements }: { availableHeight: number; elements: { floating: HTMLElement } }) {
  const contenu = elements.floating.firstElementChild;
  const hauteur = contenu instanceof HTMLElement ? contenu.scrollHeight + contenu.offsetHeight - contenu.clientHeight : 0;
  if (hauteur <= availableHeight) elements.floating.style.removeProperty("--hauteur-disponible");
  else elements.floating.style.setProperty("--hauteur-disponible", `${Math.max(0, Math.floor(availableHeight))}px`);
}

/** Couche d'un menu : « clic » sur un bouton, « point » d'un clic droit, « survol » d'un sous-menu. */
function useCoucheMenu(ouverture: "clic" | "point" | "survol", placementVoulu: Placement) {
  const imbrique = ouverture === "survol";
  const [ouvert, setOuvert] = useState(false);
  const [active, setActive] = useState<number | null>(null);
  const elementsRef = useRef<Array<HTMLElement | null>>([]);
  const libellesRef = useRef<Array<string | null>>([]);
  const arbre = useFloatingTree();
  const nodeId = useFloatingNodeId();
  const parentId = useFloatingParentNodeId();
  const { refs, floatingStyles, context, placement } = useFloating({ nodeId, open: ouvert, onOpenChange: setOuvert, placement: placementVoulu, whileElementsMounted: autoUpdate, middleware: [offset(imbrique ? { mainAxis: 2, alignmentAxis: -5 } : 4), flip({ padding: 8, crossAxis: "alignment", fallbackAxisSideDirection: "end" }), shift({ padding: 8 }), size({ padding: 8, apply: borner })] });
  const interactions = useInteractions([
    useHover(context, { enabled: imbrique, delay: { open: 60 }, handleClose: safePolygon({ blockPointerEvents: true }) }),
    useClick(context, { enabled: ouverture !== "point", event: "mousedown", toggle: !imbrique, ignoreMouse: imbrique }),
    useRole(context, { role: "menu" }),
    useDismiss(context),
    useListNavigation(context, { listRef: elementsRef, activeIndex: active, nested: imbrique, onNavigate: setActive, loop: true }),
    useTypeahead(context, { listRef: libellesRef, activeIndex: active, onMatch: ouvert ? setActive : undefined }),
  ]);
  // Un choix ferme toute la chaîne de menus ; un menu qui s'ouvre ferme ses voisins de même niveau.
  useEffect(() => {
    if (!arbre) return;
    const toutFermer = () => setOuvert(false);
    const voisinOuvert = (evenement: { nodeId: string; parentId: string | null }) => {
      if (evenement.nodeId !== nodeId && evenement.parentId === parentId) setOuvert(false);
    };
    arbre.events.on("menu-choix", toutFermer);
    arbre.events.on("menu-ouvert", voisinOuvert);
    return () => {
      arbre.events.off("menu-choix", toutFermer);
      arbre.events.off("menu-ouvert", voisinOuvert);
    };
  }, [arbre, nodeId, parentId]);
  useEffect(() => {
    if (ouvert && arbre) arbre.events.emit("menu-ouvert", { nodeId, parentId });
  }, [arbre, ouvert, nodeId, parentId]);
  return { ouverture, ouvert, setOuvert, active, elementsRef, libellesRef, refs, floatingStyles, context, placement, nodeId, ...interactions };
}

type CoucheMenu = ReturnType<typeof useCoucheMenu>;

function Panneau({ couche, elements }: { couche: CoucheMenu; elements: ElementMenu[] }) {
  const pastille = useId();
  return (
    <FloatingNode id={couche.nodeId}>
      <ContexteMenu.Provider value={{ active: couche.active, getItemProps: couche.getItemProps, pastille }}>
        <FloatingList elementsRef={couche.elementsRef} labelsRef={couche.libellesRef}>
          <FloatingPortal>
            <AnimatePresence>
              {couche.ouvert && (
                <FloatingFocusManager context={couche.context} modal={false} initialFocus={couche.ouverture === "survol" ? -1 : couche.ouverture === "point" ? couche.refs.floating : 0} returnFocus={couche.ouverture !== "survol"}>
                  <div ref={couche.refs.setFloating} className="couche" style={couche.floatingStyles} {...couche.getFloatingProps()}>
                    <motion.div className="menu" style={{ transformOrigin: origineDe(couche.placement) }} variants={naissance} initial="cache" animate="visible" exit="sortie">
                      {elements.map((element, i) => <ElementDeMenu key={i} element={element} />)}
                    </motion.div>
                  </div>
                </FloatingFocusManager>
              )}
            </AnimatePresence>
          </FloatingPortal>
        </FloatingList>
      </ContexteMenu.Provider>
    </FloatingNode>
  );
}

function ElementDeMenu({ element }: { element: ElementMenu }) {
  if (element.type === "separateur") return <div role="separator" className="menu-separateur" />;
  if (element.type === "titre") return <div role="presentation" className="menu-titre">{element.libelle}</div>;
  if (element.type === "sousMenu") return <SousMenu libelle={element.libelle} icone={element.icone} elements={element.elements} />;
  return <ActionMenu element={element} />;
}

function ActionMenu({ element }: { element: Extract<ElementMenu, { action: () => void }> }) {
  const liste = useListeOuverte();
  const item = useListItem({ label: element.desactive ? null : element.libelle });
  const arbre = useFloatingTree();
  const active = item.index === liste.active;
  const choisir = () => {
    element.action();
    arbre?.events.emit("menu-choix");
  };
  return (
    <button ref={item.ref} type="button" role={element.coche === undefined ? "menuitem" : "menuitemcheckbox"} aria-checked={element.coche} className={`menu-element${element.danger ? " danger" : ""}`} tabIndex={active ? 0 : -1} disabled={element.desactive} {...liste.getItemProps({ onClick: choisir })}>
      {active && <motion.span layoutId={liste.pastille} layoutDependency={element.libelle} className="menu-pastille" transition={transitionFerme} />}
      <span className="menu-icone">{element.coche ? <Icone nom="coche" taille={16} /> : element.icone && <Icone nom={element.icone} taille={16} />}</span>
      <span className="menu-libelle">{element.libelle}</span>
      {element.raccourci && <Touche raccourci={element.raccourci} discret />}
    </button>
  );
}

function SousMenu({ libelle, icone, elements }: { libelle: string; icone?: NomIcone; elements: ElementMenu[] }) {
  const parent = useListeOuverte();
  const item = useListItem({ label: libelle });
  const couche = useCoucheMenu("survol", "right-start");
  const ref = useMergeRefs([couche.refs.setReference, item.ref]);
  const active = item.index === parent.active;
  return (
    <>
      <button ref={ref} type="button" role="menuitem" className="menu-element" tabIndex={active ? 0 : -1} data-ouvert={couche.ouvert || undefined} {...couche.getReferenceProps(parent.getItemProps())}>
        {active && <motion.span layoutId={parent.pastille} layoutDependency={libelle} className="menu-pastille" transition={transitionFerme} />}
        <span className="menu-icone">{icone && <Icone nom={icone} taille={16} />}</span>
        <span className="menu-libelle">{libelle}</span>
        <Icone nom="chevronDroite" taille={14} />
      </button>
      <Panneau couche={couche} elements={elements} />
    </>
  );
}

/** Menu déroulant ouvert par son déclencheur (un Bouton ou un BoutonIcone). */
export function Menu({ elements, placement = "bottom-start", children }: { elements: ElementMenu[]; placement?: Placement; children: Ancre }) {
  const couche = useCoucheMenu("clic", placement);
  const ref = useMergeRefs([couche.refs.setReference, children.props.ref]);
  return (
    <>
      {cloneElement(children, couche.getReferenceProps({ ...children.props, ref }))}
      <Panneau couche={couche} elements={elements} />
    </>
  );
}

/** Menu du clic droit sur l'élément enfant ; au clavier : touche Menu ou Maj+F10. Les éléments se calculent à l'ouverture. */
export function MenuContextuel({ elements, children }: { elements: () => ElementMenu[]; children: Ancre }) {
  const couche = useCoucheMenu("point", "right-start");
  const [liste, setListe] = useState<ElementMenu[]>([]);
  const ouvrirA = (x: number, y: number) => {
    couche.refs.setPositionReference({ getBoundingClientRect: () => ({ x, y, top: y, left: x, right: x, bottom: y, width: 0, height: 0 }) });
    setListe(elements());
    couche.setOuvert(true);
  };
  const surClicDroit = (evenement: MouseEvent<Element>) => {
    children.props.onContextMenu?.(evenement);
    evenement.preventDefault();
    ouvrirA(evenement.clientX, evenement.clientY);
  };
  const surTouche = (evenement: KeyboardEvent<Element>) => {
    children.props.onKeyDown?.(evenement);
    if (evenement.key !== "ContextMenu" && !(evenement.shiftKey && evenement.key === "F10")) return;
    evenement.preventDefault();
    const cadre = evenement.currentTarget.getBoundingClientRect();
    ouvrirA(cadre.left + 12, cadre.bottom - 4);
  };
  return (
    <>
      {cloneElement(children, { onContextMenu: surClicDroit, onKeyDown: surTouche })}
      <Panneau couche={couche} elements={liste} />
    </>
  );
}

/** Menu ouvert à un point de la fenêtre (clic droit relayé par un composant, touche Menu) ; `point` null le ferme. `onFermer` : choix fait, Échap ou clic ailleurs. */
export function MenuPoint({ point, elements, onFermer }: { point: { x: number; y: number } | null; elements: ElementMenu[]; onFermer: () => void }) {
  const couche = useCoucheMenu("point", "right-start");
  const { setOuvert, refs } = couche;
  useEffect(() => {
    if (!point) return setOuvert(false);
    refs.setPositionReference({ getBoundingClientRect: () => ({ x: point.x, y: point.y, top: point.y, left: point.x, right: point.x, bottom: point.y, width: 0, height: 0 }) });
    setOuvert(true);
  }, [point]);
  // Fermé par la couche elle-même (choix, Échap, clic ailleurs) : l'appelant oublie le point.
  useEffect(() => {
    if (!couche.ouvert && point) onFermer();
  }, [couche.ouvert]);
  return <Panneau couche={couche} elements={elements} />;
}