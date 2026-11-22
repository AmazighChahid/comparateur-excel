// Volet des écarts : fermé, un rail de 40 px (jauge, écarts à justifier ; filtres rapides au survol) ; ouvert, il glisse par-dessus le tableau, ou prend sa place à côté quand la punaise l'ancre. Non ancré, Échap, un clic dans le tableau ou la visée d'un écart le referment. J et K parcourent les écarts, la grille suit ; V l'ouvre ou le ferme.
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { avancement, useActions, useComparaison, useSession, type Avancement, type Cible } from "../etat";
import { apparition, BoutonIcone, Champ, Infobulle, Separateur, transitionImmediate, transitionSouple, usePreference, useMouvementReduit, useRaccourci } from "../ui";
import { useAnnonceAnnulable } from "./annulation";
import { Entete } from "./Entete";
import { Liste } from "./Liste";
import { Lot } from "./Lot";
import { compter, elementsDe, FILTRES_VIDES, filtrer, groupesDe, ranger, type Element, type Filtres, type Groupement, type Tri } from "./modele";
import { Actifs, Filtrer } from "./Outils";
import { memesFiltres, RAPIDES } from "./reperes";
import "./volet.css";

/** Largeur du rail, en px : `.vl-rail` dans volet.css. */
const RAIL = 40;
const VIDE: Avancement = { significatifs: 0, justifies: 0, aSuivre: 0, aJustifier: 0 };
const estGroupement = (g: string): g is Groupement => g === "aucun" || g === "colonne" || g === "ligne" || g === "statut";
const estTri = (t: string): t is Tri => t === "tableau" || t === "absolu" || t === "relatif";

// Repli de tous les groupes demandé hors du volet (palette) : la fonction du volet monté, posée à chaque rendu.
let replierTous: ((replier: boolean) => void) | null = null;

/** Replie ou déplie tous les groupes du volet des écarts (palette de commandes) ; volet absent (vue Synthèse, accueil) : erreur levée. */
export function replierGroupes(replier: boolean): void {
  if (!replierTous) throw new Error("Volet des écarts absent : aucun groupe à replier ou déplier.");
  replierTous(replier);
}

