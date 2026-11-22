// Astuces discrètes à la première rencontre de trois gestes peu visibles (clic droit sur une cellule, versions de la mini-carte épinglée, glisser un widget) ; chacune ne paraît qu'une fois, quelques secondes, sans jamais prendre un clic.
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useLayoutEffect, useState } from "react";
import { useComparaison, useSession } from "../etat";
import { Icone, naissance, usePreference } from "../ui";
import { CLE_ASTUCES } from "./Preferences";

type IdAstuce = "clicDroit" | "versions" | "glisser";

const TEXTES: Record<IdAstuce, string> = {
  clicDroit: "Clic droit sur une cellule\u00a0: accepter, marquer à suivre, commenter la cellule ou la ligne, copier. Ctrl tenu au survol\u00a0: la carte de l'écart\u00a0; un clic l'épingle.",
  versions: "Carte épinglée\u00a0: ← et → passent d'une version comparée à l'autre\u00a0; «\u00a0Historique\u00a0» montre la valeur et l'écart de chaque mois.",
  glisser: "Glissez un widget de la palette sur la page\u00a0; un double-clic le pose au centre.",
};
/** Durée d'affichage d'une astuce, en millisecondes ; un clic ou une touche la ferme plus tôt. */
const DUREE = 5000;
const LARGEUR = 300;
const HAUTEUR = 120;
const ECART = 12;
/** Répit accordé à une ancre qui disparaît, en millisecondes, avant que l'astuce parte ; une astuce sans place libre attend qu'il y en ait une. */
const REPIT = 200;

/** Astuce montrée et son ancre, relue à chaque image : la mini-carte se remplace d'une cellule à l'autre. */
interface Montree { id: IdAstuce; ancre: () => Element | null }
interface Point { x: number; y: number }

const recouvre = (a: Point, r: DOMRect) => a.x < r.right && a.x + LARGEUR > r.left && a.y < r.bottom && a.y + HAUTEUR > r.top;
const dansLaFenetre = (p: Point) => p.x >= 16 && p.y >= 16 && p.x + LARGEUR <= innerWidth - 16 && p.y + HAUTEUR <= innerHeight - 16;

/** Point d'apparition à côté de l'élément rencontré : ni sur lui, ni sur une carte, une couche, un menu ou la barre des outils d'annotation ; premier emplacement libre parmi ceux de son geste, aucun si tout est couvert. */
function pres(id: IdAstuce, element: Element): Point | null {
  const r = element.getBoundingClientRect();
  const obstacles = [r, ...[...document.querySelectorAll('[data-essai="barre-annotations"], [data-essai="mini-carte"], .carte, .couche, [role="menu"], [role="dialog"]')].map((b) => b.getBoundingClientRect())];
  const dessous = { x: r.left, y: r.bottom + ECART }, dessus = { x: r.left, y: r.top - HAUTEUR - ECART }, droite = { x: r.right + ECART, y: r.top }, gauche = { x: r.left - LARGEUR - ECART, y: r.top };
  const candidats = id === "clicDroit" ? [dessous, dessus, gauche, droite] : [droite, gauche, dessous, dessus];
  return candidats.find((p) => dansLaFenetre(p) && !obstacles.some((b) => recouvre(p, b))) ?? null;
}

