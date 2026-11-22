// Visite guidée du premier affichage de l'écran de revue : cinq repères posés sur des éléments réels, halo qui glisse de l'un à l'autre ; jamais rejouée d'elle-même, jamais en mode épuré.
import { FloatingPortal } from "@floating-ui/react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useId, useRef, useState } from "react";
import { useActions, useComparaison, useParcours, useSession, type ComparaisonChargee } from "../etat";
import { apparition, Bouton, Touche, transitionSouple, usePreference, useRaccourci } from "../ui";
import { useEtatAide } from "./etat";
import { CLE_VISITE } from "./Preferences";
import type { Repos } from "./repos";

interface Rect { x: number; y: number; l: number; h: number }

/** Repères ; le premier vise la cellule en écart choisie par la visite (et la mini-carte compacte que Ctrl tenu sur elle ouvre). `touche` et `geste` : la touche dessinée et ce qu'elle fait. */
const REPERES: { titre: string; texte: string; touche?: string; geste?: string; cibles: (cellule: Element | null) => (Element | null)[] }[] = [
  { titre: "Les écarts sont en couleur", texte: "Chaque cellule qui a changé prend un fond\u00a0: vert favorable, rouge défavorable, ambre neutre. Maintenez Ctrl sur une cellule colorée\u00a0: la mini-carte donne la valeur comparée et l'écart\u00a0; un clic l'épingle pour justifier, accepter ou marquer à suivre.", touche: "Ctrl", geste: "maintenu sur une cellule colorée\u00a0: la mini-carte", cibles: (cellule) => [cellule, document.querySelector('[data-essai="mini-carte"]')] },
  { titre: "Filtres et couleurs", texte: "«\u00a0Affichage\u00a0» règle la vue lisible ou fidèle à Excel, les couleurs des écarts et leur légende, et garde les lignes modifiées, ajoutées ou supprimées. Un filtre posé paraît en pastille au-dessus du tableau.", touche: "Maj+M", geste: "lignes modifiées\u00a0; Maj+A, Maj+S, Maj+X pour les autres", cibles: () => [document.querySelector('[data-essai="outil-affichage"]')] },
  { titre: "Le volet des écarts", texte: "Replié en rail à gauche\u00a0: l'anneau et le nombre d'écarts à justifier. Un clic ou V l'ouvre par-dessus le tableau\u00a0; la punaise l'ancre à côté. J et K passent d'un écart à l'autre, A accepte, S marque à suivre.", cibles: () => [document.querySelector('[data-essai="volet"]')] },
  { titre: "Enregistrer et présenter", texte: "Enregistrer écrit la revue dans le classeur principal, onglets Revue et Revue_Param\u00a0; ce qui est saisi dans l'onglet Revue d'Excel revient par Actualiser. Présenter déroule les écarts un par un, en plein écran.", cibles: () => [document.querySelector('[data-essai="etat-enregistrement"]'), document.querySelector('[data-essai="presenter"]')] },
  { titre: "Tout le reste est ici", texte: "L'écran ne montre que les données. Filtres, couleurs, annotations, exports, versions, réglages d'une colonne, zoom, mode épuré\u00a0: la palette les cherche, et le menu «\u00a0⋯\u00a0» en garde l'essentiel.", touche: "Ctrl+K", geste: "ouvre la palette de commandes", cibles: () => [document.querySelector('[data-essai="menu-plus"]')] },
];

/** Première cellule en écart significatif rendue dans la zone visible du tableau. */
function celluleEnEcart(chargee: ComparaisonChargee | null, version: string | null): HTMLElement | null {
  const comparee = chargee?.versions.find((v) => v.ref.id === version) ?? chargee?.versions[0];
  const vue = document.querySelector(".rv-vue")?.getBoundingClientRect();
  if (!comparee || !vue) return null;
  for (const e of comparee.resultat.ecarts) {
    if (!e.significatif) continue;
    const cellule = document.querySelector<HTMLElement>(`.rv-vue [data-cle="${CSS.escape(e.cle)}"][data-colonne="${CSS.escape(e.colonne)}"]`);
    const r = cellule?.getBoundingClientRect();
    if (cellule && r && r.width > 0 && r.left >= vue.left && r.right <= vue.right && r.top >= vue.top && r.bottom <= vue.bottom) return cellule;
  }
  return null;
}
const MARGE = 6;
const ECART_CARTE = 14;
/** Délai laissé à l'écran de revue pour s'installer avant la visite. */
const ATTENTE = 900;

