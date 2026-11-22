// Jetons de mouvement, variantes Motion prêtes, transitions de vue et bascule d'habillage : aucune durée ni aucun ressort ne se pose ailleurs.
import { useAnimate, useReducedMotionConfig, type Transition, type Variants } from "motion/react";
import { useSyncExternalStore } from "react";
import { flushSync } from "react-dom";

/** Durées en secondes (Motion) ; theme.css porte les mêmes en millisecondes (--duree-*). `defilement` : un nombre qui court vers sa valeur. */
export const duree = { instant: 0.09, rapide: 0.16, standard: 0.24, ample: 0.38, fondu: 0.12, defilement: 0.7 } as const;
/** Délais d'ouverture et de fermeture des couches au survol, en millisecondes. */
export const delai = { infobulle: 350, infobulleFermeture: 60, groupeInfobulles: 500, bulle: 220, bulleFermeture: 140 } as const;
export const courbeEntree = [0.2, 0.8, 0.2, 1] as const;
export const courbeSortie = [0.4, 0, 1, 1] as const;
export const ressortFerme = { type: "spring", stiffness: 520, damping: 38 } as const;
export const ressortSouple = { type: "spring", stiffness: 320, damping: 30 } as const;
export const ressortRebond = { type: "spring", stiffness: 420, damping: 22 } as const;
/** Échelle à l'appui d'un bouton ; échelle d'un objet soulevé par un glisser-déposer. */
export const echelleAppui = 0.97;
export const echelleSouleve = 1.03;
/** Soulèvement au survol, en px. */
export const soulevementSurvol = -1;
/** Écart entre deux éléments d'une liste en cascade ; au-delà de 12 éléments, tous partent avec le 12e. */
export const cascadeEcart = 0.018;
export const cascadeMaximum = 12;

/** Fondu court : l'opacité suit toujours ce fondu, seul mouvement gardé quand le mouvement est réduit (Motion saute alors transformations et tailles). */
export const fondu: Transition = { duration: duree.fondu, ease: courbeEntree };
export const transitionFerme: Transition = { ...ressortFerme, opacity: fondu };
export const transitionSouple: Transition = { ...ressortSouple, opacity: fondu };
export const transitionRebond: Transition = { ...ressortRebond, opacity: fondu };
export const transitionSortie: Transition = { duration: duree.instant, ease: courbeSortie };
/** Tracé d'un dessin au trait (coche de réussite, illustration d'un état vide) ; `traceEcart` décale les traits d'un même dessin. */
export const transitionTrace: Transition = { duration: duree.ample, ease: courbeEntree };
export const traceEcart = 0.06;
/** Sans animation : l'élément suit directement un geste (glissement d'une poignée). */
export const transitionImmediate: Transition = { duration: 0 };

/** Bloc qui apparaît en montant de 6 px. */
export const apparition: Variants = {
  cache: { opacity: 0, y: 6 },
  visible: { opacity: 1, y: 0, transition: transitionSouple },
  sortie: { opacity: 0, y: -4, transition: transitionSortie },
};

/** Élément de liste en cascade : passer son rang en `custom`. */
export const cascade: Variants = {
  cache: { opacity: 0, y: 8 },
  visible: (rang: number) => ({ opacity: 1, y: 0, transition: { ...ressortSouple, delay: Math.min(rang, cascadeMaximum - 1) * cascadeEcart, opacity: { ...fondu, delay: Math.min(rang, cascadeMaximum - 1) * cascadeEcart } } }),
  sortie: { opacity: 0, transition: transitionSortie },
};

/** Couche qui naît de son ancre : le composant pose `transformOrigin` sur le côté de l'ancre. */
export const naissance: Variants = {
  cache: { opacity: 0, scale: 0.95 },
  visible: { opacity: 1, scale: 1, transition: transitionFerme },
  sortie: { opacity: 0, scale: 0.97, transition: transitionSortie },
};

/** Remplacement sur place (icône d'un bouton, chiffre, libellé d'étape) : l'ancien rétrécit, le nouveau rebondit. */
export const echange: Variants = {
  cache: { opacity: 0, scale: 0.5 },
  visible: { opacity: 1, scale: 1, transition: transitionRebond },
  sortie: { opacity: 0, scale: 0.5, transition: transitionSortie },
};

/** Choix de mouvement des préférences : « systeme » suit le réglage de Windows, « reduit » et « complet » le remplacent partout (Motion, règles CSS, transitions de vue). */
export type ChoixMouvement = "systeme" | "reduit" | "complet";
/** Préférence du choix de mouvement (`usePreference`), posée en `data-mouvement` sur la racine par index.html avant le premier affichage, puis tenue à jour par `FournisseurInterface`. */
export const cleMouvement = "mouvement";
export const choixMouvement = (lu: string): ChoixMouvement => (lu === "reduit" || lu === "complet" ? lu : "systeme");

