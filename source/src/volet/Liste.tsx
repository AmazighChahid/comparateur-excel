// Liste virtualisée des écarts : têtes de groupe repliables, éléments qui entrent en cascade et glissent à leur place, clavier (↑ ↓ Entrée Espace C S Échap), sélection par cases et Maj+clic, écart visé placé et surligné.
import { useVirtualizer } from "@tanstack/react-virtual";
import { motion } from "motion/react";
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import { useActions, useSession, type ComparaisonChargee } from "../etat";
import { Bouton, cascadeEcart, cascadeMaximum, duree, fondu, Icone, ressortSouple, transitionImmediate, useMouvementReduit, Vide } from "../ui";
import { Ecart } from "./Ecart";
import { ancreDe, type Element, type Groupement, type Rangee } from "./modele";

interface Proprietes {
  chargee: ComparaisonChargee | null; version: string | null; elements: Element[]; rangees: Rangee[];
  /** Change avec la comparaison, la version, les filtres, le regroupement ou le tri : les éléments entrent alors en cascade. */
  vue: string;
  courant: string | null; deplie: string | null; selection: ReadonlySet<string>;
  /** Compteur : chaque hausse demande le focus sur l'élément courant (J et K). */
  focus: number;
  pulsation: { id: string; n: number } | null;
  filtresActifs: boolean;
  /** Raccourcis du volet permis : vue Tableau, hors présentation et palette. */
  clavierActif: boolean;
  /** Volet ancré à côté du tableau : la grille suit le parcours au clavier, et un clic déplie aussi l'écart. Par-dessus le tableau, viser referme le volet : seul le clic ou Entrée vise. */
  ancre: boolean;
  /** Ouvert au clavier : le focus va à l'élément courant dès le montage. */
  focusAuMontage: boolean;
  onAller: (e: Element, avecFocus: boolean) => void; onDeplier: (id: string | null) => void; onSelection: (s: ReadonlySet<string>) => void; onCourant: (id: string) => void; onEffacerFiltres: () => void;
  /** Replie ou déplie un groupe (sans `replie` : bascule) ; replie ou déplie tous les groupes. */
  onReplierGroupe: (id: string, replie?: boolean) => void; onTousGroupes: (replier: boolean) => void;
  /** Regroupement de la liste et valeurs des colonnes choisies pour un élément (affichées sous lui). */
  groupement: Groupement; extras: (e: Element) => string[];
}

// Hauteurs proches du rendu : un élément mesuré pendant un défilement doux garde sinon son estimation, et des trous paraissent.
const hauteurEstimee = (r: Rangee) => (r.sorte === "tete" ? (r.premiere ? 36 : 45) : 46);
// Bandeau collé : sa hauteur (tête de 32 px, marges du bandeau) et l'écart entre le haut de la place d'une tête et la tête elle-même (marge et filet qui séparent deux groupes) ; valeurs de volet.css.
const HAUTEUR_BANDEAU = 35;
const MARGE_TETE = 13;
const cleDe = (r: Rangee) => (r.sorte === "tete" ? `t|${r.id}` : r.element.id);

export function Liste(p: Proprietes) {
  if (!p.chargee) return <Vide compact illustration="tableau" titre="Aucune comparaison" texte="Ajoutez un tableau à la revue : ses écarts paraîtront ici." />;
  if (!p.version) return <Vide compact illustration="comparaison" titre="Aucune version comparée" texte="Ajoutez une version comparée pour lister ses écarts." />;
  if (!p.elements.length) return <div className="vl-vide" data-essai="volet-vide"><Vide compact illustration="comparaison" titre="Aucun écart" texte="Les deux versions sont identiques sur ce tableau." /></div>;
  if (!p.rangees.length) return <div className="vl-vide" data-essai="volet-sans-resultat"><Vide compact illustration="recherche" titre="Aucun écart ne répond aux filtres" texte="Élargissez la recherche ou retirez un filtre." action={p.filtresActifs ? <Bouton taille="petit" icone="fermer" onClick={p.onEffacerFiltres}>Effacer les filtres</Bouton> : undefined} /></div>;
  return <Defilement {...p} chargee={p.chargee} version={p.version} />;
}