/** Rectangle qui englobe les cibles présentes, élargi de la marge du halo ; null si aucune n'est à l'écran. */
function englober(elements: (Element | null)[]): Rect | null {
  const rects = elements.flatMap((e) => (e ? [e.getBoundingClientRect()] : [])).filter((r) => r.width > 0 && r.height > 0);
  if (!rects.length) return null;
  const x = Math.min(...rects.map((r) => r.left)) - MARGE, y = Math.min(...rects.map((r) => r.top)) - MARGE;
  return { x, y, l: Math.max(...rects.map((r) => r.right)) + MARGE - x, h: Math.max(...rects.map((r) => r.bottom)) + MARGE - y };
}

/** Voile percé à la place du repère : polygone à deux contours, la règle pair-impair fait le trou. */
const trouDe = (r: Rect) => `polygon(evenodd, 0px 0px, ${innerWidth}px 0px, ${innerWidth}px ${innerHeight}px, 0px ${innerHeight}px, 0px 0px, ${r.x}px ${r.y}px, ${r.x + r.l}px ${r.y}px, ${r.x + r.l}px ${r.y + r.h}px, ${r.x}px ${r.y + r.h}px, ${r.x}px ${r.y}px)`;

/** Place de la carte : sous le repère, sinon dessus, sinon à droite, sinon à gauche ; toujours dans la fenêtre. */
function placer(r: Rect, l: number, h: number): { x: number; y: number } {
  const borne = (v: number, max: number) => Math.min(Math.max(16, v), max - 16);
  if (r.y + r.h + ECART_CARTE + h < innerHeight - 16) return { x: borne(r.x, innerWidth - l), y: r.y + r.h + ECART_CARTE };
  if (r.y - ECART_CARTE - h > 16) return { x: borne(r.x, innerWidth - l), y: r.y - ECART_CARTE - h };
  const y = borne(r.y + r.h / 2 - h / 2, innerHeight - h);
  if (r.x + r.l + ECART_CARTE + l < innerWidth - 16) return { x: r.x + r.l + ECART_CARTE, y };
  return { x: borne(r.x - ECART_CARTE - l, innerWidth - l), y };
}