/** Mouvement réduit en ce moment : choix des préférences s'il y en a un, sinon réglage du système. */
export function mouvementReduitCourant(): boolean {
  const choix = document.documentElement.dataset.mouvement;
  return choix === "reduit" || (choix !== "complet" && matchMedia("(prefers-reduced-motion: reduce)").matches);
}

/** Vrai si le mouvement est réduit (préférence ou réglage du système, suivi par MotionConfig). */
export const useMouvementReduit = (): boolean => useReducedMotionConfig() === true;

/** Brève secousse d'un refus : rend la référence à poser sur l'élément et la fonction qui le secoue. */
export function useSecousse<T extends HTMLElement>() {
  const [portee, animer] = useAnimate<T>();
  const reduit = useMouvementReduit();
  const secouer = () => {
    if (reduit || !portee.current) return;
    animer(portee.current, { x: [0, -7, 6, -4, 3, 0] }, { duration: duree.ample, ease: courbeEntree });
  };
  return [portee, secouer] as const;
}

/** Appui retenu : point du geste et, si la page en portait une à cet endroit, la cellule visée (`data-cle` et `data-colonne`, et sa première classe pour ne pas la confondre avec un élément du volet de même ancre). */
interface Appui { x: number; y: number; ancre: { cle: string; colonne: string; sorte: string } | null }

/** Cellule sous le point, lue sur la mise en page (pendant une transition, la page ne répond pas au pointeur) ; une cellule figée passe devant celle qui défile dessous. */
function celluleSous(x: number, y: number): Appui["ancre"] {
  const sous = [...document.querySelectorAll<HTMLElement>("[data-cle][data-colonne]")].filter((c) => {
    const r = c.getBoundingClientRect();
    return r.width > 0 && x >= r.left && x < r.right && y >= r.top && y < r.bottom;
  });
  const c = sous.find((s) => getComputedStyle(s).position === "sticky") ?? sous[0];
  return c?.dataset.cle !== undefined && c.dataset.colonne !== undefined ? { cle: c.dataset.cle, colonne: c.dataset.colonne, sorte: c.classList[0] ?? "" } : null;
}

/** Rejoue un appui de la souris : sur la cellule visée au moment du geste si elle est encore là (elle a pu se déplacer pendant la bascule), sinon sur l'élément qui se trouve maintenant sous le point (appui, focus, relâché, clic). */
function rejouerAppui({ x: x0, y: y0, ancre }: Appui) {
  const visee = ancre ? document.querySelector<HTMLElement>(`${ancre.sorte ? `.${CSS.escape(ancre.sorte)}` : ""}[data-cle="${CSS.escape(ancre.cle)}"][data-colonne="${CSS.escape(ancre.colonne)}"]`) : null;
  const r = visee?.getBoundingClientRect();
  const [x, y] = r && r.width > 0 ? [r.left + r.width / 2, r.top + r.height / 2] : [x0, y0];
  const cible = visee ?? document.elementFromPoint(x, y);
  if (!cible || cible === document.documentElement) return;
  const commun = { bubbles: true, cancelable: true, composed: true, view: window, clientX: x, clientY: y, button: 0, pointerId: 1, pointerType: "mouse", isPrimary: true };
  cible.dispatchEvent(new PointerEvent("pointerdown", { ...commun, buttons: 1 }));
  if (cible.dispatchEvent(new MouseEvent("mousedown", { ...commun, buttons: 1 }))) cible.closest<HTMLElement>("button, a[href], input, select, textarea, [tabindex]")?.focus();
  cible.dispatchEvent(new PointerEvent("pointerup", { ...commun, buttons: 0 }));
  cible.dispatchEvent(new MouseEvent("mouseup", { ...commun, buttons: 0 }));
  cible.dispatchEvent(new MouseEvent("click", { ...commun, buttons: 0 }));
}

const APPUIS = ["pointerdown", "mousedown", "pointerup", "mouseup", "click"] as const;