/** Astuces ; `actif` faux pendant la visite, une fenêtre, la palette, la présentation, le mode épuré, un clic ou un glisser : l'astuce montrée s'efface aussitôt. */
export function Astuces({ actif }: { actif: boolean }) {
  const { lectureSeule, vue, ecran, comparaison } = useSession();
  const chargee = useComparaison();
  const [vues, setVues] = usePreference(CLE_ASTUCES, "");
  const [montree, setMontree] = useState<Montree | null>(null);
  const [point, setPoint] = useState<Point | null>(null);
  const deja = vues.split(",").filter(Boolean);

  useEffect(() => {
    if (!actif) return setMontree(null);
    if (montree || deja.length === Object.keys(TEXTES).length) return;
    // L'astuce n'est retenue comme vue qu'une fois placée à l'écran.
    const montrer = (id: IdAstuce, ancre: () => Element | null) => setMontree({ id, ancre });
    const survol = (e: PointerEvent) => {
      const cellule = e.target instanceof Element ? e.target.closest(".rv-vue [data-cle][data-colonne]") : null;
      if (cellule && !lectureSeule && !deja.includes("clicDroit")) montrer("clicDroit", () => cellule);
    };
    let image = 0;
    const regarder = () => {
      cancelAnimationFrame(image);
      image = requestAnimationFrame(() => {
        const carte = document.querySelector('[data-essai="mini-carte"]');
        if (carte instanceof HTMLElement && carte.dataset.deployee && (chargee?.versions.length ?? 0) > 1 && !deja.includes("versions")) return montrer("versions", () => document.querySelector('[data-essai="mini-carte"]'));
        const palette = document.querySelector('[data-essai="carte-ajout"] [data-essai="palette"]');
        if (palette && !lectureSeule && !deja.includes("glisser")) montrer("glisser", () => document.querySelector('[data-essai="carte-ajout"]'));
      });
    };
    const observateur = new MutationObserver(regarder);
    observateur.observe(document.body, { childList: true, subtree: true });
    document.addEventListener("pointerover", survol);
    regarder();
    return () => {
      observateur.disconnect();
      document.removeEventListener("pointerover", survol);
      cancelAnimationFrame(image);
    };
  }, [actif, montree, vues, lectureSeule, chargee]);

  // Vue, écran ou tableau changé : l'astuce part avec ce qu'elle commente.
  useEffect(() => setMontree(null), [vue, ecran, comparaison]);

  // L'astuce suit son élément (la mini-carte glisse encore quand elle paraît), placée avant d'être peinte ; elle part avec lui (fermé, caché), quand une carte prend toute la place libre, à la première touche (même retenue par la carte) ou après le délai.
  useLayoutEffect(() => {
    if (!montree) return;
    let image = 0;
    const effacer = () => setMontree(null);
    // Ancre absente : quelques images de répit (la mini-carte se remplace en s'ouvrant en entier), puis l'astuce part, sans être retenue comme vue. Ancre à l'écran sans place libre : l'astuce attend, cachée, qu'une place se libère ; sa durée ne court qu'une fois placée.
    let absenteDepuis: number | null = null;
    let minuterie: number | undefined;
    const suivre = () => {
      const ancre = montree.ancre();
      const visible = !!ancre?.isConnected && ancre.getClientRects().length > 0;
      if (!visible) absenteDepuis ??= performance.now();
      else absenteDepuis = null;
      if (!visible && performance.now() - (absenteDepuis ?? 0) > REPIT) return effacer();
      const p = visible ? pres(montree.id, ancre) : null;
      setPoint((avant) => (p === null ? null : avant && avant.x === p.x && avant.y === p.y ? avant : p));
      if (p && minuterie === undefined) {
        minuterie = window.setTimeout(effacer, DUREE);
        setVues([...deja, montree.id].join(","));
      }
      image = requestAnimationFrame(suivre);
    };
    suivre();
    window.addEventListener("keydown", effacer, true);
    return () => {
      cancelAnimationFrame(image);
      window.clearTimeout(minuterie);
      window.removeEventListener("keydown", effacer, true);
    };
  }, [montree]);

  return (
    <AnimatePresence>
      {montree && point && (
        <motion.div key={montree.id} className="ai-astuce" role="status" data-essai="astuce" data-astuce={montree.id} style={{ x: point.x, y: point.y, transformOrigin: "0 0" }} variants={naissance} initial="cache" animate="visible" exit="sortie">
          <Icone nom="info" taille={16} />
          <p><b>Astuce</b>{TEXTES[montree.id]}</p>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
