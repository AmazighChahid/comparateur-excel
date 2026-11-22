// Éditeur de la synthèse : le canevas plein écran ; « Ajouter » et commandes de page dans la barre de la revue, pages et zoom dans le pied, réglages en carte flottante ; sélection, aperçus de saisie, raccourcis clavier.
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ToucheReact } from "react";
import { useComparaisons, useSession } from "../etat";
import type { Revue } from "../types";
import { apparition, correspond, usePreference, Vide } from "../ui";
import type { Guide, Rect } from "./aimantation";
import { Canevas, useTailleScene, zoomAjuste } from "./Canevas";
import { useCommandes } from "./commandes";
import { COMPOSITIONS } from "./creation";
import { CarteReglages } from "./CarteReglages";
import { OutilsSynthese, PiedSynthese } from "./Emplacements";
import { PAGE, type Plat } from "./modele";
import { inscrirePoseur } from "./pose";
import { usePageAffichee } from "./pageAffichee";
import { ALIGNEMENTS } from "./Outil";
import { Apercu } from "./Palette";
import type { Rappels } from "./widgets/Contenu";

const PAS_ZOOM = 1.2;
const borneZoom = (z: number) => Math.min(2, Math.max(0.2, z));
/** Copie d'un dictionnaire sans la clé `id`. */
const sans = <T,>(dico: Record<string, T>, id: string): Record<string, T> => Object.fromEntries(Object.entries(dico).filter(([cle]) => cle !== id));

/** Raccourcis du canevas : actifs quand le focus est sur la page, la barre d'outils ou nulle part. */
const RACCOURCIS_FLECHES: [string, number, number][] = [["←", -1, 0], ["→", 1, 0], ["↑", 0, -1], ["↓", 0, 1], ["Maj+←", -8, 0], ["Maj+→", 8, 0], ["Maj+↑", 0, -8], ["Maj+↓", 0, 8]];

