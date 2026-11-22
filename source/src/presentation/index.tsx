// Mode présentation : en plein écran par-dessus la revue, l'ouverture puis les écarts un à un ; la grille visée reste visible sous un halo, la carte en grand ; tout au clavier.
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { startTransition, useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as EvenementClavier } from "react";
import { useActions, useComparaisons, useParcours, useSession } from "../etat";
import { fondu, useDire, usePreference } from "../ui";
import { Carte, type ProprietesCarte } from "./Carte";
import { Commandes } from "./Commandes";
import { deroule, LECTURES, ORDRES, RETENUS, SORTES, type Choix, type Deroule, type PasEcart } from "./deroule";
import { Halo, type Rect } from "./Halo";
import { ListePas } from "./ListePas";
import { Ouverture } from "./Ouverture";
import { PasSynthese } from "./PasSynthese";
import { Saisie } from "./Saisie";
import "./presentation.css";

/** Délai d'inactivité (pas une durée d'animation, d'où l'absence de jeton de mouvement) : sans mouvement de souris, la barre et le pointeur s'effacent, en ms. */
const REPOS = 2600;
/** Hauteur gardée sous la carte pour la barre, et marge haute, en px. */
const RESERVE_BAS = 96;
const MARGE_HAUT = 32;

type Couche = "liste" | "noir" | "saisie" | null;
type Place = ProprietesCarte["place"];

const estPasEcart = (p: { sorte: string } | undefined): p is PasEcart => p?.sorte === "ecart" || p?.sorte === "ligne";
// Une frappe dans un champ, sur un choix ou sur un bouton (Espace, Entrée) leur revient.
const pourUnControle = (evenement: KeyboardEvent): boolean => evenement.target instanceof HTMLElement && (evenement.target.matches("input, textarea, select, [role='radio'], [role='switch'], [role='option'], [role='menuitem'], [role='menuitemcheckbox']") || ((evenement.key === " " || evenement.key === "Enter") && evenement.target.matches("button")));