/** Aucun geste perdu pendant une transition de vue : Edge envoie alors tout appui à <html> (même avec `pointer-events: none` sur les pseudo-éléments). Le premier appui ou la première touche abrège la transition ; l'appui, retenu, est rejoué une fois la vue posée sur l'élément qui se trouve sous le pointeur. */
function garderLesGestes(transition: ViewTransition): { abregee: () => boolean } {
  const racine = document.documentElement;
  let abregee = false;
  let retenu: Appui | null = null;
  let terminee = false;
  const abreger = () => {
    if (abregee) return;
    abregee = true;
    transition.skipTransition();
  };
  const liberer = () => {
    APPUIS.forEach((type) => window.removeEventListener(type, retenir, true));
    window.removeEventListener("keydown", abreger, true);
  };
  function retenir(evenement: MouseEvent) {
    if (evenement.target !== racine || evenement.button !== 0) return;
    evenement.stopImmediatePropagation();
    evenement.preventDefault();
    if (evenement.type === "pointerdown") {
      retenu = { x: evenement.clientX, y: evenement.clientY, ancre: celluleSous(evenement.clientX, evenement.clientY) };
      abreger();
    }
    if (evenement.type !== "click" || !retenu) return;
    const point = retenu;
    retenu = null;
    transition.finished.finally(() => requestAnimationFrame(() => {
      if (terminee) liberer();
      rejouerAppui(point);
    }));
  }
  APPUIS.forEach((type) => window.addEventListener(type, retenir, true));
  window.addEventListener("keydown", abreger, true);
  // Un appui retenu attend son clic (relâché après la fin de la transition) avant que l'écoute ne cesse.
  transition.finished.finally(() => {
    terminee = true;
    if (!retenu) liberer();
  });
  return { abregee: () => abregee };
}

/** Change d'écran ou d'étape par l'API View Transitions (l'élément .vue-ecran glisse selon le sens, 240 ms au plus) ; un geste donné pendant la transition l'abrège et agit. Sans l'API, la mise à jour seule, que les composants animent par Motion. */
export function transitionDeVue(miseAJour: () => void, sens: "avant" | "arriere" = "avant"): Promise<void> {
  if (!("startViewTransition" in document)) {
    miseAJour();
    return Promise.resolve();
  }
  const racine = document.documentElement;
  racine.dataset.sens = sens;
  const transition = document.startViewTransition(() => flushSync(miseAJour));
  const garde = garderLesGestes(transition);
  // Une transition abrégée rejette `ready` (AbortError) : attendu, seule une autre raison remonte.
  transition.ready.catch((raison: unknown) => { if (!garde.abregee()) throw raison; });
  return transition.finished.finally(() => { delete racine.dataset.sens; });
}

export type Habillage = "sombre" | "clair";
/** Clé de stockage de l'habillage, lue aussi par index.html avant le premier affichage. */
export const cleHabillage = "comparateur-excel.habillage";

export const habillageCourant = (): Habillage => (document.documentElement.dataset.habillage === "clair" ? "clair" : "sombre");

const suivreHabillage = (rappel: () => void) => {
  const observateur = new MutationObserver(rappel);
  observateur.observe(document.documentElement, { attributes: true, attributeFilter: ["data-habillage"] });
  return () => observateur.disconnect();
};

/** Habillage affiché, mis à jour à chaque bascule. */
export const useHabillage = (): Habillage => useSyncExternalStore(suivreHabillage, habillageCourant);

/** Au-delà, la prise des instantanés d'une bascule d'habillage (ms) annonce un écran lourd : fondu à la place du dévoilement. */
const seuilInstantaneLourd = 100;

/** Bascule l'habillage par un dévoilement circulaire parti de `origine` (centre du bouton, en px de la fenêtre) ; le choix est retenu. */
export async function basculerHabillage(origine: { x: number; y: number }): Promise<void> {
  const racine = document.documentElement;
  const suivant: Habillage = habillageCourant() === "sombre" ? "clair" : "sombre";
  const poser = () => {
    racine.dataset.habillage = suivant;
    localStorage.setItem(cleHabillage, suivant);
  };
  if (!("startViewTransition" in document)) return poser();
  racine.dataset.transition = "habillage";
  const depart = performance.now();
  const transition = document.startViewTransition(poser);
  const garde = garderLesGestes(transition);
  try {
    await transition.ready;
    // Dévoilement circulaire ; fondu court en mouvement réduit, ou quand l'instantané de l'écran a été long à prendre (grille chargée) : le fil principal reste alors occupé et un clip-path, peint par lui, sauterait ses images, quand l'opacité est animée par le compositeur.
    const enFondu = mouvementReduitCourant() || performance.now() - depart > seuilInstantaneLourd;
    const rayon = Math.hypot(Math.max(origine.x, innerWidth - origine.x), Math.max(origine.y, innerHeight - origine.y));
    const images = enFondu ? { opacity: [0, 1] } : { clipPath: [`circle(0px at ${origine.x}px ${origine.y}px)`, `circle(${rayon}px at ${origine.x}px ${origine.y}px)`] };
    if (!garde.abregee()) racine.animate(images, { duration: (enFondu ? duree.fondu : duree.standard) * 1000, easing: `cubic-bezier(${courbeEntree.join(", ")})`, pseudoElement: "::view-transition-new(root)" });
  } catch (raison: unknown) {
    // Abrégée par un geste avant de démarrer : l'habillage est posé, rien n'est perdu.
    if (!garde.abregee()) throw raison;
  } finally {
    await transition.finished;
    delete racine.dataset.transition;
  }
}