export function Editeur({ revue }: { revue: Revue }) {
  const session = useSession();
  const comparaisons = useComparaisons();
  const ctx = useMemo(() => ({ revue, comparaisons }), [revue, comparaisons]);
  const [pageChoisie, setPageChoisie] = usePageAffichee();
  const page = revue.pages.find((p) => p.id === pageChoisie) ?? revue.pages[0];
  const [selectionBrute, setSelection] = useState<string[]>([]);
  const selection = selectionBrute.filter((id) => page.widgets.some((w) => w.id === id));
  const [apercus, setApercus] = useState<Record<string, Plat>>({});
  const [edition, setEdition] = useState<string | null>(null);
  const [naissances, setNaissances] = useState<Record<string, DOMRect>>({});
  const [depot, setDepot] = useState<{ rect: Rect; guides: Guide[] } | null>(null);
  // Carte de réglages ouverte pour le widget sélectionné seul.
  const [reglage, setReglage] = useState(false);
  const pageRef = useRef<HTMLDivElement>(null), sceneRef = useRef<HTMLDivElement>(null), centre = useRef<HTMLDivElement>(null);
  const taille = useTailleScene(sceneRef);
  const [ajuste, setAjuste] = usePreference("synthese.ajuste", true);
  const [zoomLibre, setZoomLibre] = usePreference("synthese.zoom", 1);
  const zoom = ajuste ? zoomAjuste(taille.largeur, taille.hauteur) : zoomLibre;
  const widgets = page.widgets.map((w) => (apercus[w.id] ? { ...w, reglages: { ...w.reglages, ...apercus[w.id] } } : w));

  const ancre = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const zoomer = (suivant: number, point?: { x: number; y: number }) => {
    const cadre = pageRef.current?.getBoundingClientRect(), scene = sceneRef.current?.getBoundingClientRect();
    const p = point ?? (scene ? { x: scene.left + scene.width / 2, y: scene.top + scene.height / 2 } : { x: 0, y: 0 });
    if (cadre) ancre.current = { x: p.x, y: p.y, px: (p.x - cadre.left) / zoom, py: (p.y - cadre.top) / zoom };
    setAjuste(false);
    setZoomLibre(borneZoom(suivant));
  };
  // Après un zoom, le point visé reste sous le pointeur (ou au centre de la scène).
  useEffect(() => {
    const a = ancre.current, scene = sceneRef.current, cadre = pageRef.current?.getBoundingClientRect();
    ancre.current = null;
    if (!a || !scene || !cadre) return;
    scene.scrollLeft += cadre.left + a.px * zoom - a.x;
    scene.scrollTop += cadre.top + a.py * zoom - a.y;
  }, [zoom]);
  const zoomMolette = useCallback((facteur: number, point: { x: number; y: number }) => zoomer(zoom * facteur, point), [zoom]);
  const ajuster = () => setAjuste(true);
  const reel = () => zoomer(1);

  const reconfigurer = (id: string) => {
    setSelection([id]);
    setReglage(true);
    // La carte naît à l'image suivante : son premier champ est cherché image après image, une demi-seconde au plus.
    const viser = (reste: number) => {
      const champ = document.querySelector<HTMLElement>(`.sy-reglages-widget[data-widget="${id}"] button, .sy-reglages-widget[data-widget="${id}"] input`);
      if (champ) champ.focus();
      else if (reste > 0) requestAnimationFrame(() => viser(reste - 1));
    };
    requestAnimationFrame(() => viser(30));
  };
  // Le widget posé naît à l'image suivante : sa carte est cherchée image après image, une demi-seconde au plus.
  const focaliser = (id: string) => {
    const viser = (reste: number) => {
      const carte = document.querySelector<HTMLElement>(`.sy-cadre[data-widget="${id}"] .sy-carte`);
      if (carte) carte.focus({ preventScroll: true });
      else if (reste > 0) requestAnimationFrame(() => viser(reste - 1));
    };
    requestAnimationFrame(() => viser(30));
  };
  const editerTexte = (id: string) => {
    setSelection([id]);
    setEdition(id);
  };
  const centreVisible = () => {
    const cadre = pageRef.current?.getBoundingClientRect(), scene = sceneRef.current?.getBoundingClientRect();
    if (!cadre || !scene) return { x: PAGE.largeur / 2, y: PAGE.hauteur / 2 };
    const gauche = Math.max(cadre.left, scene.left), droite = Math.min(cadre.right, scene.right), haut = Math.max(cadre.top, scene.top), bas = Math.min(cadre.bottom, scene.bottom);
    return { x: ((gauche + droite) / 2 - cadre.left) / zoom, y: ((haut + bas) / 2 - cadre.top) / zoom };
  };
  const cmd = useCommandes({
    revue, page, ctx, zoom, selection, setSelection, centreVisible, onEditerTexte: editerTexte, onReconfigurer: reconfigurer, onFocaliser: focaliser, onFocaliserPage: () => sceneRef.current?.focus({ preventScroll: true }),
    depart: { comparaison: session.comparaison, version: session.version },
    setPage: (id) => { setPageChoisie(id); setSelection([]); },
    naitre: (n) => setNaissances((avant) => ({ ...avant, ...n })),
  });

  // La palette de commandes pose un widget par `ajouterWidget` : l'éditeur affiché s'inscrit, comme le double-clic dans la carte « Ajouter ».
  const poseur = useRef(cmd.ajouterAuCentre);
  poseur.current = cmd.ajouterAuCentre;
  useEffect(() => inscrirePoseur((sorte) => poseur.current(sorte, null)), []);

  const rappels = useRef<Rappels>({ regler: () => {}, apercu: () => {}, reconfigurer: () => {}, finirTexte: () => {} });
  // Objet stable (les widgets sont mémoïsés) dont les fonctions suivent le dernier rendu.
  Object.assign(rappels.current, {
    regler: (id: string, plat: Plat) => {
      setApercus((avant) => sans(avant, id));
      cmd.modifier({ [id]: { reglages: plat } });
    },
    apercu: (id: string, plat: Plat | null) => setApercus((avant) => (plat ? { ...avant, [id]: { ...avant[id], ...plat } } : sans(avant, id))),
    reconfigurer,
    finirTexte: (id: string, texte: string | null) => {
      setEdition(null);
      setApercus((avant) => sans(avant, id));
      const avant = page.widgets.find((w) => w.id === id)?.reglages.texte;
      if (texte !== null && texte !== avant) cmd.modifier({ [id]: { reglages: { texte } } });
    },
  });

  const toucheWidget = (id: string, e: ToucheReact<HTMLDivElement>) => {
    if (e.key !== "Enter" || e.target !== e.currentTarget) return;
    e.preventDefault();
    if (page.widgets.find((w) => w.id === id)?.sorte === "texte") editerTexte(id);
    else reconfigurer(id);
  };

  // Clavier du canevas : seulement quand le focus n'est ni dans un champ, ni dans un panneau qui a ses propres flèches.
  const clavier = useRef<(e: KeyboardEvent) => void>(() => {});
  clavier.current = (e) => {
    const actif = document.activeElement;
    const libre = !actif || actif === document.body || (centre.current?.contains(actif) ?? false);
    if (e.defaultPrevented || !libre || session.presentation || edition || (actif instanceof HTMLElement && (actif.isContentEditable || actif.matches("input, textarea, select")))) return;
    const agir = (action: () => void) => {
      e.preventDefault();
      action();
    };
    const avecSelection = selection.length > 0;
    for (const [touche, dx, dy] of RACCOURCIS_FLECHES) if (avecSelection && correspond(e, touche)) return agir(() => cmd.deplacer(dx, dy));
    for (const a of ALIGNEMENTS) if (avecSelection && correspond(e, a.raccourci)) return agir(() => cmd.aligner(a.bord));
    const table: [string, boolean, () => void][] = [
      ["Suppr", avecSelection, () => cmd.supprimer()], ["Retour", avecSelection, () => cmd.supprimer()],
      ["Ctrl+D", avecSelection, cmd.dupliquer], ["Ctrl+C", avecSelection, cmd.copier], ["Ctrl+V", cmd.aDesCopies(), cmd.coller],
      ["Ctrl+A", page.widgets.length > 0, () => setSelection(page.widgets.map((w) => w.id))], ["Échap", avecSelection, () => (reglage ? fermerReglages() : setSelection([]))],
      ["Ctrl+Maj+↑", avecSelection, () => cmd.ordonner("devant")], ["Ctrl+Maj+↓", avecSelection, () => cmd.ordonner("derriere")], ["Ctrl+↑", avecSelection, () => cmd.ordonner("avancer")], ["Ctrl+↓", avecSelection, () => cmd.ordonner("reculer")],
      ["Alt+Maj+H", selection.length > 2, () => cmd.repartir("x")], ["Alt+Maj+V", selection.length > 2, () => cmd.repartir("y")],
      ["F", true, ajuster], ["0", true, reel],
      ["Entrée", selection.length === 1, () => toucheEntree(selection[0])],
    ];
    for (const [touche, permis, action] of table) if (permis && correspond(e, touche)) return agir(action);
    // « + » et « − » ne s'écrivent pas comme raccourcis (le « + » les sépare) : lus sur la touche.
    if (!e.ctrlKey && !e.altKey && (e.key === "+" || e.key === "-")) agir(() => zoomer(e.key === "+" ? zoom * PAS_ZOOM : zoom / PAS_ZOOM));
  };
  const toucheEntree = (id: string) => (page.widgets.find((w) => w.id === id)?.sorte === "texte" ? editerTexte(id) : reconfigurer(id));
  useEffect(() => {
    const ecouter = (e: KeyboardEvent) => clavier.current(e);
    // Image collée depuis le presse-papiers du système : elle devient un widget au centre de la vue.
    const coller = (e: ClipboardEvent) => {
      const actif = document.activeElement;
      if (actif instanceof HTMLElement && (actif.isContentEditable || actif.matches("input, textarea"))) return;
      const image = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith("image/"));
      if (!image) return;
      e.preventDefault();
      void cmd.poserImage(image, null);
    };
    window.addEventListener("keydown", ecouter);
    window.addEventListener("paste", coller);
    return () => {
      window.removeEventListener("keydown", ecouter);
      window.removeEventListener("paste", coller);
    };
  }, []);

  const choisis = selection.length;
  const regle = reglage && choisis === 1 ? widgets.find((w) => w.id === selection[0]) ?? null : null;
  // La carte se referme quand la sélection n'est plus un widget seul (clic sur le canevas, Échap, autre sélection).
  useEffect(() => { if (choisis !== 1) setReglage(false); }, [choisis]);
  const fermerReglages = () => {
    setReglage(false);
    if (selection[0]) document.querySelector<HTMLElement>(`.sy-cadre[data-widget="${selection[0]}"] .sy-carte`)?.focus();
  };
  const vide = page.widgets.length === 0 && !depot && (
    <motion.div className="sy-vide" variants={apparition} initial="cache" animate="visible" data-essai="page-vide">
      <Vide compact illustration="widgets" titre="Page vide" texte="Glissez un widget depuis «&nbsp;Ajouter&nbsp;», en haut, ou partez d'une composition prête." />
      <div className="sy-compositions">
        {COMPOSITIONS.map((c) => (
          <button key={c.id} type="button" className="sy-composition" data-composition={c.id} onClick={() => cmd.composer(c.id)}>
            <span className="sy-composition-apercu">{c.id === "ecarts" ? <><Apercu sorte="indicateur" /><Apercu sorte="pont" /></> : c.id === "tendance" ? <><Apercu sorte="tendance" /><Apercu sorte="barres" /></> : <><Apercu sorte="principaux" /><Apercu sorte="tableau" /></>}</span>
            <strong>{c.titre}</strong>
            <small>{c.detail}</small>
          </button>
        ))}
      </div>
    </motion.div>
  );

  return (
    <div ref={centre} className="sy" data-essai="synthese">
      <OutilsSynthese
        pageRef={pageRef} zoom={zoom} ajuste={ajuste} choisis={choisis} onGlisse={(sorte, coin) => setDepot(coin ? cmd.emplacement(sorte, coin) : null)} onPoser={cmd.poserA} onAjouter={cmd.ajouterAuCentre}
        onComposer={cmd.composer} onAjuster={ajuster} onAligner={cmd.aligner} onRepartir={cmd.repartir}
      />
      <Canevas
        pageId={page.id} widgets={widgets} zoom={zoom} pageRef={pageRef} sceneRef={sceneRef} selection={selection} setSelection={setSelection} edition={edition} depot={depot}
        naissances={naissances} onNe={(id) => setNaissances((avant) => sans(avant, id))} rappels={rappels.current}
        menuWidget={cmd.menuWidget} menuPage={() => cmd.menuPage({ ajuster, reel })} onModifier={cmd.modifier} onEditer={(id) => toucheEntree(id)} onTouche={toucheWidget}
        onZoomMolette={zoomMolette} onFichiers={(fichiers, x, y) => { for (const f of fichiers) void cmd.poserImage(f, { x, y }); }} vide={vide}
      />
      <AnimatePresence>
        {regle && <CarteReglages key={regle.id} widget={regle} ctx={ctx} rappels={rappels.current} onPosition={(c) => cmd.modifier({ [regle.id]: c })} onDupliquer={cmd.dupliquer} onSupprimer={() => cmd.supprimer()} onFermer={fermerReglages} />}
      </AnimatePresence>
      <PiedSynthese
        pages={revue.pages} courante={page.id} onChoisir={(id) => { setPageChoisie(id); setSelection([]); }}
        modifications={{ onAjouter: cmd.pages.ajouter, onRenommer: cmd.pages.renommer, onDupliquer: cmd.pages.dupliquer, onSupprimer: cmd.pages.supprimer, onOrdonner: cmd.pages.ordonner }}
        zoom={{ valeur: zoom, plus: () => zoomer(zoom * PAS_ZOOM), moins: () => zoomer(zoom / PAS_ZOOM), reel }}
      />
    </div>
  );
}