/** Mode présentation, en plein écran par-dessus la revue ; affiché quand `Session.presentation` est vrai. Sans propriété. */
export function Presentation() {
  const session = useSession();
  const actions = useActions();
  const chargees = useComparaisons();
  const dire = useDire();
  const { revue, lectureSeule } = session;
  // Choix des écarts retenu ; jamais choisi : les commentés s'il y en a, sinon les significatifs.
  const [retenusVoulus, setRetenus] = usePreference("presentation.retenus", "");
  // Lignes et lectures : valeurs séparées par des virgules, vide : toutes.
  const [lignesVoulues, setLignes] = usePreference("presentation.lignes", "");
  const [lecturesVoulues, setLectures] = usePreference("presentation.lectures", "");
  const [ordreVoulu, setOrdre] = usePreference("presentation.ordre", "ligne");
  const [pagesVoulues, setPages] = usePreference("presentation.pages", true);
  // Seules les pages de synthèse garnies entrent dans le déroulé : une page sans widget n'est jamais montrée.
  const pagesGarnies = !!revue?.pages.some((p) => p.widgets.length > 0);
  const avecPages = pagesVoulues && pagesGarnies;
  // La version comparée affichée au lancement fixe le déroulé, même si la présentation change d'onglet.
  const [version] = useState(session.version);
  const choisi = RETENUS.find((r) => r === retenusVoulus) ?? null;
  const plan = useMemo((): (Deroule & { choix: Choix }) | null => {
    if (!revue) return null;
    const choix: Choix = { retenus: choisi ?? "commentes", lignes: SORTES.filter((s) => lignesVoulues.split(",").includes(s)), lectures: LECTURES.filter((l) => lecturesVoulues.split(",").includes(l)), ordre: ORDRES.find((o) => o === ordreVoulu) ?? "ligne" };
    const premier = deroule(revue, chargees, version, choix, avecPages);
    if (choisi || premier.comptes.retenus.commentes) return { ...premier, choix };
    const repli: Choix = { ...choix, retenus: "significatifs" };
    return { ...deroule(revue, chargees, version, repli, avecPages), choix: repli };
  }, [revue, chargees, version, choisi, lignesVoulues, lecturesVoulues, ordreVoulu, avecPages]);
  // Seul le choix touché devient une préférence : le repli « commentés → significatifs » n'est jamais retenu pour l'utilisateur.
  const choisir = (c: Partial<Choix>) => {
    if (c.retenus) setRetenus(c.retenus);
    if (c.lignes) setLignes(c.lignes.join(","));
    if (c.lectures) setLectures(c.lectures.join(","));
    if (c.ordre) setOrdre(c.ordre);
  };
  const pas = plan?.pas ?? [];
  const [courant, setCourant] = useState("ouverture");
  const dernierRang = useRef(0);
  const trouve = pas.findIndex((p) => p.id === courant);
  // Pas disparu (choix des écarts changé) : on reste au même rang.
  const rang = trouve >= 0 ? trouve : Math.min(dernierRang.current, pas.length - 1);
  dernierRang.current = rang;
  const actuel = pas[rang];
  const [sens, setSens] = useState(1);
  const [couche, setCouche] = useState<Couche>(null);
  const [pointeur, setPointeur] = useState(false);
  const [place, setPlace] = useState<Place>("bas");
  const [bouge, setBouge] = useState(true);
  const [surBarre, setSurBarre] = useState(false);
  const [pleinEcran, setPleinEcran] = useState(!!document.fullscreenElement);
  const racine = useRef<HTMLDivElement>(null);

  const aller = useCallback((cible: number) => {
    const borne = Math.max(0, Math.min(pas.length - 1, cible));
    if (!pas[borne]) return;
    setSens(borne >= rang ? 1 : -1);
    setCourant(pas[borne].id);
    setCouche((c) => (c === "noir" ? c : null));
  }, [pas, rang]);

  // Plein écran de la page entière : messages, menus et infobulles restent visibles en séance ; un refus est dit.
  const basculerPleinEcran = useCallback(() => {
    const demande = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
    demande.catch((e: unknown) => dire(`Plein écran refusé par le navigateur : ${e instanceof Error ? e.message : String(e)}`, { ton: "erreur" }));
  }, [dire]);

  // La présentation couvre l'écran de revue et son encart d'incident : un enregistrement refusé pendant la séance (Ctrl+S) est dit par un message, l'encart et ses replis attendent la sortie.
  const { incident } = useParcours();
  const incidentConnu = useRef(incident);
  useEffect(() => {
    if (incident && incident !== incidentConnu.current) dire(`${incident.titre}\u00a0: ${incident.message} L'encart et ses replis vous attendent sur l'écran de revue.`, { ton: "avertissement" });
    incidentConnu.current = incident;
  }, [incident]);

  // Chaque pas d'écart vise sa cellule : la grille change d'onglet ou de version au besoin, défile et la met en lumière.
  const sessionCourante = useRef(session);
  sessionCourante.current = session;
  // Le pas (carte, rang) est peint d'abord : la grille n'est sollicitée qu'à l'image suivante, en transition non urgente ; un pas déjà quitté n'est pas visé.
  // Onglet ou version d'abord, la cellule une fois la grille passée au bon tableau : une grille encore sur l'ancien tableau ne reçoit jamais la cible.
  useEffect(() => {
    if (!estPasEcart(actuel)) return;
    const bonTableau = session.comparaison === actuel.comparaison && session.version === actuel.version;
    const image = requestAnimationFrame(() => startTransition(() => (bonTableau ? actions.viser({ cle: actuel.cle, colonne: actuel.colonne }) : actions.afficher(actuel.comparaison, actuel.version))));
    return () => cancelAnimationFrame(image);
  }, [actuel?.id, session.comparaison, session.version]);

  // La carte se place sous la cellule si elle y tient, sinon au-dessus, sinon sur le côté opposé à la cellule ; elle garde sa place tant qu'elle y tient.
  const hauteurLarge = useRef(0);
  const surCible = useCallback((rect: Rect | null) => {
    const carte = racine.current?.querySelector<HTMLElement>(".pr-carte");
    if (!rect || !carte) return;
    if (carte.dataset.place === "bas" || carte.dataset.place === "haut") hauteurLarge.current = carte.offsetHeight;
    const hauteur = hauteurLarge.current + 24;
    const dessous = window.innerHeight - RESERVE_BAS - (rect.y + rect.hauteur) >= hauteur;
    const dessus = rect.y - MARGE_HAUT >= hauteur;
    const large = rect.largeur > window.innerWidth / 2;
    setPlace((p) => (p === "bas" && dessous ? "bas" : p === "haut" && dessus ? "haut" : dessous ? "bas" : dessus ? "haut" : large ? (rect.y > window.innerHeight / 2 ? "haut" : "bas") : rect.x + rect.largeur / 2 > window.innerWidth / 2 ? "gauche" : "droite"));
  }, []);

  // Clavier de la présentation ; l'état le plus récent est lu par une référence.
  const clavier = useRef({ aller, rang, couche, actuel, lectureSeule, basculerPleinEcran });
  clavier.current = { aller, rang, couche, actuel, lectureSeule, basculerPleinEcran };
  useEffect(() => {
    const appui = (evenement: KeyboardEvent) => {
      const c = clavier.current;
      if (evenement.ctrlKey || evenement.metaKey || evenement.altKey || evenement.defaultPrevented) return;
      if (c.couche === "liste" || c.couche === "saisie" || pourUnControle(evenement)) return;
      // Une couche ouverte par-dessus (menu, infobulle) prend Échap d'abord.
      if (evenement.key === "Escape" && document.querySelector("[role='menu']")) return;
      const touche = evenement.key.toLowerCase();
      if (c.couche === "noir") {
        if (["b", "escape", ".", " ", "arrowright", "arrowleft"].includes(touche)) setCouche(null);
      } else if (touche === "arrowright" || touche === " " || touche === "pagedown") c.aller(c.rang + 1);
      else if (touche === "arrowleft" || touche === "pageup") c.aller(c.rang - 1);
      else if (touche === "home") c.aller(0);
      else if (touche === "end") c.aller(Number.MAX_SAFE_INTEGER);
      else if (touche === "g") setCouche("liste");
      else if (touche === "b" || touche === ".") setCouche("noir");
      else if (touche === "f") c.basculerPleinEcran();
      else if (touche === "c" && !c.lectureSeule && estPasEcart(c.actuel)) setCouche("saisie");
      // A accepte le pas dans l'état (justifié sans texte), S le marque à suivre : un second appui défait.
      else if ((touche === "a" || touche === "s") && !c.lectureSeule && estPasEcart(c.actuel)) {
        const p = c.actuel;
        const ancre = { comparaison: p.comparaison, cle: p.cle, colonne: p.colonne, version: p.version, avant: p.ecart?.avant ?? null, apres: p.ecart?.apres ?? null, ecart: p.ecart?.libelle ?? null };
        if (touche === "a") actions.accepter(ancre);
        else actions.marquerSuivi(ancre);
      }
      else if (touche === "l") { if (!evenement.repeat) setPointeur(true); }
      else if (touche === "escape") actions.presenter(false);
      else return;
      evenement.preventDefault();
    };
    const relache = (evenement: KeyboardEvent) => { if (evenement.key.toLowerCase() === "l") setPointeur(false); };
    window.addEventListener("keydown", appui);
    window.addEventListener("keyup", relache);
    return () => {
      window.removeEventListener("keydown", appui);
      window.removeEventListener("keyup", relache);
    };
  }, []);

  // Barre et curseur s'effacent sans mouvement de souris ; plein écran suivi ; focus pris à l'ouverture ; à la sortie, plein écran quitté, onglet, version et vue d'avant rendus à l'écran de revue.
  useEffect(() => {
    const { comparaison, version: versionAvant, vue } = sessionCourante.current;
    let minuterie = window.setTimeout(() => setBouge(false), REPOS);
    const mouvement = () => {
      setBouge(true);
      window.clearTimeout(minuterie);
      minuterie = window.setTimeout(() => setBouge(false), REPOS);
    };
    const ecran = () => setPleinEcran(!!document.fullscreenElement);
    window.addEventListener("pointermove", mouvement);
    document.addEventListener("fullscreenchange", ecran);
    racine.current?.focus();
    return () => {
      window.clearTimeout(minuterie);
      window.removeEventListener("pointermove", mouvement);
      document.removeEventListener("fullscreenchange", ecran);
      if (document.fullscreenElement) document.exitFullscreen().catch((e: unknown) => dire(`Sortie du plein écran refusée\u00a0: ${e instanceof Error ? e.message : String(e)}`, { ton: "erreur" }));
      if (comparaison) actions.afficher(comparaison, versionAvant ?? undefined);
      actions.choisirVue(vue);
    };
  }, []);

  // Piège du focus : Tab tourne dans la présentation.
  const pieger = (evenement: EvenementClavier<HTMLDivElement>) => {
    if (evenement.key !== "Tab" || !racine.current) return;
    const focalisables = [...racine.current.querySelectorAll<HTMLElement>("button:not(:disabled), input, textarea, [tabindex='0']")];
    if (!focalisables.length) return;
    const premier = focalisables[0], dernier = focalisables[focalisables.length - 1];
    if (evenement.shiftKey && (document.activeElement === premier || document.activeElement === racine.current)) { evenement.preventDefault(); dernier.focus(); }
    else if (!evenement.shiftKey && document.activeElement === dernier) { evenement.preventDefault(); premier.focus(); }
  };

  if (!revue || !plan || !actuel) return null;
  const total = pas.length - 1;
  const libelleVersion = revue.versions.find((v) => v.id === version)?.libelle ?? revue.versions[0]?.libelle ?? "";
  return (
    <motion.div ref={racine} className={`pr${bouge || couche ? "" : " pr-repos"}`} role="dialog" aria-modal="true" aria-label={`Présentation de «\u00a0${revue.titre}\u00a0»`} tabIndex={-1} onKeyDown={pieger} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={fondu} data-essai="presentation" data-pas={actuel.id} data-rang={rang}>
      <Halo cible={estPasEcart(actuel) ? { cle: actuel.cle, colonne: actuel.colonne } : null} pointeur={pointeur} surCible={surCible} />
      <LayoutGroup>
        {actuel.sorte === "ouverture" && (
          <div className="pr-scene">
            <Ouverture revue={revue} deroule={plan} choix={plan.choix} choisir={choisir} avecPages={avecPages} choisirPages={setPages} pagesGarnies={pagesGarnies} libelleVersion={libelleVersion} />
          </div>
        )}
        {actuel.sorte === "synthese" && <div className="pr-scene"><PasSynthese page={actuel.page} nom={actuel.nom} /></div>}
        {estPasEcart(actuel) && <Carte pas={actuel} rang={rang} total={total} sens={sens} principal={revue.principal.libelle} place={place} lectureSeule={lectureSeule} saisie={couche === "saisie" ? <Saisie key={actuel.id} pas={actuel} fermer={() => { setCouche(null); racine.current?.focus(); }} /> : null} />}
      </LayoutGroup>
      <Commandes visible={bouge || surBarre || couche === "liste"} rang={rang} total={total} pleinEcran={pleinEcran} peutCommenter={!lectureSeule && estPasEcart(actuel)} avecPages={pagesGarnies ? avecPages : null} choix={plan.choix} comptes={plan.comptes} precedent={() => aller(rang - 1)} suivant={() => aller(rang + 1)} liste={() => setCouche("liste")} commenter={() => setCouche("saisie")} noir={() => setCouche("noir")} basculerPleinEcran={basculerPleinEcran} quitter={() => actions.presenter(false)} choisir={choisir} choisirPages={setPages} survol={setSurBarre} />
      <AnimatePresence>{couche === "liste" && <ListePas key="liste" pas={pas} courant={rang} aller={aller} fermer={() => { setCouche(null); racine.current?.focus(); }} />}</AnimatePresence>
      <AnimatePresence>{couche === "noir" && <motion.div key="noir" className="pr-noir" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={fondu} onClick={() => setCouche(null)} data-essai="ecran-noir" />}</AnimatePresence>
    </motion.div>
  );
}
