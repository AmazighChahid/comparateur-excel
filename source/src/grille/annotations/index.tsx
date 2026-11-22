// Annotations du tableau : carte « Annoter » de la grille, calque ancré aux cellules, barre flottante et menu de l'annotation choisie ; tout passe par modifierComparaison.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { nouvelId, useActions } from "../../etat";
import type { Annotation, Comparaison } from "../../types";
import { duree, MenuPoint, useDire, usePreference, useRaccourci, type ElementMenu } from "../../ui";
import { useOutilDemande } from "../demandes";
import type { Position, Rectangle } from "../tableau";
import { OutilsAnnoter } from "./Barre";
import { Calque, celluleSous, type RappelsCalque } from "./Calque";
import "./annotations.css";
import { aLArrierePlan, aLEndroit, auPremierPlan, COULEURS, dupliquer, LIBELLES, modifier, remettre, retirer, sansAncre, type Boite, type Sorte } from "./modele";
import { Outils, type ActionsAnnotation } from "./Outils";

export interface ContexteAnnotations {
  comparaison: Comparaison;
  zoom: number;
  /** Vrai si la cellule existe dans la comparaison affichée, même filtrée ou repliée. */
  existe(cle: string, colonne: string): boolean;
  /** Page figée, présentation : annotations affichées, sans édition. */
  lectureSeule: boolean;
  /** Raccourcis T, R, E, F actifs : vue Tableau de l'écran de revue, hors présentation. */
  actif: boolean;
}

/** Ce que la grille monte : contenu de la carte « Annoter » (`fermer` : l'outil choisi ferme la carte), bascule d'affichage, barre et menu flottants, calque passé au tableau. */
export interface Annotations {
  annoter(fermer: () => void): ReactNode;
  visibles: boolean;
  afficher(visibles: boolean): void;
  nombre: number;
  flottants: ReactNode;
  calque(rectangleDe: (p: Position) => Rectangle | null): ReactNode;
}