/** Volet des écarts de la comparaison affichée ; lit et modifie la revue par les crochets de `etat`. Sans propriété. La coque ne le monte qu'en vue Tableau ; il occupe dans le flux 40 px, ou sa largeur quand il est ancré. */
export function Volet() {
  const chargee = useComparaison();
  const session = useSession();
  const actions = useActions();
  const reduit = useMouvementReduit();
  const [ouvert, setOuvert] = usePreference("revue.volet.ouvert", false);
  const [ancre, setAncre] = usePreference("volet.ancre", false);
  const [largeur, setLargeur] = usePreference("revue.volet.largeur", 360);
  const [groupement, setGroupement] = usePreference("revue.volet.groupement", "aucun");
  const [tri, setTri] = usePreference("revue.volet.tri", "tableau");
  const [glisse, setGlisse] = useState(false);
  const [recherche, setRecherche] = useState(false);
  const [auClavier, setAuClavier] = useState(false);
  const [filtres, setFiltres] = useState<Filtres>(FILTRES_VIDES);
  // Groupes repliés, retenus d'une session à l'autre (identifiants en JSON).
  const [repliesTexte, setRepliesTexte] = usePreference("revue.volet.replies", "[]");
  const [courant, setCourant] = useState<string | null>(null);
  const [deplie, setDeplie] = useState<string | null>(null);
  const [selection, setSelection] = useState<ReadonlySet<string>>(new Set());
  const [focus, setFocus] = useState(0);
  const [pulsation, setPulsation] = useState<{ id: string; n: number } | null>(null);
  const viseIci = useRef<Cible | null>(null);
  const aside = useRef<HTMLElement>(null);
  // Élément qui avait le focus avant l'ouverture (le tableau, sur sa cellule active) : il le reprend à la fermeture.
  const retour = useRef<HTMLElement | null>(null);
  const annoncer = useAnnonceAnnulable();

  const comparee = chargee?.versions.find((v) => v.ref.id === session.version) ?? chargee?.versions[0];
  const version = comparee?.ref.id ?? null;
  const elements = useMemo(() => (chargee && version && session.revue ? elementsDe(chargee, version, session.revue) : []), [chargee, version, session.revue]);
  const mesure = useMemo(() => (chargee && version && session.revue ? avancement(session.revue, chargee, version) : VIDE), [chargee, version, session.revue]);
  // Compteurs des statuts (puces, rail, « à justifier ») : la jauge plus les commentaires de lignes communes, que les filtres de statut listent aussi ; la jauge, elle, ne mesure que les écarts.
  const statuts = useMemo<Avancement>(() => {
    const lignes = elements.filter((e) => e.sorte === "ligne");
    return { ...mesure, justifies: mesure.justifies + lignes.filter((e) => e.statut === "justifie").length, aJustifier: mesure.aJustifier + lignes.filter((e) => e.statut === "aJustifier").length, aSuivre: mesure.aSuivre + lignes.filter((e) => e.suivi).length };
  }, [mesure, elements]);
  const groupementVu = estGroupement(groupement) ? groupement : "aucun";
  const triVu = estTri(tri) ? tri : "tableau";
  const colonnes = useMemo(() => chargee?.principale.colonnes.map((c) => c.nom) ?? [], [chargee]);
  const replies = useMemo<ReadonlySet<string>>(() => { const lu: unknown = JSON.parse(repliesTexte); return new Set(Array.isArray(lu) ? lu.filter((x): x is string => typeof x === "string") : []); }, [repliesTexte]);
  const poserReplies = (s: Iterable<string>) => setRepliesTexte(JSON.stringify([...s]));
  const groupes = useMemo(() => groupesDe(filtrer(elements, filtres), groupementVu, colonnes), [elements, filtres, groupementVu, colonnes]);
  const toutReplie = groupes.length > 0 && groupes.every((g) => replies.has(g));
  const tousGroupes = (replier: boolean) => poserReplies(replier ? new Set([...replies, ...groupes]) : [...replies].filter((g) => !groupes.includes(g)));
  useEffect(() => {
    replierTous = tousGroupes;
    return () => { replierTous = null; };
  });
  const replierGroupe = (id: string, replie?: boolean) => {
    const s = new Set(replies);
    if (replie ?? !s.has(id)) s.add(id);
    else s.delete(id);
    poserReplies(s);
  };
  const rangees = useMemo(() => ranger(filtrer(elements, filtres), groupementVu, triVu, replies, colonnes), [elements, filtres, groupementVu, triVu, replies, colonnes]);
  const ordonnes = useMemo(() => rangees.flatMap((r) => (r.sorte === "element" ? [r.element] : [])), [rangees]);
  const parId = useMemo(() => new Map(elements.map((e) => [e.id, e])), [elements]);
  const comptes = useMemo(() => compter(elements, filtres), [elements, filtres]);
  // Colonnes choisies par l'utilisateur pour la seconde ligne des éléments, et leurs valeurs par clé de ligne (principale, sinon comparée pour une ligne supprimée).
  const colonnesVolet = useMemo(() => (chargee?.comparaison.affichage.colonnesVolet ?? []).filter((n) => colonnes.includes(n)), [chargee, colonnes]);
  const valeursParCle = useMemo(() => {
    const table = new Map<string, string[]>();
    if (!chargee || !comparee || !colonnesVolet.length) return table;
    const rangs = colonnesVolet.map((n) => chargee.principale.colonnes.findIndex((c) => c.nom === n));
    for (const l of comparee.resultat.lignes) table.set(l.cle, rangs.map((i) => (l.principale !== null ? chargee.principale.lignes[l.principale]?.cellules[i]?.texte : l.avant[i]?.texte) ?? ""));
    return table;
  }, [chargee, comparee, colonnesVolet]);
  const extras = (e: Element) => (e.cle === null ? [] : valeursParCle.get(e.cle) ?? []);
  const basculerColonneVolet = (nom: string) => {
    if (!chargee) return;
    const choisies = colonnesVolet.includes(nom) ? colonnesVolet.filter((n) => n !== nom) : colonnes.filter((n) => n === nom || colonnesVolet.includes(n));
    actions.modifierComparaison(chargee.comparaison.id, (c) => ({ ...c, affichage: { ...c.affichage, colonnesVolet: choisies } }));
  };
  const flottant = ouvert && !ancre;

  // Une autre comparaison ou une autre version : dépli et sélection oubliés ; les colonnes filtrées n'existent plus ailleurs.
  const vue = `${chargee?.comparaison.id}|${version}`;
  useEffect(() => {
    setDeplie(null);
    setSelection(new Set());
    setFiltres((f) => ({ ...f, colonnes: [] }));
  }, [vue]);

  // Volet fermé : l'écart déplié se replie, sans quoi Échap le replierait à la réouverture sans rien montrer.
  useEffect(() => {
    if (!ouvert) setDeplie(null);
  }, [ouvert]);

  const ouvrir = (clavier: boolean) => {
    const actif = document.activeElement;
    retour.current = actif instanceof HTMLElement && actif !== document.body && !aside.current?.contains(actif) ? actif : null;
    setAuClavier(clavier);
    setOuvert(true);
  };
  /** Ferme le volet ; si le focus y était, il revient à l'élément qui l'avait avant l'ouverture, sinon au tableau : les flèches reprennent la cellule active. */
  const fermer = () => {
    setOuvert(false);
    if (!aside.current?.contains(document.activeElement)) return;
    const cible = retour.current?.isConnected ? retour.current : document.querySelector<HTMLElement>('[data-essai="grille"] [role="grid"]');
    cible?.focus({ preventScroll: true });
  };

  /** Va à un élément : il devient courant, la grille vise sa cellule (ou sa ligne) ; par-dessus le tableau, le volet se retire pour la laisser voir. */
  const aller = (e: Element, avecFocus: boolean) => {
    setCourant(e.id);
    if (avecFocus) setFocus((n) => n + 1);
    if (e.cle === null) return;
    viseIci.current = { cle: e.cle, colonne: e.colonne };
    // Le volet reste ouvert, même par-dessus le tableau : un double clic doit pouvoir suivre pour ouvrir le détail ; Échap ou un clic dans le tableau le referme.
    actions.viser(viseIci.current);
  };

  // Cellule visée depuis la grille : l'écart se place dans le volet et se surligne.
  useEffect(() => {
    const cible = session.cible;
    if (!cible || (viseIci.current?.cle === cible.cle && viseIci.current.colonne === cible.colonne)) return;
    viseIci.current = null;
    const trouve = elements.find((e) => e.cle === cible.cle && e.colonne === cible.colonne);
    if (!trouve) return;
    setCourant(trouve.id);
    setPulsation((p) => ({ id: trouve.id, n: (p?.n ?? 0) + 1 }));
  }, [session.cible]);

  // Par-dessus le tableau : un clic dans le tableau referme le volet.
  useEffect(() => {
    if (!flottant) return;
    const surAppui = (evenement: PointerEvent) => {
      if (evenement.target instanceof Element && evenement.target.closest('[data-essai="grille"]')) setOuvert(false);
    };
    document.addEventListener("pointerdown", surAppui);
    return () => document.removeEventListener("pointerdown", surAppui);
  }, [flottant]);

  const voisin = (pas: 1 | -1) => {
    if (!ordonnes.length) return;
    const rang = ordonnes.findIndex((e) => e.id === courant);
    aller(ordonnes[rang < 0 ? (pas > 0 ? 0 : ordonnes.length - 1) : Math.min(ordonnes.length - 1, Math.max(0, rang + pas))], ouvert && ancre);
  };
  // Raccourcis du volet en vue Tableau seulement (la coque ne le monte pas ailleurs, mais rien n'est supposé).
  const clavierActif = !session.presentation && !session.palette && session.vue === "tableau";
  useRaccourci("J", () => voisin(1), { actif: clavierActif });
  useRaccourci("K", () => voisin(-1), { actif: clavierActif });
  useRaccourci("V", () => (ouvert ? fermer() : ouvrir(true)), { actif: clavierActif });
  // Échap referme le volet posé par-dessus, sauf si une couche (menu, carte, fenêtre) est ouverte : elle prend Échap pour elle.
  useRaccourci("Échap", () => { if (!document.querySelector("[data-floating-ui-portal] > *")) fermer(); }, { actif: clavierActif && flottant });

  const filtreRapide = (filtresRapides: Filtres) => {
    setFiltres((f) => (memesFiltres(f, filtresRapides) ? FILTRES_VIDES : filtresRapides));
    ouvrir(false);
  };
  const filtresPoses = filtres.statuts.length + filtres.lectures.length + filtres.colonnes.length + filtres.causes.length + (filtres.significatifs ? 1 : 0);
  const mouvement = glisse || reduit ? transitionImmediate : transitionSouple;
  return (
    <motion.aside ref={aside} className={`vl${flottant ? " flottant" : ""}`} aria-label="Volet des écarts" data-essai="volet" data-replie={!ouvert} data-ancre={ancre} initial={false} animate={{ width: ouvert && ancre ? largeur : RAIL }} transition={mouvement}>
      <LayoutGroup id="volet">
        <AnimatePresence initial={false}>
          {!ouvert ? (
            <motion.div key="rail" className="vl-rail" variants={apparition} initial="cache" animate="visible" exit="sortie" data-essai="rail-volet" onClick={(evenement) => { if (!(evenement.target instanceof Element && evenement.target.closest(".vl-rapides"))) ouvrir(false); }}>
              <Infobulle contenu={`Ouvrir le volet des écarts : ${mesure.justifies} écarts significatifs justifiés sur ${mesure.significatifs} (commentaires de ligne non comptés)`} raccourci="V" placement="right">
                <button type="button" className="vl-rail-ouvrir" aria-label={`Ouvrir le volet des écarts : ${statuts.aJustifier} à justifier`} data-essai="deplier-volet">
                  <motion.span layoutId="vl-a-justifier" className="vl-rail-nombre chiffres" transition={transitionSouple} data-essai="rail-a-justifier">{statuts.aJustifier}</motion.span>
                  <span className="vl-rail-libelle" aria-hidden="true">à justifier</span>
                </button>
              </Infobulle>
              <span className="vl-rapides">
                {RAPIDES.map((r) => <BoutonIcone key={r.id} icone={r.icone} taille="petit" libelle={r.libelle} placementInfobulle="right" actif={memesFiltres(filtres, r.filtres)} onClick={() => filtreRapide(r.filtres)} data-essai={`rapide-${r.id}`} />)}
              </span>
            </motion.div>
          ) : (
            <motion.div key="panneau" className={`vl-panneau${flottant ? " flottant" : ""}`} style={{ width: largeur }} initial={{ x: -24, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -24, opacity: 0 }} transition={mouvement}>
              <div className="vl-panneau-contenu" style={{ width: largeur }}>
                <Entete chargee={chargee} version={version} mesure={mesure} aJustifier={statuts.aJustifier} ancre={ancre} onAncre={() => setAncre(!ancre)} onFermer={fermer} recherche={recherche} onRecherche={() => setRecherche(!recherche)} filtresPoses={filtresPoses} colonnesVolet={chargee && !session.lectureSeule ? { toutes: colonnes, choisies: colonnesVolet, basculer: basculerColonneVolet } : null} groupes={groupementVu === "aucun" ? null : { toutReplie, basculer: () => tousGroupes(!toutReplie) }} filtrer={chargee && version && elements.length > 0 ? <Filtrer chargee={chargee} elements={elements} mesure={statuts} comptes={comptes} filtres={filtres} onFiltres={setFiltres} groupement={groupementVu} onGroupement={setGroupement} tri={triVu} onTri={setTri} /> : null} />
                <AnimatePresence initial={false}>
                  {recherche && (
                    <motion.div key="recherche" className="vl-recherche" variants={apparition} initial="cache" animate="visible" exit="sortie">
                      <Champ type="recherche" libelle="Chercher dans les écarts" libelleMasque icone="recherche" autoFocus valeur={filtres.texte} onChange={(texte) => setFiltres({ ...filtres, texte })} placeholder="Ligne, colonne, valeur, commentaire" />
                    </motion.div>
                  )}
                </AnimatePresence>
                {elements.length > 0 && <Actifs elements={elements} comptes={comptes} filtres={filtres} onFiltres={setFiltres} affiches={ordonnes.length} />}
                <Liste chargee={chargee} version={version} elements={elements} rangees={rangees} vue={`${vue}|${JSON.stringify(filtres)}|${groupementVu}|${triVu}`} courant={courant} deplie={deplie} selection={selection} focus={focus} pulsation={pulsation} filtresActifs={!memesFiltres(filtres, FILTRES_VIDES)} clavierActif={clavierActif} ancre={ancre} focusAuMontage={auClavier} onAller={aller} onDeplier={setDeplie} onSelection={setSelection} onCourant={setCourant} onReplierGroupe={replierGroupe} onTousGroupes={tousGroupes} onEffacerFiltres={() => setFiltres(FILTRES_VIDES)} groupement={groupementVu} extras={extras} />
                <AnimatePresence>{chargee && version && selection.size > 0 && <Lot key="lot" chargee={chargee} version={version} elements={[...selection].flatMap((id) => parId.get(id) ?? [])} onVider={() => setSelection(new Set())} annoncer={annoncer} />}</AnimatePresence>
              </div>
              <Separateur valeur={largeur} onChange={setLargeur} min={300} max={640} libelle="Largeur du volet des écarts" onGlisse={setGlisse} />
            </motion.div>
          )}
        </AnimatePresence>
      </LayoutGroup>
    </motion.aside>
  );
}
