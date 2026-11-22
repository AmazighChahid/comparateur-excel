// Grille de la revue : TableauExcel de la table principale, marques d'écart, mini-carte, menus, réglages de colonne, barre d'affichage, segments ; lit et modifie la revue par les crochets de l'état.
import { motion } from "motion/react";
import { memo, startTransition, useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { changerPivot, colonnesSansPendant, useActions, useComparaison, useSession, type ComparaisonChargee, type SaisieCommentaire, type Session } from "../etat";
import type { ColonneLue, RegleFiltre, SegmentColonne } from "../types";
import { BoutonIcone, courbeEntree, DansEmplacement, duree, MenuPoint, useDire, useMouvementReduit, usePreference, useRaccourci, Vide, type ElementMenu } from "../ui";
import { useAffichage } from "./affichage";
import { useAnnonceSaisie } from "./annonce";
import { useAnnotations } from "./annotations";
import { BarreFiltres, CarteAffichage, CarteBouton, CarteSegments, Pied, Recherche } from "./Barre";
import { poserLecteurActive, useColonneDemandee, useNiveauDemande } from "./demandes";
import { ancreDe, ancresCommentees, cleAncre, lignesAffichees, parCle, type VersionChargee } from "./donnees";
import { useMarquesLignes } from "./lignes";
import { useCarteCtrl } from "./ctrl";
import { useFiltresGrille } from "./filtres";
import "./grille.css";
import { Marque, MarqueEntete } from "./marques";
import { elementsMenu, type ActionsMenu } from "./menus";
import { MiniCarte, type Carte } from "./MiniCarte";
import { avecColonneIgnoree, Reglages } from "./Reglages";
import { poserTextes, Segments } from "./segments";
import { TableauExcel, type CibleMenu, type Decor, type LigneAffichee, type PoigneeTableau, type Position, type VueTableur } from "./tableau";

export { afficherCouleurs, afficherNiveau, annoter, celluleActive, choisirVueGrille, filtrerLignes, reglerColonne, type CelluleActive } from "./demandes";
export { clesFiltrees } from "./donnees";
export { libelleRegle } from "./tableau";

/** Opacité de départ du tableau qui entre au changement d'onglet : un fondu court, jamais une image vide. */
const OPACITE_ENTREE = 0.35;

/** Grille de la comparaison affichée ; lit et modifie la revue par les crochets de `etat`. Sans propriété. */
export function Grille() {
  const voulue = useComparaison();
  const { version: versionVoulue, revue, cible, lectureSeule, presentation, vue } = useSession();
  const reduit = useMouvementReduit();
  // Onglet ou version changés : barre, onglets et pied se peignent d'abord ; la grille se recalcule ensuite, en transition, après la première image, puis le nouveau tableau entre en fondu.
  const demande = useMemo(() => ({ chargee: voulue, version: versionVoulue }), [voulue, versionVoulue]);
  const [affichee, setAffichee] = useState(demande);
  // Une cible vise la comparaison demandée : tant que la grille montre encore le tableau précédent, elle attend son tableau au lieu d'y être cherchée.
  const cibleAttendue = affichee === demande ? cible : null;
  // Seuls les champs de la session que lit la grille : changer de version ou d'onglet ne la redessine pas au rendu urgent.
  const session = useMemo(() => ({ revue, cible: cibleAttendue, lectureSeule, presentation, vue }), [revue, cibleAttendue, lectureSeule, presentation, vue]);
  useEffect(() => {
    if (affichee === demande) return;
    let minuterie = 0;
    const image = requestAnimationFrame(() => { minuterie = window.setTimeout(() => startTransition(() => setAffichee(demande))); });
    return () => {
      cancelAnimationFrame(image);
      window.clearTimeout(minuterie);
    };
  }, [demande]);
  const { chargee, version } = affichee;
  if (!chargee) return <Vide illustration="tableau" titre="Aucune comparaison" texte="Ajoutez un tableau à la revue pour l'afficher ici." />;
  const comparee = chargee.versions.find((v) => v.ref.id === version) ?? chargee.versions[0];
  if (!comparee) return <Vide illustration="comparaison" titre="Aucune version comparée" texte="Ajoutez une version comparée pour voir les écarts." />;
  return (
    <motion.div key={chargee.comparaison.id} className="gr-entree" initial={{ opacity: OPACITE_ENTREE }} animate={{ opacity: 1 }} transition={{ duration: reduit ? duree.fondu : duree.standard, ease: courbeEntree }}>
      <GrilleRevue chargee={chargee} version={comparee} session={session} />
    </motion.div>
  );
}

const SANS_FILTRE: Record<string, string[]> = {};
const SANS_REGLE: Record<string, RegleFiltre> = {};
const AUCUNE: string[] = [];
const AUCUN_SEGMENT: SegmentColonne[] = [];

/** Champs de la session lus par la grille. */
interface SessionGrille { revue: Session["revue"]; cible: Session["cible"]; lectureSeule: boolean; presentation: boolean; vue: Session["vue"] }

const GrilleRevue = memo(function GrilleRevue({ chargee, version, session }: { chargee: ComparaisonChargee; version: VersionChargee; session: SessionGrille }) {
  const actions = useActions();
  const dire = useDire();
  const annonce = useAnnonceSaisie(session.revue);
  const revue = session.revue;
  const { comparaison, principale } = chargee;
  // Affichage du dernier geste au rendu urgent (bascules, en-tête, zoom du pied) ; `differe` pour les calculs lourds.
  const { affichage, differe, modifier: modifierAffichage } = useAffichage(comparaison, session.lectureSeule);
  const racine = useRef<HTMLDivElement>(null);
  const defilement = useRef<HTMLElement | null>(null);
  const poignee = useRef<PoigneeTableau>(null);
  // Cellule active lue par la palette (« Accepter », « À suivre ») tant que cette grille est montée.
  useEffect(() => poserLecteurActive(() => { const p = poignee.current?.active(); return p ? { comparaison: comparaison.id, version: version.ref.id, cle: p.cle, colonne: p.colonne } : null; }), [comparaison.id, version.ref.id]);
  const [recherche, setRecherche] = useState("");
  const [rechercheOuverte, setRechercheOuverte] = useState(false);
  const [reperes, setReperes] = usePreference("grille.reperes", false);
  const [resultat, setResultat] = useState({ total: 0, rang: 0 });
  const [carte, setCarte] = useState<Carte | null>(null);
  const [carteVoulue, setCarteVoulue] = useState<Omit<Carte, "element"> | null>(null);
  const [reglages, setReglages] = useState<{ colonne: string; ancre: HTMLElement | null } | null>(null);
  const [menu, setMenu] = useState<{ point: { x: number; y: number }; elements: ElementMenu[] } | null>(null);
  const minuterie = useRef(0);
  // Carte courante relue par les gestes, sans effet de bord dans une fonction de mise à jour d'état.
  const carteCourante = useRef(carte);
  carteCourante.current = carte;
  const dernierGeste = useRef("");
  const actifs = session.vue === "tableau" && !session.presentation;

  const vueTableur = useMemo((): VueTableur => ({ tri: affichage.tri ?? null, filtres: affichage.filtres ?? SANS_FILTRE, regles: affichage.regles ?? SANS_REGLE, masquees: affichage.masquees ?? AUCUNE }), [affichage.tri, affichage.filtres, affichage.regles, affichage.masquees]);
  const surVue = useCallback((v: VueTableur) => modifierAffichage({ tri: v.tri, filtres: v.filtres, regles: v.regles, masquees: v.masquees }), [modifierAffichage]);
  // Segments : ajoutés au bout du bandeau, qui se déplie pour les montrer.
  const segments = affichage.segments ?? AUCUN_SEGMENT;
  const segmentsTableau = useMemo(() => ({ poses: segments.map((s) => s.colonne), ajouter: (colonne: string) => modifierAffichage({ segments: [...segments, { colonne }], segmentsReplies: false }) }), [segments, modifierAffichage]);
  // Filtres de lignes, légende-filtre et couleurs des écarts (gestes, raccourcis, palette).
  const { filtreLecture, setFiltreLecture, couleursMasquees, filtresDifferes, filtres, couleurs, comptes, basculerFiltre, toutEffacer, filtrerCategorie, basculerCouleur } = useFiltresGrille(affichage, differe, modifierAffichage, version.resultat, actifs);
  const lignes = useMemo(() => lignesAffichees(chargee, version, filtresDifferes, filtreLecture), [chargee, version, filtresDifferes, filtreLecture]);
  // Toutes les lignes face à cette version : le pied ne dit le nombre de lignes affichées que s'il est réduit.
  const toutes = useMemo(() => lignesAffichees(chargee, version, [], null).length, [chargee, version]);
  const niveaux = useMemo(() => ({ lignes: principale.lignes.reduce((m, l) => Math.max(m, l.niveau), 0), colonnes: principale.colonnes.reduce((m, c) => Math.max(m, c.niveau), 0) }), [principale]);
  const index = useMemo(() => chargee.versions.map((v) => parCle(v.resultat)), [chargee.versions]);
  const rangVersion = chargee.versions.indexOf(version);
  const lignesVersion = index[rangVersion];
  const colonneDe = useMemo(() => new Map(principale.colonnes.map((c, j) => [c.nom, j])), [principale]);
  const liens = comparaison.parVersion[version.ref.id]?.correspondance.liens ?? [];
  const ignorees = useMemo(() => new Set(liens.filter((l) => l.ignoree).map((l) => l.principale)), [liens]);
  const sansPendant = useMemo(() => new Set(liens.filter((l) => !l.ignoree && l.comparee === null).map((l) => l.principale)), [liens]);
  const existe = useCallback((cle: string, colonne: string) => lignesVersion.has(cle) && colonneDe.has(colonne), [lignesVersion, colonneDe]);
  const annotations = useAnnotations({ comparaison, zoom: differe.zoom, existe, lectureSeule: session.lectureSeule || session.presentation, actif: actifs });
  // Ancres commentées montrées face à cette version : justifiée, acceptée, à suivre (commentaire courant de la version affichée).
  const commentees = useMemo(() => ancresCommentees(revue, comparaison.id, version.ref.id), [revue, comparaison.id, version.ref.id]);
  const formats = useMemo(() => new Map(principale.colonnes.map((c, j) => [c.nom, principale.lignes.find((l) => l.cellules[j]?.valeur.t === "nombre")?.cellules[j]?.format ?? "General"])), [principale]);

  // Décor calculé pour les seules lignes rendues par le tableau virtualisé.
  const decor = useCallback((ligne: LigneAffichee, colonne: ColonneLue): Decor | null => {
    const j = colonneDe.get(colonne.nom) ?? -1, e = lignesVersion.get(ligne.cle)?.ecarts[j] ?? null;
    const commentee = commentees.get(cleAncre(ligne.cle, colonne.nom));
    const ignoree = ignorees.has(colonne.nom);
    if (!e && commentee === undefined && !ignoree) return null;
    // Fond de couleur de l'écart, sauf couleurs coupées ou catégorie masquée dans la légende-filtre.
    const colore = e && couleurs && !couleursMasquees.has(e.lecture);
    return { classe: [colore && `gr-ecart ${e.lecture}`, colore && !e.significatif && "faible", ignoree && "gr-ignoree"].filter(Boolean).join(" "), marqueur: e || commentee !== undefined ? <Marque ecart={e} etat={commentee ?? null} /> : undefined };
  }, [colonneDe, lignesVersion, commentees, ignorees, couleurs, couleursMasquees]);
  const decorEntete = useCallback((c: ColonneLue) => <MarqueEntete total={version.resultat.totaux[c.nom] ?? null} format={formats.get(c.nom) ?? "General"} sansPendant={sansPendant.has(c.nom)} ignoree={ignorees.has(c.nom)} principal={revue?.principal.libelle ?? ""} compare={version.ref.libelle} />, [version, formats, sansPendant, ignorees, revue?.principal.libelle]);

  // Saisie non enregistrée de la mini-carte : posée quand la carte se ferme ou change d'ancre ; Échap l'abandonne.
  const saisieEnCours = useRef<SaisieCommentaire | null>(null);
  const garderSaisie = () => {
    const s = saisieEnCours.current;
    saisieEnCours.current = null;
    if (s) annonce.poser(s);
  };
  const garder = useRef(garderSaisie);
  garder.current = garderSaisie;
  useEffect(() => () => garder.current(), []);
  /** Seule voie pour changer de carte : la saisie de la carte quittée est posée. */
  const changerCarte = useCallback((suivante: Carte | null) => {
    const c = carteCourante.current;
    if (c && (!suivante || suivante.cle !== c.cle || suivante.colonne !== c.colonne)) garder.current();
    setCarte(suivante);
  }, []);

  // Carte de la ligne ancrée à sa marge ; « Justifier » l'ouvre sur la saisie.
  const ouvrirLigne = useCallback((cle: string, element: HTMLElement, saisie: boolean) => changerCarte({ cle, colonne: null, element: element.closest<HTMLElement>("[data-numero]") ?? element, epinglee: true, saisie }), [changerCarte]);
  const { decorLigne, justifiees } = useMarquesLignes(chargee, version.ref.id, lignesVersion, commentees, session.lectureSeule, ouvrirLigne);

  const aEcart = (p: Position) => !!lignesVersion.get(p.cle)?.ecarts[colonneDe.get(p.colonne) ?? -1];
  const ouvrir = (p: Position | { cle: string; colonne: null }, element: HTMLElement | null, epinglee: boolean, saisie: boolean) => {
    if (element) changerCarte({ ...p, element, epinglee, saisie });
    else setCarteVoulue({ ...p, epinglee, saisie });
  };
  // Carte demandée pour une cellule pas encore rendue (atteinte, F7, saisie rendue) : posée dès que la cellule est dans le DOM.
  useEffect(() => {
    if (!carteVoulue) return;
    const element = carteVoulue.colonne === null ? racine.current?.querySelector<HTMLElement>(`[data-numero="${CSS.escape(carteVoulue.cle)}"]`) : poignee.current?.elementDe({ cle: carteVoulue.cle, colonne: carteVoulue.colonne });
    if (!element) return;
    changerCarte({ ...carteVoulue, element });
    setCarteVoulue(null);
  });
  // Un geste du pointeur, du clavier ou un clic dit pourquoi la carte veut se fermer : épinglée, elle ne cède qu'à Échap ou à un clic ailleurs.
  useEffect(() => {
    const noter = (e: Event) => { dernierGeste.current = e.type; };
    for (const t of ["pointermove", "pointerdown", "keydown"]) document.addEventListener(t, noter, true);
    return () => { for (const t of ["pointermove", "pointerdown", "keydown"]) document.removeEventListener(t, noter, true); };
  }, []);
  const fermerCarte = (clavier?: boolean) => {
    const c = carteCourante.current, s = saisieEnCours.current;
    if (!clavier && c?.epinglee && dernierGeste.current === "pointermove") return;
    // Échap : la frappe est abandonnée ; « Annuler » rouvre la carte avec elle.
    if (clavier && c && s) {
      saisieEnCours.current = null;
      annonce.abandonner(() => setCarteVoulue({ cle: c.cle, colonne: c.colonne, epinglee: true, saisie: true, reprise: s }));
    }
    changerCarte(null);
    if (clavier || (c?.epinglee && dernierGeste.current === "keydown")) defilement.current?.focus();
  };
  // Mini-carte au survol seulement Ctrl tenu (suit le pointeur, se ferme au relâché).
  const alignerColonne = (colonne: string, aligne: "gauche" | "centre" | "droite" | null) => {
    const suivants = { ...(affichage.alignements ?? {}) };
    if (aligne) suivants[colonne] = aligne;
    else delete suivants[colonne];
    modifierAffichage({ alignements: suivants });
  };
  const annoncerVerrou = useCallback((verrouille: boolean) => dire(verrouille ? "Écarts au survol verrouillés : la carte suit la souris sans tenir Ctrl. Double Ctrl pour revenir." : "Écarts au survol déverrouillés : tenez Ctrl pour voir une carte."), [dire]);
  const { surSurvol, verrouille: survolVerrouille, basculer: basculerSurvol } = useCarteCtrl(lignesVersion, colonneDe, carteCourante, changerCarte, annoncerVerrou);
  const surActivation = useCallback((p: Position, element: HTMLElement) => {
    // Clic arrivé avant la carte de survol : sa minuterie est annulée, sans quoi la carte compacte remplacerait la carte épinglée.
    window.clearTimeout(minuterie.current);
    if (aEcart(p) || commentees.has(cleAncre(p.cle, p.colonne))) changerCarte({ ...p, element, epinglee: true, saisie: false, clavier: dernierGeste.current === "keydown" });
  }, [lignesVersion, colonneDe, commentees, changerCarte]);

  // Cible posée par le volet, la palette ou la présentation : la cellule est atteinte (lignes masquées réaffichées, groupes ouverts, défilement, pulsation).
  const cibleTraitee = useRef<typeof session.cible>(null);
  useEffect(() => {
    const cible = session.cible;
    if (!cible || cible === cibleTraitee.current || !poignee.current) return;
    if (!lignes.some((l) => l.cle === cible.cle)) {
      const lc = lignesVersion.get(cible.cle);
      if (lc && (filtres.length || filtreLecture || affichage.supprimeesMasquees)) {
        setFiltreLecture(null);
        return modifierAffichage({ filtresLignes: [], ecartsSeuls: false, supprimeesMasquees: false });
      }
      cibleTraitee.current = cible;
      return void dire(`Ligne introuvable dans ${comparaison.tableau} face à ${version.ref.libelle}.`, { ton: "avertissement" });
    }
    cibleTraitee.current = cible;
    poignee.current.atteindre({ cle: cible.cle, colonne: cible.colonne ?? principale.colonnes[0].nom });
  }, [session.cible, lignes]);

  // Réglages demandés par la palette : ouverts sur l'en-tête, la colonne amenée à l'écran d'abord si elle n'y est pas.
  // Niveau du plan des lignes demandé par la palette (comme les boutons 1, 2, 3 de « Affichage »).
  const [niveauDemande, retirerNiveau] = useNiveauDemande();
  useEffect(() => {
    if (niveauDemande === null || !actifs || !poignee.current) return;
    retirerNiveau();
    poignee.current.afficherNiveau(niveauDemande, "lignes");
  }, [niveauDemande, actifs]);
  const [demandee, retirerDemande] = useColonneDemandee();
  const demandeAtteinte = useRef<string | null>(null);
  useEffect(() => {
    if (!demandee || !actifs) return;
    const ancre = racine.current?.querySelector<HTMLElement>(`[data-entete="${CSS.escape(demandee)}"]`);
    if (ancre && ancre.offsetWidth > 0) {
      retirerDemande();
      demandeAtteinte.current = null;
      return setReglages({ colonne: demandee, ancre });
    }
    if (demandeAtteinte.current === demandee) return;
    if (!lignes[0] || !colonneDe.has(demandee)) {
      retirerDemande();
      return void dire(`Réglages de « ${demandee} » non ouverts : colonne absente ou tableau ${comparaison.tableau} sans ligne affichée.`, { ton: "erreur" });
    }
    demandeAtteinte.current = demandee;
    poignee.current?.atteindre({ cle: lignes[0].cle, colonne: demandee });
  });

  // Coche et drapeau du menu : bascules de l'état sur l'ancre telle qu'affichée face à cette version.
  const etatAncre = (cle: string, colonne: string | null) => commentees.get(cleAncre(cle, colonne)) ?? { justifiee: false, acceptee: false, suivie: false };
  const ancreAffichee = (cle: string, colonne: string | null) => ancreDe(chargee, version.ref.id, lignesVersion.get(cle), cle, colonne);
  const elementCellule = (cle: string, colonne: string) => poignee.current?.elementDe({ cle, colonne }) ?? null;
  const elementLigne = (cle: string) => racine.current?.querySelector<HTMLElement>(`[data-numero="${CSS.escape(cle)}"]`) ?? null;
  // Le menu rend le focus à la grille en se fermant : ce qu'il ouvre (carte, réglages) vient ensuite, sans quoi son focus serait repris.
  const apresMenu = (action: () => void) => window.setTimeout(action, duree.rapide * 1000);
  const actionsMenu: ActionsMenu = {
    lectureSeule: session.lectureSeule,
    ecart: (cle, colonne) => lignesVersion.get(cle)?.ecarts[colonneDe.get(colonne) ?? -1] ?? null,
    ignoree: (colonne) => ignorees.has(colonne),
    pivot: (colonne) => comparaison.pivot.includes(colonne),
    colonnesPivot: comparaison.pivot,
    changerPivot: (colonnes) => {
      if (!colonnes.length || colonnes.join("") === comparaison.pivot.join("")) return;
      const manquantes = colonnesSansPendant(chargee, colonnes);
      if (manquantes.length) return dire(`Pivot impossible : « ${manquantes.join(" », « ")} » n'a pas de pendant dans une version comparée.`);
      if (!revue) return;
      const bilan = changerPivot(revue, chargee, colonnes);
      actions.modifierRevue(() => bilan.revue);
      dire(`Pivot : ${colonnes.join(" + ")}. ${bilan.reattaches} commentaire${bilan.reattaches > 1 ? "s" : ""} rattaché${bilan.reattaches > 1 ? "s" : ""} à leur ligne${bilan.orphelins ? `, ${bilan.orphelins} sans ligne correspondante` : ""}. Ctrl+Z pour revenir.`);
    },
    figees: !!affichage.figees?.length,
    commenter: (cle, colonne) => apresMenu(() => (colonne === null ? ouvrir({ cle, colonne: null }, elementLigne(cle), true, true) : ouvrir({ cle, colonne }, elementCellule(cle, colonne), true, true))),
    accepter: (cle, colonne) => {
      const acceptee = etatAncre(cle, colonne).acceptee;
      actions.accepter(ancreAffichee(cle, colonne));
      dire(acceptee ? "Acceptation levée." : "Accepté dans l'état.", { ton: "succes" });
    },
    suivre: (cle, colonne) => {
      const suivie = etatAncre(cle, colonne).suivie;
      actions.marquerSuivi(ancreAffichee(cle, colonne));
      dire(suivie ? "Drapeau « à suivre » retiré." : "Marqué à suivre.", { ton: "succes" });
    },
    etat: etatAncre,
    copier: (texte, message) => void navigator.clipboard.writeText(texte).then(() => dire(message, { ton: "succes" }), (e: unknown) => dire(`Copie refusée par le navigateur : ${e instanceof Error ? e.message : String(e)}`, { ton: "erreur" })),
    historique: (cle, colonne) => apresMenu(() => ouvrir({ cle, colonne }, elementCellule(cle, colonne), true, false)),
    reglages: (colonne) => apresMenu(() => setReglages({ colonne, ancre: racine.current?.querySelector<HTMLElement>(`[data-entete="${CSS.escape(colonne)}"]`) ?? null })),
    ignorer: (colonne, ignorer) => actions.modifierComparaison(comparaison.id, (c) => avecColonneIgnoree(c, colonne, ignorer)),
    figer: (colonne) => modifierAffichage({ figees: colonne === null ? [] : principale.colonnes.slice(0, (colonneDe.get(colonne) ?? 0) + 1).map((c) => c.nom) }),
    carteLigne: (cle) => apresMenu(() => ouvrir({ cle, colonne: null }, elementLigne(cle), true, false)),
    ligneMarquee: (cle) => (lignesVersion.get(cle)?.etat ?? "commune") !== "commune",
    segmentPose: (colonne) => segmentsTableau.poses.includes(colonne),
    ajouterSegment: segmentsTableau.ajouter,
  };
  const surMenu = (cible: CibleMenu, x: number, y: number) => {
    window.clearTimeout(minuterie.current);
    changerCarte(null);
    setMenu({ point: { x, y }, elements: elementsMenu(cible, actionsMenu, poignee.current?.entreesDeTableur(cible) ?? []) });
  };

  // Écart suivant ou précédent (F7, Maj+F7), dans l'ordre du résultat à partir de la cellule active : atteint, puis carte épinglée.
  const ecartVoisin = (pas: 1 | -1) => {
    const affichees = new Set(lignes.map((l) => l.cle));
    const ecarts = version.resultat.ecarts.filter((e) => affichees.has(e.cle));
    if (!ecarts.length) return void dire("Aucun écart dans ce tableau.", { ton: "info" });
    const active = poignee.current?.active();
    const rangLigne = active ? version.resultat.lignes.findIndex((l) => l.cle === active.cle) : -1, rangColonne = active ? colonneDe.get(active.colonne) ?? -1 : -1;
    const ordre = (x: { rang: number; colonne: string }) => x.rang * 10000 + (colonneDe.get(x.colonne) ?? 0) - (rangLigne * 10000 + rangColonne);
    const e = pas === 1 ? ecarts.find((x) => ordre(x) > 0) ?? ecarts[0] : [...ecarts].reverse().find((x) => ordre(x) < 0) ?? ecarts[ecarts.length - 1];
    poignee.current?.atteindre({ cle: e.cle, colonne: e.colonne });
    changerCarte(null);
    setCarteVoulue({ cle: e.cle, colonne: e.colonne, epinglee: true, saisie: false, clavier: true });
  };
  useRaccourci("F7", () => ecartVoisin(1), { actif: actifs });
  useRaccourci("Maj+F7", () => ecartVoisin(-1), { actif: actifs });
  // Ctrl+F : la loupe se déploie, ou son champ reprend le focus.
  useRaccourci("Ctrl+F", () => { if (rechercheOuverte) document.querySelector<HTMLInputElement>('[data-essai="recherche-grille"] input')?.focus(); else setRechercheOuverte(true); }, { actif: actifs, dansLesChamps: true });
  const changerVersion = (pas: 1 | -1) => {
    const v = chargee.versions[rangVersion + pas];
    if (v) actions.choisirVersion(v.ref.id);
  };
  const surTouche = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!(e.target instanceof HTMLElement) || !e.target.classList.contains("te-defilement")) return;
    defilement.current = e.target;
    if (e.altKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
      e.preventDefault();
      return changerVersion(e.key === "ArrowLeft" ? 1 : -1);
    }
    if ((e.key === "c" || e.key === "C") && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && !session.lectureSeule) {
      const p = poignee.current?.active();
      if (!p) return;
      e.preventDefault();
      ouvrir(p, elementCellule(p.cle, p.colonne), true, true);
    }
  };

  if (!revue) return null;
  return (
    <div ref={racine} className="gr" data-essai="grille" data-sans-ajoutees={!couleurs || couleursMasquees.has("ajoutee") || undefined} data-sans-supprimees={!couleurs || couleursMasquees.has("supprimee") || undefined} onKeyDown={surTouche} onScrollCapture={() => { if (carteCourante.current && !carteCourante.current.epinglee) changerCarte(null); }} onFocus={(e) => { if (e.target.classList.contains("te-defilement")) defilement.current = e.target; }}>
      {actifs && (
        <DansEmplacement nom="outils">
          <div className="gr-outils" role="toolbar" aria-label="Outils du tableau">
            <Recherche ouverte={rechercheOuverte} surOuverte={setRechercheOuverte} valeur={recherche} surValeur={setRecherche} resultat={resultat} suivant={() => poignee.current?.recherche.suivant()} precedent={() => poignee.current?.recherche.precedent()} />
            <BoutonIcone icone="cadenas" taille="petit" libelle={survolVerrouille ? "Écarts au survol : verrouillé (sans tenir Ctrl)" : "Écarts au survol : tenir Ctrl"} raccourci="Ctrl Ctrl" actif={survolVerrouille} onClick={basculerSurvol} data-essai="verrou-survol" data-verrouille={survolVerrouille} />
            <CarteBouton icone="oeil" libelle="Affichage" essai="affichage" contenu={() => <CarteAffichage affichage={affichage} modifier={modifierAffichage} filtres={filtres} comptes={comptes} justifiees={justifiees} basculerFiltre={basculerFiltre} couleurs={couleurs} couleursMasquees={couleursMasquees} basculerCouleur={basculerCouleur} filtreLecture={filtreLecture} filtrerCategorie={filtrerCategorie} reperes={reperes} surReperes={setReperes} annotations={annotations} niveaux={niveaux} surNiveau={(n, sens) => poignee.current?.afficherNiveau(n, sens)} vueTriee={!!vueTableur.tri || Object.keys(vueTableur.filtres).length > 0 || Object.keys(vueTableur.regles).length > 0 || filtres.length > 0 || filtreLecture !== null} effacerVue={() => { setFiltreLecture(null); modifierAffichage({ tri: null, filtres: {}, regles: {}, filtresLignes: [], ecartsSeuls: false }); }} />} />
            <CarteSegments colonnes={principale.colonnes} reglages={comparaison.reglages} segments={segments} replies={!!affichage.segmentsReplies} modifier={modifierAffichage} />
            {!session.lectureSeule && <CarteBouton icone="modifier" libelle="Annoter" essai="annoter" contenu={annotations.annoter} />}
          </div>
        </DansEmplacement>
      )}
      {annotations.flottants}
      <BarreFiltres filtres={filtres} filtreLecture={filtreLecture} colonnes={vueTableur} taux={new Set(Object.keys(comparaison.reglages).filter((c) => comparaison.reglages[c].type === "taux"))} retirer={basculerFiltre} retirerLecture={() => setFiltreLecture(null)} retirerColonne={(c) => modifierAffichage(poserTextes(affichage, c, null))} effacer={toutEffacer} />
      <Segments affichage={affichage} modifier={modifierAffichage} lignes={lignes} colonnes={principale.colonnes} reglages={comparaison.reglages} />
      <div className="gr-tableau">
        <TableauExcel ref={poignee} tableau={principale} lignes={lignes} zoom={affichage.zoom} fidele={affichage.fidele} alignements={affichage.alignements} surAlignement={alignerColonne} groupes={affichage.groupes} surGroupes={(groupes) => modifierAffichage({ groupes })} figees={affichage.figees?.length ? affichage.figees : undefined} vue={vueTableur} surVue={surVue} reglages={comparaison.reglages} segments={segmentsTableau} recherche={recherche} surRecherche={setResultat} decor={decor} decorEntete={decorEntete} decorLigne={decorLigne} surSurvol={surSurvol} surActivation={surActivation} surMenu={surMenu} calque={annotations.calque} etat={(e) => actifs && <DansEmplacement nom="pied"><Pied etat={e} toutes={toutes} reduite={e.filtres > 0 || lignes.length < toutes} zoom={affichage.zoom} surZoom={(zoom) => modifierAffichage({ zoom })} alignement={!affichage.fidele && !session.lectureSeule && e.colonneChoisie ? { choisi: affichage.alignements?.[e.colonneChoisie], poser: (aligne) => e.colonneChoisie && alignerColonne(e.colonneChoisie, aligne) } : undefined} /></DansEmplacement>} />
      </div>
      <MiniCarte carte={carte} chargee={chargee} version={version.ref.id} index={index} revue={revue} lectureSeule={session.lectureSeule} onFermer={fermerCarte} onEpingler={() => setCarte((c) => c && (c.epinglee ? c : { ...c, epinglee: true }))} surSaisie={(s) => { saisieEnCours.current = s; }} garderSaisie={() => garder.current()} />
      {reglages && <Reglages colonne={reglages.colonne} ancre={reglages.ancre} chargee={chargee} lectureSeule={session.lectureSeule} retour={defilement} surFermer={() => setReglages((r) => r && { ...r, ancre: null })} />}
      <MenuPoint point={menu?.point ?? null} elements={menu?.elements ?? []} onFermer={() => setMenu(null)} />
    </div>
  );
});
