// Tableau façon Excel : un TableauLu avec sa mise en forme et les fonctions de lecture d'un tableur ; la revue s'y superpose par décor, calque et menus.
import { defaultRangeExtractor, useVirtualizer } from "@tanstack/react-virtual";
import { forwardRef, useCallback, useDeferredValue, useEffect, useId, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type SetStateAction, type UIEvent } from "react";
import { delai, duree, MenuPoint, useHabillage, useMouvementReduit, usePreference } from "../../ui";
import { BarreEtat } from "./BarreEtat";
import type { EntreeTableur, LigneAffichee, PoigneeTableau, Position, ProprietesTableau, Rectangle } from "./contrat";
import { Filtre } from "./Filtre";
import { Haut } from "./Haut";
import { Ligne } from "./Ligne";
import { rechercher, valeursDistinctes } from "./modele";
import { alignementColonne, type Palette } from "./rendu";
import { plageDe, positionsDe, statistiques, type Selection } from "./selection";
import "./tableau.css";
import { useActions } from "./useActions";
import { useModele } from "./useModele";
import { lireDeplie, TexteEntier, type Deplie } from "./TexteEntier";
import { arbreDates, ordonner, textesQuiPassent } from "./valeurs";
import { PAR_REGLE, useVue } from "./vue";

/** Au-delà de ce nombre de colonnes visibles, les colonnes aussi sont virtualisées. */
const SEUIL_COLONNES = 40;