/** Visite ; `surEnCours` dit quand elle commence et finit (les astuces attendent) ; elle ne part qu'à l'écran au repos et cède à une fenêtre modale. */
export function Visite({ surEnCours, repos }: { surEnCours: (enCours: boolean) => void; repos: Repos }) {
  const session = useSession();
  const actions = useActions();
  const chargee = useComparaison();
  const [epure] = usePreference("revue.epure", false);
  const cellule = useRef<HTMLElement | null>(null);
  const { chargement } = useParcours();
  const { visite: demandes } = useEtatAide();
  const [vue, setVue] = usePreference(CLE_VISITE, false);
  const [rang, setRang] = useState<number | null>(null);
  const [rect, setRect] = useState<Rect | null>(null);
  const carte = useRef<HTMLDivElement>(null);
  const suivant = useRef<HTMLButtonElement>(null);
  const titre = useId();
  const prete = session.ecran === "revue" && !!session.revue && !chargement && !session.presentation && !session.palette && !repos.modale && !epure;

  // Une demande (aide, palette, préférences) remet la visite à faire : elle part dès que l'écran de revue est prêt.
  useEffect(() => {
    if (demandes) setVue(false);
  }, [demandes]);

  useEffect(() => {
    if (vue || !prete || repos.appui || rang !== null) return;
    const minuterie = window.setTimeout(() => {
      setVue(true);
      setRang(0);
    }, ATTENTE);
    return () => window.clearTimeout(minuterie);
  }, [vue, prete, repos.appui, rang]);

  useEffect(() => {
    surEnCours(rang !== null);
  }, [rang !== null]);

  // Quitter l'écran de revue, présenter, ouvrir la palette, une fenêtre modale ou le mode épuré met fin à la visite.
  useEffect(() => {
    if (!prete) setRang(null);
  }, [prete]);

  // Premier repère : une cellule en écart reçoit un survol Ctrl tenu (pointeur posé sur elle) ; la grille ouvre sa mini-carte compacte, refermée au repère suivant comme au relâché de Ctrl.
  useEffect(() => {
    if (rang === null) return;
    if (rang === 0 && session.vue !== "tableau") actions.choisirVue("tableau");
    const survol = rang === 0 ? window.setTimeout(() => {
      cellule.current = celluleEnEcart(chargee, session.version);
      const r = cellule.current?.getBoundingClientRect();
      if (r) cellule.current?.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, ctrlKey: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }));
    }, 120) : 0;
    suivant.current?.focus();
    return () => {
      window.clearTimeout(survol);
      if (rang === 0) window.dispatchEvent(new KeyboardEvent("keyup", { key: "Control" }));
    };
  }, [rang]);

  // Le halo suit ses cibles image par image : défilement, carte qui se place, volet qui se replie.
  useEffect(() => {
    if (rang === null) return;
    let image = 0;
    const suivre = () => {
      const r = englober(REPERES[rang].cibles(cellule.current));
      setRect((avant) => (r && (!avant || Math.abs(avant.x - r.x) + Math.abs(avant.y - r.y) + Math.abs(avant.l - r.l) + Math.abs(avant.h - r.h) > 0.5) ? r : avant));
      image = requestAnimationFrame(suivre);
    };
    suivre();
    return () => cancelAnimationFrame(image);
  }, [rang]);

  const finir = () => {
    setRang(null);
    setRect(null);
  };
  useRaccourci("Échap", finir, { actif: rang !== null });

  const repere = rang === null ? null : REPERES[rang];
  const place = rect && carte.current ? placer(rect, carte.current.offsetWidth, carte.current.offsetHeight) : { x: innerWidth / 2 - 180, y: innerHeight / 3 };
  return (
    <FloatingPortal>
      <AnimatePresence>
        {repere && rang !== null && (
          <motion.div key="visite" className="ai-visite" data-essai="visite" data-rang={rang} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            {rect && (
              <>
                <motion.div className="ai-voile" initial={false} animate={{ clipPath: trouDe(rect) }} transition={transitionSouple} />
                <motion.div className="ai-halo" data-essai="halo-visite" initial={false} animate={{ x: rect.x, y: rect.y, width: rect.l, height: rect.h }} transition={transitionSouple} />
              </>
            )}
            <motion.div ref={carte} className="ai-visite-carte" role="dialog" aria-modal="false" aria-labelledby={titre} initial={false} animate={{ x: place.x, y: place.y }} transition={transitionSouple}>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.div key={rang} variants={apparition} initial="cache" animate="visible" exit="sortie">
                  <span className="ai-visite-rang">Repère {rang + 1} sur {REPERES.length}</span>
                  <h2 id={titre}>{repere.titre}</h2>
                  <p>{repere.texte}</p>
                  {repere.touche && <p className="ai-visite-touche"><Touche raccourci={repere.touche} /> {repere.geste}</p>}
                </motion.div>
              </AnimatePresence>
              <footer>
                <span className="ai-visite-points" aria-hidden="true">{REPERES.map((_, i) => <span key={i} className={i === rang ? "actif" : undefined}>{i === rang && <motion.span layoutId={`${titre}-point`} className="ai-visite-point" transition={transitionSouple} />}</span>)}</span>
                <Bouton variante="discret" taille="petit" onClick={finir} data-essai="visite-passer">Passer</Bouton>
                <Bouton ref={suivant} variante="principal" taille="petit" iconeFin={rang < REPERES.length - 1 ? "suivant" : "coche"} onClick={() => (rang < REPERES.length - 1 ? setRang(rang + 1) : finir())} data-essai="visite-suivant">{rang < REPERES.length - 1 ? "Suivant" : "Terminer"}</Bouton>
              </footer>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </FloatingPortal>
  );
}