function Defilement({ chargee, version, rangees, vue, courant, deplie, selection, focus, pulsation, clavierActif, ancre: ancreVolet, focusAuMontage, onAller, onDeplier, onSelection, onCourant, onReplierGroupe, onTousGroupes, groupement, extras }: Proprietes & { chargee: ComparaisonChargee; version: string }) {
  const { lectureSeule, cible } = useSession();
  const actions = useActions();
  const reduit = useMouvementReduit();
  const zone = useRef<HTMLDivElement>(null);
  const ancre = useRef<string | null>(null);
  const [focusLocal, setFocusLocal] = useState(0);
  const [saisie, setSaisie] = useState(0);
  const virtuel = useVirtualizer({ count: rangees.length, getScrollElement: () => zone.current, estimateSize: (i) => hauteurEstimee(rangees[i]), getItemKey: (i) => cleDe(rangees[i]), overscan: 6, paddingStart: 4, paddingEnd: 80 });
  const changement = useRef({ vue: "", depuis: 0 });
  if (changement.current.vue !== vue) changement.current = { vue, depuis: performance.now() };
  // Fenêtre de la cascade d'entrée : la plus longue entrée (dernier élément de la cascade, puis son ressort).
  const recent = performance.now() - changement.current.depuis < (cascadeMaximum * cascadeEcart + duree.ample) * 1000;
  const elementsVus = rangees.flatMap((r) => (r.sorte === "element" ? [r.element] : []));
  const rangDe = (id: string | null) => rangees.findIndex((r) => cleDe(r) === id);

  // Focus demandé sur l'élément courant : amené à l'écran, puis focalisé une fois rendu ; pas au montage (dépli du volet, filtres effacés).
  const monte = useRef(false);
  useEffect(() => {
    const i = rangDe(courant);
    if (!monte.current) {
      monte.current = true;
      if (!focusAuMontage) return;
    }
    const j = i >= 0 ? i : rangees.findIndex((x) => x.sorte === "element");
    if (j < 0) return;
    virtuel.scrollToIndex(j, { align: "auto" });
    let essais = 0, image = 0;
    const focaliser = () => {
      const bouton = zone.current?.querySelector<HTMLElement>(`[data-id="${CSS.escape(cleDe(rangees[j]))}"] .vl-tete`);
      if (bouton) bouton.focus({ preventScroll: true });
      else if (essais++ < 12) image = requestAnimationFrame(focaliser);
    };
    image = requestAnimationFrame(focaliser);
    return () => cancelAnimationFrame(image);
  }, [focus, focusLocal]);

  // Écart visé depuis la grille : placé au centre, puis surligné ; au montage (volet déplié), placé sans défilement doux.
  const place = useRef(false);
  useEffect(() => {
    const i = rangDe(pulsation?.id ?? null);
    if (i >= 0) virtuel.scrollToIndex(i, { align: "center", behavior: reduit || !place.current ? "auto" : "smooth" });
    place.current = true;
  }, [pulsation]);

  // Autres filtres, regroupement ou tri : la liste repart du haut (pas au montage, où l'écart visé est placé).
  const vueMontee = useRef(vue);
  useEffect(() => {
    if (vueMontee.current === vue) return;
    vueMontee.current = vue;
    if (zone.current) zone.current.scrollTop = 0;
  }, [vue]);

  // Écart déplié : amené entier à l'écran une fois son détail ouvert.
  useEffect(() => {
    if (!deplie) return;
    const minuteur = setTimeout(() => zone.current?.querySelector(`[data-id="${CSS.escape(deplie)}"]`)?.scrollIntoView({ block: "nearest", behavior: reduit ? "instant" : "smooth" }), duree.standard * 1000);
    return () => clearTimeout(minuteur);
  }, [deplie]);

  const commentable = (e: Element) => !lectureSeule && e.statut !== null;
  const basculerSelection = (e: Element) => {
    const s = new Set(selection);
    if (!s.delete(e.id)) s.add(e.id);
    ancre.current = e.id;
    onSelection(s);
  };
  /** Sélection étendue de l'ancre à l'élément, dans l'ordre affiché. */
  const etendre = (e: Element) => {
    const a = elementsVus.findIndex((x) => x.id === (ancre.current ?? e.id)), b = elementsVus.findIndex((x) => x.id === e.id);
    const plage = elementsVus.slice(Math.min(a, b), Math.max(a, b) + 1).filter(commentable).map((x) => x.id);
    onSelection(new Set([...selection, ...plage]));
  };
  const cliquer = (e: Element, evenement: MouseEvent) => {
    if (commentable(e) && evenement.shiftKey) return etendre(e);
    if (commentable(e) && (evenement.ctrlKey || evenement.metaKey)) return basculerSelection(e);
    ancre.current = e.id;
    onAller(e, false);
    // Simple clic : il vise la cellule, et referme le détail s'il était ouvert ; le double clic l'ouvre.
    if (deplie === e.id) onDeplier(null);
  };
  const ouvrir = (e: Element) => {
    if (e.sorte !== "avertissement") onDeplier(e.id);
  };
  /** Touche A : bascule la coche « Accepter » ; touche S : bascule le drapeau « à suivre ». */
  const basculer = (e: Element, champ: "accepte" | "suivi") => {
    if (!commentable(e)) return;
    const ancre = ancreDe(e, chargee.comparaison.id, version);
    if (champ === "accepte") actions.accepter(ancre);
    else actions.marquerSuivi(ancre);
  };

  const toucher = (evenement: KeyboardEvent<HTMLDivElement>) => {
    const cibleTouche = evenement.target;
    // Le détail déplié garde ses touches (choix segmenté, liste, commentaire).
    if (!clavierActif || (cibleTouche instanceof HTMLElement && cibleTouche.closest(".vl-detail"))) return;
    const i = rangDe(courant);
    const r = i >= 0 ? rangees[i] : undefined;
    const e = r?.sorte === "element" ? r.element : null;
    const touche = evenement.key;
    // A, S, C du volet : sans modificateur seulement (Maj+A, Maj+S, Maj+C appartiennent à la grille).
    const modifiee = evenement.shiftKey || evenement.ctrlKey || evenement.metaKey || evenement.altKey;
    if (touche === "ArrowDown" || touche === "ArrowUp") {
      evenement.preventDefault();
      const suivant = rangees[Math.min(rangees.length - 1, Math.max(0, i < 0 ? 0 : i + (touche === "ArrowDown" ? 1 : -1)))];
      if (suivant.sorte === "element") {
        if (evenement.shiftKey && commentable(suivant.element)) etendre(suivant.element);
        if (ancreVolet) onAller(suivant.element, false);
        else onCourant(suivant.element.id);
      } else onCourant(cleDe(suivant));
      setFocusLocal((n) => n + 1);
      return;
    }
    if (touche === "Escape" && (deplie || selection.size)) {
      evenement.preventDefault();
      evenement.stopPropagation();
      if (deplie) onDeplier(null);
      else onSelection(new Set());
      return;
    }
    // Maj+← et Maj+→ : tous les groupes repliés ou dépliés ; ← et → sur une tête : son groupe.
    // Le focus reste dans la liste, sur la tête du groupe courant : les touches suivantes y agissent encore.
    if ((touche === "ArrowLeft" || touche === "ArrowRight") && evenement.shiftKey) {
      evenement.preventDefault();
      const groupe = i >= 0 ? rangees.slice(0, i + 1).reverse().find((x) => x.sorte === "tete") : undefined;
      onTousGroupes(touche === "ArrowLeft");
      if (groupe) onCourant(cleDe(groupe));
      setFocusLocal((n) => n + 1);
      return;
    }
    if (!r) return;
    if ((touche === "ArrowLeft" || touche === "ArrowRight") && r.sorte === "tete") {
      evenement.preventDefault();
      onReplierGroupe(r.id, touche === "ArrowLeft");
      setFocusLocal((n) => n + 1);
      return;
    }
    // Entrée active le bouton de l'élément (clic) : il vise la cellule, comme à la souris.
    if ((touche === "ArrowRight" || touche === "ArrowLeft") && e && e.sorte !== "avertissement") {
      evenement.preventDefault();
      onDeplier(touche === "ArrowRight" ? e.id : null);
    } else if (touche === " " && e && commentable(e)) {
      evenement.preventDefault();
      basculerSelection(e);
    } else if ((touche === "c" || touche === "C") && !modifiee && e && commentable(e)) {
      evenement.preventDefault();
      onDeplier(e.id);
      setSaisie((n) => n + 1);
    } else if ((touche === "a" || touche === "A" || touche === "s" || touche === "S") && !modifiee && e) {
      evenement.preventDefault();
      basculer(e, touche.toLowerCase() === "a" ? "accepte" : "suivi");
    }
  };

  // Tête du groupe en cours de lecture : collée en haut de la liste tant que ses écarts défilent dessous.
  const defile = virtuel.scrollOffset ?? 0;
  const premierVu = virtuel.getVirtualItems().find((v) => v.end > defile + 2);
  const teteCollee = premierVu ? rangees.slice(0, premierVu.index + 1).reverse().find((r) => r.sorte === "tete") : undefined;
  const indexCollee = teteCollee ? rangees.indexOf(teteCollee) : -1;
  // La tête suivante pousse le bandeau vers le haut quand elle arrive dessous, comme dans une liste de contacts : le bandeau remonte d'autant que la tête empiète sur lui.
  const suivante = virtuel.getVirtualItems().find((v) => v.index > indexCollee && rangees[v.index].sorte === "tete");
  const decalage = suivante ? Math.min(0, suivante.start + MARGE_TETE - defile - HAUTEUR_BANDEAU) : 0;
  const collee = teteCollee?.sorte === "tete" && (virtuel.measurementsCache[indexCollee]?.start ?? 0) < defile && decalage > -HAUTEUR_BANDEAU ? teteCollee : null;
  const tete = (r: Extract<Rangee, { sorte: "tete" }>, tabulable: boolean, colle: boolean) => (
    <button type="button" className={`vl-groupe vl-tete${r.premiere ? " premiere" : ""}${colle ? " collee" : ""}${courant === cleDe(r) ? " courant" : ""}`} tabIndex={tabulable ? 0 : -1} aria-expanded={!r.replie} onClick={() => { onCourant(cleDe(r)); onReplierGroupe(r.id); setFocusLocal((n) => n + 1); }} data-essai={colle ? "tete-collee" : "tete-groupe"} data-groupe={r.id}>
      <motion.span className="vl-groupe-chevron" animate={{ rotate: r.replie ? -90 : 0 }} transition={ressortSouple}><Icone nom="chevronBas" taille={14} /></motion.span>
      <span className="vl-groupe-libelle">{r.libelle}</span>
      <span className="vl-groupe-comptes chiffres"><em>{r.compte}</em>{r.aJustifier > 0 && <span className="vl-groupe-reste">{`${r.aJustifier} à justifier`}</span>}</span>
    </button>
  );
  const premier = rangees.findIndex((r) => r.sorte === "element");
  const groupee = rangees[0]?.sorte === "tete";
  const tabulable = rangDe(courant) >= 0 ? rangDe(courant) : premier;
  return (
    <div className="vl-cadre" onKeyDown={toucher} onKeyUp={(evenement) => { if (evenement.key === " " && !(evenement.target instanceof HTMLElement && evenement.target.closest(".vl-detail"))) evenement.preventDefault(); }}>
      <span className={`vl-ombre${virtuel.scrollOffset ? " visible" : ""}`} aria-hidden="true" />
      {collee && <div className="vl-collant" style={{ transform: `translateY(${decalage}px)` }}>{tete(collee, false, true)}</div>}
      <div ref={zone} className={`vl-zone${selection.size ? " avec-selection" : ""}${groupee ? " groupee" : ""}`} role="list" aria-label="Écarts" data-essai="liste-volet">
        <div className="vl-plan" style={{ height: virtuel.getTotalSize() }}>
          {virtuel.getVirtualItems().map((v, k) => {
            const r = rangees[v.index];
            const delai = recent ? Math.min(k, cascadeMaximum - 1) * cascadeEcart : 0;
            return (
              <motion.div key={v.key} ref={virtuel.measureElement} data-index={v.index} data-id={cleDe(r)} className="vl-place" role="listitem" initial={recent ? { opacity: 0, y: v.start + 10 } : false} animate={{ opacity: 1, y: v.start }} transition={virtuel.isScrolling ? transitionImmediate : { ...ressortSouple, delay: delai, opacity: { ...fondu, delay: delai } }}>
                {r.sorte === "tete" ? tete(r, v.index === tabulable, false) : (
                  <Ecart element={r.element} chargee={chargee} version={version} tabulable={v.index === tabulable} courant={courant === r.element.id} vise={cible !== null && cible.cle === r.element.cle && cible.colonne === r.element.colonne} deplie={deplie === r.element.id} selectionne={selection.has(r.element.id)} groupement={groupement} extras={extras(r.element)} pulsation={pulsation?.id === r.element.id ? pulsation.n : 0} saisie={deplie === r.element.id ? saisie : 0} onClic={(evenement) => cliquer(r.element, evenement)} onDoubleClic={() => ouvrir(r.element)} onCase={() => basculerSelection(r.element)} onDeplier={(ouvert) => onDeplier(ouvert ? r.element.id : null)} onRendreFocus={() => setFocusLocal((n) => n + 1)} />
                )}
              </motion.div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