export const TableauExcel = forwardRef<PoigneeTableau, ProprietesTableau>(function TableauExcel(p, ref) {
  const { tableau, recherche = "" } = p;
  const id = useId();
  const racine = useRef<HTMLDivElement>(null);
  const defilement = useRef<HTMLDivElement>(null);
  const reduit = useMouvementReduit();
  const habillage = useHabillage();

  // Vue (tri, filtres, règles, colonnes masquées) de l'appelant ou de la session ; largeurs et sélection de la session ; repères d'Excel en préférence.
  const { tri, filtres, regles, masquees, setTri, setFiltres, setRegle, setMasquees, reinitialiser } = useVue(p.vue, p.surVue);
  const [largeurs, setLargeurs] = useState<Record<string, number>>({});
  const [reperes, poserReperes] = usePreference("grille.reperes", false);
  const setReperes = (a: SetStateAction<boolean>) => poserReperes(typeof a === "function" ? a(reperes) : a);
  const [selection, setSelection] = useState<Selection | null>(null);
  // Fenêtre de filtre : `ancre` null pendant sa sortie animée.
  const [filtreOuvert, setFiltreOuvert] = useState<{ colonne: string; ancre: HTMLElement | null } | null>(null);
  const [anime, setAnime] = useState(false);
  const [ombre, setOmbre] = useState({ haut: false, gauche: false });
  const [pulsation, setPulsation] = useState<{ position: Position; n: number } | null>(null);
  const [rangRecherche, setRangRecherche] = useState(0);
  const [retenue, setRetenue] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ point: { x: number; y: number }; entrees: EntreeTableur[] } | null>(null);

  // Entrées lourdes du modèle prises au rendu différé : en-têtes, barre et boutons répondent au rendu urgent (moins de 100 ms), les cellules suivent dès qu'elles sont calculées.
  const voulu = useMemo(() => ({ lignes: p.lignes, zoom: p.zoom, fidele: p.fidele, groupes: p.groupes, figees: p.figees, tri, filtres, regles, masquees }), [p.lignes, p.zoom, p.fidele, p.groupes, p.figees, tri, filtres, regles, masquees]);
  const differe = useDeferredValue(voulu);
  const { lignes, zoom, fidele, groupes } = differe;

  // Autre tableau : la session repart de zéro ; mêmes lignes ou groupes changés par l'appelant : les lignes glissent.
  const identite = `${tableau.classeur}|${tableau.nom}`;
  const [suivi, setSuivi] = useState({ identite, groupes, lignes, recherche });
  if (suivi.identite !== identite || suivi.groupes !== groupes || suivi.lignes !== lignes || suivi.recherche !== recherche) {
    setSuivi({ identite, groupes, lignes, recherche });
    if (suivi.identite !== identite) {
      reinitialiser();
      setLargeurs({});
      setSelection(null);
    } else if (suivi.recherche === recherche) setAnime(true);
    if (suivi.recherche !== recherche) setRangRecherche(0);
  }

  const session = useMemo(() => ({ tri: differe.tri, filtres: differe.filtres, regles: differe.regles, largeurs, masquees: differe.masquees, reperes }), [differe, largeurs, reperes]);
  const m = useModele(tableau, lignes, zoom, groupes, differe.figees, session, !fidele);
  const { colonnes, ordre, dispo: dispoBrute, debuts, hauteurs, hauteurHaut, rangs } = m;
  // Alignement de chaque colonne dans la vue lisible : choix de l'utilisateur, sinon selon le contenu (centré pour les nombres et les textes courts).
  const cleAlignements = JSON.stringify(p.alignements ?? {});
  const dispo = useMemo(() => ({ ...dispoBrute, alignements: colonnes.map((c, j) => p.alignements?.[c.nom] ?? alignementColonne(tableau, j)) }), [dispoBrute, colonnes, tableau, cleAlignements]);

  useEffect(() => {
    if (!anime) return;
    const minuterie = window.setTimeout(() => setAnime(false), duree.ample * 2000);
    return () => window.clearTimeout(minuterie);
  }, [anime, ordre, dispo]);

  // Jetons de l'habillage lus dans la page : la correction des contrastes calcule sur de vraies couleurs.
  const [jetons, setJetons] = useState<{ feuille: string; encre: string } | null>(null);
  useLayoutEffect(() => {
    if (!racine.current) return;
    const s = getComputedStyle(racine.current);
    setJetons({ feuille: s.getPropertyValue("--te-feuille").trim(), encre: s.getPropertyValue("--te-encre").trim() });
  }, [habillage, fidele]);
  // Vue lisible par défaut (table de données de l'outil), vue fidèle à la demande (le classeur).
  const palette: Palette | null = useMemo(() => (jetons ? { zoom, lisible: !fidele, ...jetons } : null), [jetons, zoom, fidele]);

  // Lignes virtualisées ; les colonnes aussi au-delà du seuil, les figées toujours rendues.
  const cleDe = useCallback((i: number) => lignes[ordre[i]].cle, [lignes, ordre]);
  const tailleDe = useCallback((i: number) => hauteurs[i], [hauteurs]);
  // La ligne de la dernière cellule atteinte reste rendue, même loin de la fenêtre : la présentation l'éclaire par le DOM.
  const rangRetenu = retenue === null ? undefined : m.rangDeCle.get(retenue);
  const virtuel = useVirtualizer({ count: ordre.length, getScrollElement: () => defilement.current, estimateSize: tailleDe, getItemKey: cleDe, overscan: 8, scrollMargin: hauteurHaut, rangeExtractor: (etendue) => { const rangs = defaultRangeExtractor(etendue); return rangRetenu === undefined || rangs.includes(rangRetenu) ? rangs : [...rangs, rangRetenu].sort((x, y) => x - y); } });
  useLayoutEffect(() => { virtuel.measure(); }, [hauteurs]);
  const large = dispo.visibles.length > SEUIL_COLONNES;
  const figeesRangs = useMemo(() => dispo.visibles.flatMap((j, k) => (dispo.collantes[j] === null ? [] : [k])), [dispo]);
  const virtuelColonnes = useVirtualizer({ horizontal: true, enabled: large, count: dispo.visibles.length, getScrollElement: () => defilement.current, estimateSize: (k) => dispo.largeurs[dispo.visibles[k]], overscan: 3, scrollMargin: dispo.origine, rangeExtractor: (etendue) => [...new Set([...figeesRangs, ...defaultRangeExtractor(etendue)])].sort((a, b) => a - b) });
  useLayoutEffect(() => { virtuelColonnes.measure(); }, [dispo]);
  const indicesRendus = large ? virtuelColonnes.getVirtualItems().map((v) => dispo.visibles[v.index]) : null;
  const cleRendues = indicesRendus?.join(",") ?? "toutes";
  const rendues = useMemo(() => indicesRendus ?? colonnes.map((_, j) => j), [cleRendues, colonnes]);

  // Sélection, recherche, statistiques.
  const plage = plageDe(selection, rangs);
  const cleActive = selection?.active.cle, colonneActive = selection ? rangs.colonnes.get(selection.active.colonne) ?? -1 : -1;
  const resultats = useMemo(() => rechercher(ordre, lignes, dispo.visibles, recherche), [ordre, lignes, dispo.visibles, recherche]);
  const trouvees = useMemo(() => {
    const parLigne = new Map<number, number[]>();
    for (const t of resultats) parLigne.set(t.rang, [...(parLigne.get(t.rang) ?? []), t.j]);
    return parLigne;
  }, [resultats]);
  const courant = resultats[rangRecherche] ?? null;
  const cleplage = plage ? `${plage.l1}:${plage.l2}:${plage.c1}:${plage.c2}` : "";
  const stats = useMemo(() => (plage && (plage.l2 > plage.l1 || plage.c2 > plage.c1) ? statistiques(plage, ordre, lignes, dispo.visibles) : null), [cleplage, ordre, lignes, dispo.visibles]);
  // Le haut et la barre d'état ne se redessinent pas au défilement : leurs propriétés restent les mêmes objets.
  const choisies: [number, number] | null = useMemo(() => (plage ? [plage.c1, plage.c2] : null), [plage?.c1, plage?.c2]);
  const filtrees = useMemo(() => new Set(filtres.keys()), [filtres]);
  const nomsVisibles = useMemo(() => dispo.visibles.map((j) => colonnes[j].nom), [dispo.visibles, colonnes]);
  useEffect(() => { if (plage) p.surSelection?.(positionsDe(plage, ordre, lignes, nomsVisibles)); }, [cleplage, ordre]);
  useEffect(() => { p.surRecherche?.({ total: resultats.length, rang: resultats.length ? rangRecherche + 1 : 0 }); }, [resultats.length, rangRecherche]);

  const a = useActions({ p, m, defilement, racine, id, reduit, plage, selection, setSelection, setTri, setFiltres, setLargeurs, setMasquees, setReperes, setAnime, setFiltreOuvert, setPulsation, setRetenue, setMenu, tri, filtres, masquees, reperes });

  // Recherche saisie : le premier résultat vient à l'écran, sans pulsation.
  useEffect(() => { if (resultats[0]) a.montrer(m.rangDeCle.get(lignes[resultats[0].rang].cle) ?? 0, resultats[0].j, reduit ? "instant" : "smooth", true); }, [recherche]);
  useEffect(() => {
    if (!pulsation) return;
    const minuterie = window.setTimeout(() => setPulsation(null), duree.ample * 4000);
    return () => window.clearTimeout(minuterie);
  }, [pulsation]);

  const rectangleDe = useCallback((position: Position): Rectangle | null => {
    const k = m.rangDeCle.get(position.cle), j = m.indexColonne.get(position.colonne);
    if (k === undefined || j === undefined || !dispo.largeurs[j]) return null;
    return { x: dispo.origine + dispo.gauches[j], y: hauteurHaut + debuts[k], largeur: dispo.largeurs[j], hauteur: hauteurs[k] };
  }, [m.rangDeCle, m.indexColonne, dispo, hauteurHaut, debuts, hauteurs]);

  const aller = (pas: 1 | -1) => {
    if (!resultats.length) return;
    const k = (rangRecherche + pas + resultats.length) % resultats.length, t = resultats[k];
    setRangRecherche(k);
    a.atteindre({ cle: lignes[t.rang].cle, colonne: colonnes[t.j].nom });
  };
  // Cellule atteinte dans une ligne qu'une règle écarte : les règles sont levées, comme les textes retenus le sont par `atteindre`.
  const atteindre = (position: Position) => {
    const r = lignes.findIndex((l) => l.cle === position.cle);
    if (r >= 0 && [...m.testeurs].some(([j, passe]) => !passe(lignes[r].cellules[j]))) for (const colonne of regles.keys()) setRegle(colonne, null);
    a.atteindre(position);
  };
  useImperativeHandle(ref, () => ({ atteindre, elementDe: a.elementDe, recherche: { total: resultats.length, rang: resultats.length ? rangRecherche + 1 : 0, suivant: () => aller(1), precedent: () => aller(-1) }, entreesDeTableur: a.entreesDeTableur, active: () => selection?.active ?? null, afficherNiveau: (n, sens = "lignes") => a.niveau(sens, n) }));

  const idCellule = useCallback((rang: number, j: number) => `${id}-${rang}-${j}`, [id]);
  const ligneActive = cleActive === undefined ? undefined : m.rangDeCle.get(cleActive);
  // Texte entier d'une cellule tronquée : au survol, après un court délai ; la cellule survolée change, la cellule étendue se rétracte.
  const [deplie, setDeplie] = useState<Deplie | null>(null);
  useEffect(() => {
    let minuterie = 0, survolee: Element | null = null;
    const survoler = (e: PointerEvent) => {
      if (!(e.target instanceof Element) || e.target.closest(".te-entier")) return;
      // Ctrl tenu : la mini-carte prend la place du texte entier.
      if (e.ctrlKey) {
        survolee = null;
        window.clearTimeout(minuterie);
        return setDeplie(null);
      }
      const cellule = defilement.current?.contains(e.target) ? e.target.closest<HTMLElement>(".te-c[data-cle]") : null;
      if (cellule === survolee) return;
      survolee = cellule;
      window.clearTimeout(minuterie);
      setDeplie(null);
      if (cellule) minuterie = window.setTimeout(() => setDeplie(lireDeplie(cellule)), delai.infobulle);
    };
    // Pointeur sorti de la page : la cellule étendue se rétracte aussi.
    const sortir = (e: PointerEvent) => {
      if (e.relatedTarget !== null) return;
      survolee = null;
      window.clearTimeout(minuterie);
      setDeplie(null);
    };
    document.addEventListener("pointerover", survoler);
    document.addEventListener("pointerout", sortir);
    return () => {
      document.removeEventListener("pointerover", survoler);
      document.removeEventListener("pointerout", sortir);
      window.clearTimeout(minuterie);
    };
  }, []);
  // Espace sur la cellule active : son texte entier, comme au survol ; Espace ou Échap le rétractent.
  const surTouche = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === " " && !e.shiftKey && !e.ctrlKey && !e.altKey && selection) {
      e.preventDefault();
      const cellule = a.elementDe(selection.active);
      return setDeplie((d) => (d ? null : cellule ? lireDeplie(cellule) : null));
    }
    if (e.key === "Escape" && deplie) setDeplie(null);
    a.surTouche(e);
  };
  const surDefilement = (e: UIEvent<HTMLDivElement>) => {
    if (deplie) setDeplie(null);
    const haut = e.currentTarget.scrollTop > 0, gauche = e.currentTarget.scrollLeft > 0;
    if (haut !== ombre.haut || gauche !== ombre.gauche) setOmbre({ haut, gauche });
  };
  const filtreColonne = filtreOuvert ? m.indexColonne.get(filtreOuvert.colonne) : undefined;
  // Fenêtre de filtre selon le type de la colonne : catégories dans leur ordre réglé, arbre des dates, textes cochés lus sur la règle quand elle en porte une.
  const reglageFiltre = filtreOuvert ? p.reglages?.[filtreOuvert.colonne] ?? null : null;
  const valeursFiltre = useMemo(() => (filtreColonne === undefined ? [] : ordonner(valeursDistinctes(lignes, filtreColonne), (v) => v.texte, reglageFiltre?.type === "categorie" ? reglageFiltre.ordre : [])), [lignes, filtreColonne, reglageFiltre]);
  const arbreFiltre = useMemo(() => (filtreColonne !== undefined && reglageFiltre?.type === "date" ? arbreDates(lignes, filtreColonne) : null), [lignes, filtreColonne, reglageFiltre]);
  const regleFiltre = filtreOuvert ? regles.get(filtreOuvert.colonne) ?? null : null;
  const retenusFiltre = useMemo(() => {
    if (!filtreOuvert || filtreColonne === undefined) return null;
    const passe = m.testeurs.get(filtreColonne), textes = filtres.get(filtreOuvert.colonne);
    return regleFiltre && passe ? textesQuiPassent(lignes, filtreColonne, passe) : textes && textes !== PAR_REGLE ? textes : null;
  }, [filtreOuvert?.colonne, filtreColonne, regleFiltre, m.testeurs, filtres, lignes]);
  const segments = p.segments;

  // Zoom et largeur des numéros, lus par la feuille de style.
  const variables: CSSProperties & Record<`--${string}`, string> = { "--te-zoom": String(zoom), "--te-numeros": `${dispo.largeurNumeros}px` };
  // Lignes rendues : celles de la fenêtre virtuelle ; pendant un repli, un tri ou un filtre, celles d'avant restent le temps du mouvement, glissent à leur place ou s'effacent. Sans AnimatePresence, qui coûterait à chaque ligne quittant la fenêtre au défilement.
  const fenetre = virtuel.getVirtualItems().map((item) => lignes[ordre[item.index]]);
  const avant = useRef<{ ligne: LigneAffichee; y: number; bande: string | null }[]>([]);
  const presentes = new Set(fenetre.map((l) => l.cle));
  const restes = anime ? avant.current.filter((v) => !presentes.has(v.ligne.cle)) : [];
  // Couleur d'Excel de la bande ; l'apparence l'adoucit hors vue fidèle.
  const bandes = tableau.bandes;
  const bandeDe = (k: number) => (bandes ? (k % 2 === 0 ? bandes.impaire : bandes.paire) : null);
  useEffect(() => { if (!anime) avant.current = fenetre.map((ligne) => { const k = m.rangDeCle.get(ligne.cle) ?? 0; return { ligne, y: debuts[k], bande: bandeDe(k) }; }); });
  const rendre = (ligne: LigneAffichee, k: number, pal: Palette) => {
    const r = ordre[k], dansPlage = plage !== null && k >= plage.l1 && k <= plage.l2;
    return <Ligne key={ligne.cle} ligne={ligne} colonnes={colonnes} rang={k} y={debuts[k]} hauteur={hauteurs[k]} dispo={dispo} palette={pal} bande={bandeDe(k)} rendues={rendues} selection={dansPlage && plage ? `${plage.c1}:${plage.c2}:${Number(k === plage.l1)}:${Number(k === plage.l2)}` : null} active={ligne.cle === cleActive ? colonneActive : -1} marque={m.planLignes?.[r]} surBascule={a.basculerLigne} trouvees={trouvees.get(r)?.join(",") ?? ""} courante={courant && courant.rang === r ? courant.j : -1} pulsation={pulsation && pulsation.position.cle === ligne.cle ? { j: m.indexColonne.get(pulsation.position.colonne) ?? -1, n: pulsation.n } : null} decor={p.decor} anime={anime} sortante={false} total={false} idCellule={idCellule} decorLigne={p.decorLigne} synthese={m.syntheses.has(ligne.cle)} />;
  };

  const grille = (
    <div className="te-cadre">
      <div ref={defilement} className="te-defilement" tabIndex={0} role="grid" aria-label={`Tableau ${tableau.nom}`} aria-rowcount={ordre.length} aria-colcount={dispo.visibles.length} aria-multiselectable="true" aria-activedescendant={ligneActive !== undefined && colonneActive >= 0 ? idCellule(ligneActive, dispo.visibles[colonneActive]) : undefined} onScroll={surDefilement} onKeyDown={surTouche} onPointerDown={a.surAppui} onPointerMove={a.surDeplacement} onPointerUp={a.surRelache} onPointerLeave={a.surSortie} onContextMenu={a.surMenuContextuel}>
        {palette && (
          <div className="te-contenu" style={{ width: dispo.largeurTotale, height: hauteurHaut + debuts[ordre.length] + m.hauteurTotal }}>
            <Haut tableau={tableau} dispo={dispo} palette={palette} geometrie={m.geometrie} plan={m.planColonnes} niveauxLignes={m.niveauxLignes} niveauxColonnes={m.niveauxColonnes} surNiveau={a.niveau} surBasculeColonne={a.basculerColonne} numeros={m.numeros} choisies={choisies} tri={tri} filtrees={filtrees} decorEntete={p.decorEntete} surFiltre={a.ouvrirFiltre} surLargeur={a.regler} surAjuster={a.ajuster} ombre={ombre.haut} toutSelectionner={a.toutSelectionner} />
            <div className="te-corps" role="rowgroup">
              {fenetre.map((ligne) => rendre(ligne, m.rangDeCle.get(ligne.cle) ?? 0, palette))}
              {restes.map((v) => (m.rangDeCle.has(v.ligne.cle) ? rendre(v.ligne, m.rangDeCle.get(v.ligne.cle) ?? 0, palette) : <Ligne key={v.ligne.cle} ligne={v.ligne} colonnes={colonnes} rang={-1} y={v.y} hauteur={v.ligne.hauteur * zoom} dispo={dispo} palette={palette} bande={v.bande} rendues={rendues} selection={null} active={-1} marque={undefined} surBascule={a.basculerLigne} trouvees="" courante={-1} pulsation={null} decor={p.decor} anime sortante total={false} idCellule={idCellule} synthese={false} />))}
              {m.ligneTotal && <Ligne ligne={m.ligneTotal} colonnes={colonnes} rang={ordre.length} y={debuts[ordre.length]} hauteur={m.hauteurTotal} dispo={dispo} palette={palette} bande={null} rendues={rendues} selection={null} active={-1} marque={undefined} surBascule={a.basculerLigne} trouvees="" courante={-1} pulsation={null} anime={anime} sortante={false} total idCellule={idCellule} synthese={false} />}
            </div>
            {p.calque && <div className="te-calque">{p.calque(rectangleDe)}</div>}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div ref={racine} className="te" style={variables} data-te={id} data-fidele={fidele || undefined} data-vue={fidele ? "fidele" : "lisible"} data-anime={(anime && !reduit) || undefined} data-ombre-gauche={ombre.gauche || undefined} data-large={large || undefined}>
      <style ref={a.reticule} />
      {grille}
      <MenuPoint point={menu?.point ?? null} elements={menu?.entrees ?? []} onFermer={() => setMenu(null)} />
      <TexteEntier deplie={deplie} surSortie={() => setDeplie(null)} />
      {p.etat ? p.etat({ affichees: ordre.length, total: lignes.length, filtres: filtres.size, tri, stats, avertissements: tableau.avertissements, colonneChoisie: selection && plage && selection.ancre.colonne === selection.bout.colonne && plage.l1 === 0 && plage.l2 === ordre.length - 1 ? selection.ancre.colonne : null }) : <BarreEtat affichees={ordre.length} total={lignes.length} filtres={filtres.size} tri={tri} stats={stats} avertissements={tableau.avertissements} reperes={reperes} surReperes={a.basculerReperes} surEffacerFiltres={a.effacerFiltres} surEffacerTri={a.retirerTri} />}
      {filtreOuvert && filtreColonne !== undefined && <Filtre ancre={filtreOuvert.ancre} colonne={filtreOuvert.colonne} type={reglageFiltre?.type ?? null} valeurs={valeursFiltre} arbre={arbreFiltre} retenus={retenusFiltre} regle={regleFiltre} tri={tri?.colonne === filtreOuvert.colonne ? tri.sens : null} surTri={(sens) => a.trierPar(filtreOuvert.colonne, sens)} surFiltre={(retenus) => a.filtrer(filtreOuvert.colonne, retenus)} surRegle={(regle) => { setAnime(true); setRegle(filtreOuvert.colonne, regle); }} ajouterSegment={segments && !segments.poses.includes(filtreOuvert.colonne) ? () => segments.ajouter(filtreOuvert.colonne) : null} surFermer={() => setFiltreOuvert((f) => f && { ...f, ancre: null })} retour={defilement} />}
    </div>
  );
});