/** Annotations de la comparaison affichée. */
export function useAnnotations({ comparaison, zoom, existe, lectureSeule, actif }: ContexteAnnotations): Annotations {
  const actions = useActions();
  const dire = useDire();
  const [visibles, setVisibles] = usePreference("grille.annotations", true);
  const [couleur, setCouleur] = usePreference("grille.annotations.couleur", "marque");
  const [outil, setOutil] = useState<Sorte | null>(null);
  const [choisie, setChoisie] = useState<string | null>(null);
  const [edition, setEdition] = useState<string | null>(null);
  const [nee, setNee] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ point: { x: number; y: number }; elements: ElementMenu[] } | null>(null);
  const [element, setElement] = useState<HTMLElement | null>(null);
  const liste = comparaison.annotations;
  const editable = !lectureSeule && visibles;
  // Une annotation retirée (Ctrl+Z, suppression) n'est plus choisie.
  const choix = editable ? liste.find((a) => a.id === choisie) ?? null : null;
  const orphelines = useMemo(() => sansAncre(liste, existe), [liste, existe]);
  const affichees = useMemo(() => (visibles ? liste.filter((a) => !orphelines.includes(a)) : []), [visibles, liste, orphelines]);

  const changer = useCallback((maj: (l: Annotation[]) => Annotation[]) => actions.modifierComparaison(comparaison.id, (c) => ({ ...c, annotations: maj(c.annotations) })), [actions, comparaison.id]);
  const retour = () => document.querySelector<HTMLElement>(".gr .te-defilement")?.focus({ preventScroll: true });

  // Gestes relus par des fonctions stables : le calque, mémorisé, ne se redessine pas au défilement de la grille.
  const courant = useRef({ liste, zoom, couleur });
  courant.current = { liste, zoom, couleur };
  const calqueRef = useRef<{ rectangleDe: (p: Position) => Rectangle | null } | null>(null);
  const actionsAnnotation = useMemo<ActionsAnnotation>(() => ({
    colorer: (id, c) => { setCouleur(c); changer((l) => modifier(l, id, { couleur: c })); },
    editer: (id) => setEdition(id),
    dupliquer: (id) => {
      const copie = nouvelId("a");
      changer((l) => dupliquer(l, id, copie));
      setChoisie(copie);
    },
    premierPlan: (id) => changer((l) => auPremierPlan(l, id)),
    arrierePlan: (id) => changer((l) => aLArrierePlan(l, id)),
    supprimer: (id) => {
      const { rang, annotation } = retirer(courant.current.liste, id);
      changer((l) => retirer(l, id).liste);
      setChoisie(null);
      retour();
      dire("Annotation supprimée.", { action: { libelle: "Annuler", executer: () => changer((l) => remettre(l, annotation, rang)) } });
    },
  }), [changer, dire, setCouleur]);

  const rappels = useMemo<RappelsCalque>(() => {
    // Cellule sous le coin haut gauche ; décalage et taille gardés à 100 % : l'annotation suit le zoom.
    const ancrage = (boite: Boite, ancre: Position) => {
      const r = calqueRef.current?.rectangleDe(ancre);
      if (!r) throw new Error(`Cellule d'ancrage sans rectangle : ${ancre.cle} · ${ancre.colonne}`);
      const z = courant.current.zoom;
      return { cle: ancre.cle, colonne: ancre.colonne, dx: (boite.x - r.x) / z, dy: (boite.y - r.y) / z };
    };
    // Menu de l'annotation : clic droit, Maj+F10, touche Menu.
    const ouvrirMenu = (id: string, x: number, y: number) => {
      const a = courant.current.liste.find((v) => v.id === id);
      if (!a) return;
      setChoisie(id);
      // Le menu rend le focus en se fermant : la saisie s'ouvre juste après.
      const texte: ElementMenu[] = a.sorte === "fleche" ? [] : [{ libelle: "Modifier le texte", icone: "modifier", raccourci: "Entrée", action: () => window.setTimeout(() => setEdition(id), duree.rapide * 1000) }];
      setMenu({ point: { x, y }, elements: [
        { type: "titre", libelle: LIBELLES[a.sorte] },
        ...texte,
        { type: "sousMenu", libelle: "Couleur", elements: COULEURS.map((c) => ({ libelle: c.libelle, coche: a.couleur === c.jeton, action: () => actionsAnnotation.colorer(id, c.jeton) })) },
        { libelle: "Premier plan", raccourci: "Ctrl+Maj+↑", action: () => actionsAnnotation.premierPlan(id) },
        { libelle: "Arrière-plan", raccourci: "Ctrl+Maj+↓", action: () => actionsAnnotation.arrierePlan(id) },
        { libelle: "Dupliquer", icone: "copier", raccourci: "Ctrl+D", action: () => actionsAnnotation.dupliquer(id) },
        { type: "separateur" },
        { libelle: "Supprimer", icone: "supprimer", raccourci: "Suppr", danger: true, action: () => actionsAnnotation.supprimer(id) },
      ] });
    };
    return {
      creer: (sorte, boite, ancre) => {
        setOutil(null);
        if (!ancre) return void dire("Tracez l'annotation sur les cellules du tableau.", { ton: "avertissement" });
        const z = courant.current.zoom;
        const a: Annotation = { id: nouvelId("a"), sorte, ...ancrage(aLEndroit(boite), ancre), largeur: boite.largeur / z, hauteur: boite.hauteur / z, texte: "", couleur: courant.current.couleur };
        changer((l) => [...l, a]);
        setNee(a.id);
        setChoisie(a.id);
        if (sorte === "texte") setEdition(a.id);
      },
      choisir: (id) => setChoisie(id),
      editer: (id) => {
        setEdition(id);
        if (id === null) retour();
      },
      poser: (id, boite) => {
        const a = courant.current.liste.find((x) => x.id === id);
        const calque = document.querySelector<HTMLElement>(".an-calque");
        if (!a || !calque || !calqueRef.current) throw new Error(`Annotation introuvable pour la poser : ${id}`);
        const ancre = celluleSous(calque, boite, calqueRef.current.rectangleDe) ?? { cle: a.cle, colonne: a.colonne };
        const z = courant.current.zoom;
        changer((l) => modifier(l, id, { ...ancrage(boite, ancre), largeur: (a.largeur < 0 ? -boite.largeur : boite.largeur) / z, hauteur: (a.hauteur < 0 ? -boite.hauteur : boite.hauteur) / z }));
      },
      ecrire: (id, texte) => changer((l) => modifier(l, id, { texte })),
      toucher: (id, e: KeyboardEvent<HTMLDivElement>) => {
        const a = courant.current.liste.find((x) => x.id === id);
        if (!a) return;
        const pas = e.shiftKey ? 8 : 1, deplacements: Record<string, [number, number]> = { ArrowLeft: [-pas, 0], ArrowRight: [pas, 0], ArrowUp: [0, -pas], ArrowDown: [0, pas] };
        const faire = (action: () => void) => { e.preventDefault(); e.stopPropagation(); action(); };
        if (e.key === "Delete" || e.key === "Backspace") faire(() => actionsAnnotation.supprimer(id));
        else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === "ArrowUp") faire(() => actionsAnnotation.premierPlan(id));
        else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === "ArrowDown") faire(() => actionsAnnotation.arrierePlan(id));
        else if ((e.ctrlKey || e.metaKey) && (e.key === "d" || e.key === "D")) faire(() => actionsAnnotation.dupliquer(id));
        else if (deplacements[e.key] && !e.ctrlKey && !e.altKey) faire(() => changer((l) => modifier(l, id, { dx: a.dx + deplacements[e.key][0], dy: a.dy + deplacements[e.key][1] })));
        else if ((e.key === "Enter" || e.key === "F2") && a.sorte !== "fleche") faire(() => setEdition(id));
        else if (e.key === "Escape") faire(() => { setChoisie(null); retour(); });
        else if (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) {
          const r = e.currentTarget.getBoundingClientRect();
          faire(() => ouvrirMenu(id, r.left + r.width / 2, r.top + r.height / 2));
        }
      },
      menu: (id, x, y) => ouvrirMenu(id, x, y),
    };
  }, [changer, dire, actionsAnnotation]);

  const basculer = (s: Sorte) => { setChoisie(null); setOutil((o) => (o === s ? null : s)); };
  const raccourcis = actif && editable;
  useRaccourci("T", () => basculer("texte"), { actif: raccourcis });
  useRaccourci("R", () => basculer("rectangle"), { actif: raccourcis });
  useRaccourci("E", () => basculer("ellipse"), { actif: raccourcis });
  useRaccourci("F", () => basculer("fleche"), { actif: raccourcis });
  // Échap relâche l'outil, écouté en capture : une infobulle ouverte (qui se ferme sur la même touche) ne le retient pas.
  useEffect(() => {
    if (outil === null) return;
    const relacher = (e: globalThis.KeyboardEvent) => { if (e.key === "Escape" && !(e.target instanceof HTMLElement && (e.target.isContentEditable || e.target.matches("input, textarea")))) setOutil(null); };
    window.addEventListener("keydown", relacher, true);
    return () => window.removeEventListener("keydown", relacher, true);
  }, [outil]);
  useEffect(() => { if (!actif || !editable) setOutil(null); }, [actif, editable]);
  // Outil demandé par la palette : choisi dès que la vue Tableau est là.
  const [demande, retirerDemande] = useOutilDemande();
  useEffect(() => {
    if (!demande || !actif) return;
    retirerDemande();
    if (!editable) return void dire("Annotations en lecture seule, ou masquées dans « Affichage ».", { ton: "info" });
    setChoisie(null);
    setOutil(demande);
  }, [demande, actif, editable]);
  // Un appui hors de l'annotation choisie, de sa barre et de son menu la libère.
  useEffect(() => {
    if (!choix) return;
    const liberer = (e: PointerEvent) => { if (e.target instanceof Element && !e.target.closest(`[data-cadre="${choix.id}"], .an-outils-couche, .couche`)) setChoisie(null); };
    document.addEventListener("pointerdown", liberer, true);
    return () => document.removeEventListener("pointerdown", liberer, true);
  }, [choix?.id]);
  // La barre flottante s'ancre à l'élément de l'annotation choisie, une fois rendu.
  useLayoutEffect(() => { setElement(choix ? document.querySelector<HTMLElement>(`[data-annotation="${CSS.escape(choix.id)}"]`) : null); });
  useEffect(() => {
    if (!nee) return;
    const minuterie = window.setTimeout(() => setNee(null), 1000);
    return () => window.clearTimeout(minuterie);
  }, [nee]);

  const calque = useCallback((rectangleDe: (p: Position) => Rectangle | null) => {
    calqueRef.current = { rectangleDe };
    return <Calque annotations={affichees} rectangleDe={rectangleDe} zoom={zoom} outil={outil} choisie={choix?.id ?? null} edition={edition} nee={nee} editable={editable} couleur={couleur} rappels={rappels} />;
  }, [affichees, zoom, outil, choix?.id, edition, nee, editable, couleur, rappels]);

  const annoter = (fermer: () => void) => <OutilsAnnoter outil={outil} editable={editable} orphelines={orphelines} surOutil={(s) => { basculer(s); fermer(); }} surSupprimer={actionsAnnotation.supprimer} />;
  const flottants = (
    <>
      <Outils element={edition ? null : element} annotation={edition ? null : choix} actions={actionsAnnotation} />
      <MenuPoint point={menu?.point ?? null} elements={menu?.elements ?? []} onFermer={() => setMenu(null)} />
    </>
  );
  return { annoter, visibles, afficher: setVisibles, nombre: liste.length, flottants, calque };
}
