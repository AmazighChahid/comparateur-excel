// Commandes du tableau, sans geste : sélection, défilement vers une case, cellule atteinte, copie, tri, filtre, largeurs, plan, entrées du menu du tableur.
import type { Dispatch, RefObject, SetStateAction } from "react";
import type { CelluleLue } from "../../types";
import { duree, formaterNombre, type Dire } from "../../ui";
import type { CibleMenu, EntreeTableur, Position, ProprietesTableau } from "./contrat";
import { repliesAuNiveau, texteDe, type Tri } from "./modele";
import { famille, policeOutil, taillePx, TAILLE_LISIBLE } from "./rendu";
import { texteCopie, type Case, type Plage, type Selection } from "./selection";
import type { useModele } from "./useModele";

type Poser<T> = Dispatch<SetStateAction<T>>;

/** État courant du tableau, relu à chaque commande. */
export interface Contexte {
  p: ProprietesTableau; m: ReturnType<typeof useModele>; defilement: RefObject<HTMLDivElement | null>; racine: RefObject<HTMLDivElement | null>; id: string; reduit: boolean;
  plage: Plage | null; selection: Selection | null; tri: Tri | null; filtres: Map<string, Set<string>>; masquees: Set<string>; reperes: boolean;
  setSelection: Poser<Selection | null>; setTri: Poser<Tri | null>; setFiltres: Poser<Map<string, Set<string>>>; setLargeurs: Poser<Record<string, number>>; setMasquees: Poser<Set<string>>; setReperes: Poser<boolean>; setAnime: Poser<boolean>;
  setFiltreOuvert: Poser<{ colonne: string; ancre: HTMLElement | null } | null>; setPulsation: Poser<{ position: Position; n: number } | null>;
  /** Ligne gardée rendue hors de la fenêtre virtuelle : la cellule atteinte est dans le DOM dès que sa ligne est affichée. */
  setRetenue: Poser<string | null>;
  /** Menu du tableur ouvert à un point, sans menu de l'appelant. */
  setMenu: Poser<{ point: { x: number; y: number }; entrees: EntreeTableur[] } | null>;
}

/** Cellule à atteindre dès qu'elle sera affichée, avec son numéro de pulsation. */
export interface Attente { current: { position: Position; n: number } | null }

/** Commandes créées une fois ; elles lisent l'état par `c` au moment où elles servent. */
export function commandes(c: { readonly current: Contexte }, dire: { readonly current: Dire }, attente: Attente) {
  let numero = 0, mesure: CanvasRenderingContext2D | null = null;

  const nomVisible = (v: number) => c.current.m.colonnes[c.current.m.dispo.visibles[v]].nom;
  const cleAffichee = (k: number) => c.current.p.lignes[c.current.m.ordre[k]].cle;
  const caseDe = (pos: Position): Case | null => {
    const l = c.current.m.rangs.lignes.get(pos.cle), v = c.current.m.rangs.colonnes.get(pos.colonne);
    return l === undefined || v === undefined ? null : { l, c: v };
  };
  const elementDe = (pos: Position) => c.current.racine.current?.querySelector<HTMLElement>(`.te-c[data-cle="${CSS.escape(pos.cle)}"][data-colonne="${CSS.escape(pos.colonne)}"]`) ?? null;
  const choisir = (pos: Position, etendre: boolean) => c.current.setSelection((s) => (etendre && s ? { ...s, bout: pos } : { ancre: pos, bout: pos, active: pos }));
  const nombre = () => ({ l: c.current.m.ordre.length, c: c.current.m.dispo.visibles.length });
  const choisirLigne = (cle: string, etendre: boolean) => {
    const n = nombre();
    if (!n.c) return;
    const debut = { cle, colonne: nomVisible(0) }, fin = { cle, colonne: nomVisible(n.c - 1) };
    c.current.setSelection((s) => (etendre && s ? { ...s, bout: fin } : { ancre: debut, bout: fin, active: debut }));
  };
  const choisirColonne = (colonne: string, etendre: boolean) => {
    const n = nombre();
    if (!n.l) return;
    const debut = { cle: cleAffichee(0), colonne }, fin = { cle: cleAffichee(n.l - 1), colonne };
    c.current.setSelection((s) => (etendre && s ? { ...s, bout: fin } : { ancre: debut, bout: fin, active: debut }));
  };
  const toutSelectionner = () => {
    const n = nombre();
    if (!n.l || !n.c) return;
    const debut = { cle: cleAffichee(0), colonne: nomVisible(0) };
    c.current.setSelection((s) => ({ ancre: debut, bout: { cle: cleAffichee(n.l - 1), colonne: nomVisible(n.c - 1) }, active: s?.active ?? debut }));
  };

  /** Amène la case à l'écran, hors des volets figés ; `centrer` la place au milieu si elle n'était pas visible. Vrai si la vue défile. */
  const montrer = (k: number, j: number, comportement: ScrollBehavior, centrer: boolean): boolean => {
    const { m } = c.current, el = c.current.defilement.current;
    if (!el) return false;
    const { dispo, hauteurHaut, debuts, hauteurs } = m;
    const y = hauteurHaut + debuts[k], h = hauteurs[k], x = dispo.origine + dispo.gauches[j], w = dispo.largeurs[j];
    const bordFige = dispo.collantes.reduce<number>((max, g, i) => (g === null ? max : Math.max(max, g + dispo.largeurs[i])), dispo.origine);
    let haut = el.scrollTop, gauche = el.scrollLeft;
    if (y < haut + hauteurHaut || y + h > haut + el.clientHeight) haut = centrer ? y - hauteurHaut - (el.clientHeight - hauteurHaut - h) / 2 : y < haut + hauteurHaut ? y - hauteurHaut : y + h - el.clientHeight;
    if (dispo.collantes[j] === null && (x < gauche + bordFige || x + w > gauche + el.clientWidth)) gauche = x < gauche + bordFige ? x - bordFige : Math.min(x - bordFige, x + w - el.clientWidth);
    haut = Math.max(0, Math.min(el.scrollHeight - el.clientHeight, haut));
    gauche = Math.max(0, Math.min(el.scrollWidth - el.clientWidth, gauche));
    if (Math.abs(haut - el.scrollTop) < 1 && Math.abs(gauche - el.scrollLeft) < 1) return false;
    el.scrollTo({ top: haut, left: gauche, behavior: comportement });
    return true;
  };

  const atteindre = (position: Position) => {
    const { p, m } = c.current;
    const r = p.lignes.findIndex((l) => l.cle === position.cle), j = m.indexColonne.get(position.colonne);
    if (r < 0 || j === undefined) throw new Error(`Cellule introuvable dans le tableau ${p.tableau.nom} : ligne « ${position.cle} », colonne « ${position.colonne} ».`);
    const lignesFermees = m.groupesLignes.filter((g) => m.replies.lignes.has(g.id) && g.debut <= r && r <= g.fin).map((g) => g.id);
    const colonnesFermees = m.groupesColonnes.filter((g) => m.replies.colonnes.has(g.id) && g.debut <= j && j <= g.fin).map((g) => g.id);
    if (lignesFermees.length || colonnesFermees.length) {
      c.current.setAnime(true);
      p.surGroupes({ lignes: [...m.replies.lignes].filter((id) => !lignesFermees.includes(id)), colonnes: [...m.replies.colonnes].filter((id) => !colonnesFermees.includes(id)) });
    }
    if (![...m.filtresParIndice].every(([k, retenus]) => retenus.has(texteDe(p.lignes[r].cellules[k])))) c.current.setFiltres(new Map());
    if (c.current.masquees.has(position.colonne)) c.current.setMasquees((s) => new Set([...s].filter((nom) => nom !== position.colonne)));
    c.current.setSelection({ ancre: position, bout: position, active: position });
    c.current.setRetenue(position.cle);
    attente.current = { position, n: ++numero };
  };

  const copier = () => {
    const { plage, m, p } = c.current;
    if (!plage) return;
    const texte = texteCopie(plage, m.ordre, p.lignes, m.dispo.visibles), n = (plage.l2 - plage.l1 + 1) * (plage.c2 - plage.c1 + 1);
    navigator.clipboard.writeText(texte).then(() => dire.current(n === 1 ? "Cellule copiée" : `${formaterNombre(n)} cellules copiées`, { ton: "succes" }), (erreur: unknown) => dire.current(`Copie refusée par le navigateur : ${erreur instanceof Error ? erreur.message : String(erreur)}`, { ton: "erreur" }));
  };

  const trierPar = (colonne: string, sens: Tri["sens"] | null) => {
    c.current.setAnime(true);
    c.current.setTri(sens ? { colonne, sens } : null);
  };
  const filtrer = (colonne: string, retenus: Set<string> | null) => {
    c.current.setAnime(true);
    c.current.setFiltres((avant) => {
      const apres = new Map(avant);
      if (retenus) apres.set(colonne, retenus);
      else apres.delete(colonne);
      return apres;
    });
  };
  const retirerTri = () => {
    c.current.setAnime(true);
    c.current.setTri(null);
  };
  const basculerReperes = () => c.current.setReperes((v) => !v);
  const effacerFiltres = () => {
    c.current.setAnime(true);
    c.current.setFiltres(new Map());
  };
  const regler = (colonne: string, largeur: number) => c.current.setLargeurs((l) => ({ ...l, [colonne]: largeur }));
  const ajuster = (colonne: string) => {
    const { p, m } = c.current, j = m.indexColonne.get(colonne);
    if (j === undefined) return;
    mesure ??= document.createElement("canvas").getContext("2d");
    if (!mesure) throw new Error(`Ajustement de « ${colonne} » impossible : le navigateur refuse le dessin sur canevas.`);
    const contexte2d = mesure;
    // Texte mesuré dans la police de la vue : celle de l'outil en vue lisible (marges de 8 px, lignes de synthèse en gras, libellé en retrait de 12 px par niveau), celle du classeur en vue fidèle.
    const lisible = !p.fidele, libelle = m.dispo.visibles[0] === j;
    let largeur = 0, police = "";
    const mesurer = (cellule: CelluleLue | null | undefined, enPlus: number, gras = false) => {
      if (!cellule?.texte) return;
      const s = cellule.style, voulue = lisible ? `${gras ? 600 : 400} ${TAILLE_LISIBLE}px ${policeOutil()}` : `${s.italique ? "italic " : ""}${s.gras ? 700 : 400} ${taillePx(s.taille, 1)}px ${famille(s.police)}`;
      if (voulue !== police) contexte2d.font = police = voulue;
      largeur = Math.max(largeur, contexte2d.measureText(cellule.texte).width + (lisible ? 0 : s.retrait * 9) + (cellule.mfc?.icone ? 17 : 0) + enPlus);
    };
    mesurer(m.colonnes[j].entete, 18);
    for (const l of p.lignes) mesurer(l.cellules[j], lisible && libelle ? Math.min(l.niveau, 4) * 12 : 0, lisible && m.syntheses.has(l.cle));
    mesurer(m.colonnes[j].total, 0);
    regler(colonne, Math.ceil(largeur + (lisible ? 18 : 8)));
  };
  const ouvrirFiltre = (colonne: string, ancre?: HTMLElement) => c.current.setFiltreOuvert({ colonne, ancre: ancre ?? c.current.racine.current?.querySelector<HTMLElement>(`[data-entete="${CSS.escape(colonne)}"]`) ?? null });

  const niveau = (sens: "lignes" | "colonnes", n: number) => {
    const { m, p } = c.current;
    c.current.setAnime(true);
    p.surGroupes(sens === "lignes" ? { lignes: repliesAuNiveau(m.groupesLignes, n), colonnes: [...m.replies.colonnes] } : { lignes: [...m.replies.lignes], colonnes: repliesAuNiveau(m.groupesColonnes, n) });
  };
  const basculerLigne = (id: number, ouvrir: boolean) => {
    const { m, p } = c.current;
    c.current.setAnime(true);
    p.surGroupes({ lignes: ouvrir ? [...m.replies.lignes].filter((x) => x !== id) : [...m.replies.lignes, id], colonnes: [...m.replies.colonnes] });
  };
  const basculerColonne = (id: string, ouvrir: boolean) => {
    const { m, p } = c.current;
    c.current.setAnime(true);
    p.surGroupes({ lignes: [...m.replies.lignes], colonnes: ouvrir ? [...m.replies.colonnes].filter((x) => x !== id) : [...m.replies.colonnes, id] });
  };
  /** + et − au clavier : groupe dont la ligne, sinon la colonne, de la cellule active est la synthèse. */
  const basculerAuClavier = (pos: Position, ouvrir: boolean) => {
    const { m, p } = c.current;
    const r = p.lignes.findIndex((l) => l.cle === pos.cle), j = m.indexColonne.get(pos.colonne);
    const ligne = m.groupesLignes.find((g) => g.synthese === r && m.replies.lignes.has(g.id) === ouvrir);
    if (ligne) return basculerLigne(ligne.id, ouvrir);
    const colonne = m.groupesColonnes.find((g) => g.synthese === j && m.replies.colonnes.has(g.id) === ouvrir);
    if (colonne) basculerColonne(colonne.id, ouvrir);
  };

  const entreesDeTableur = (cible: CibleMenu): EntreeTableur[] => {
    const { p, m, tri, filtres, masquees, reperes } = c.current;
    const colonne = cible.sorte === "cellule" ? cible.position.colonne : cible.sorte === "entete" ? cible.colonne : null;
    const entrees: EntreeTableur[] = [];
    if (cible.sorte !== "entete") entrees.push({ libelle: "Copier", icone: "copier", raccourci: "Ctrl+C", action: copier });
    if (cible.sorte === "ligne") entrees.push({ libelle: "Sélectionner la ligne", icone: "lignes", action: () => choisirLigne(cible.cle, false) });
    if (cible.sorte === "entete") entrees.push({ libelle: "Sélectionner la colonne", icone: "colonnes", action: () => choisirColonne(cible.colonne, false) });
    // Alignement de la colonne (vue lisible) : à gauche, centré, à droite, ou selon le contenu.
    if (cible.sorte === "entete" && !p.fidele && p.surAlignement) {
      const choisi = p.alignements?.[cible.colonne], poser = p.surAlignement;
      entrees.push({ libelle: "Aligner à gauche", icone: "chevronGauche", coche: choisi === "gauche", action: () => poser(cible.colonne, "gauche") }, { libelle: "Centrer", icone: "colonnes", coche: choisi === "centre", action: () => poser(cible.colonne, "centre") }, { libelle: "Aligner à droite", icone: "chevronDroite", coche: choisi === "droite", action: () => poser(cible.colonne, "droite") });
      if (choisi) entrees.push({ libelle: "Alignement selon le contenu", icone: "annuler", action: () => poser(cible.colonne, null) });
    }
    if (colonne) {
      entrees.push({ libelle: "Trier par ordre croissant", icone: "chevronHaut", action: () => trierPar(colonne, "croissant") }, { libelle: "Trier par ordre décroissant", icone: "chevronBas", action: () => trierPar(colonne, "decroissant") });
      if (tri?.colonne === colonne) entrees.push({ libelle: "Retirer le tri", icone: "trier", action: () => trierPar(colonne, null) });
      if (cible.sorte === "cellule") {
        const r = p.lignes.findIndex((l) => l.cle === cible.position.cle), j = m.indexColonne.get(colonne);
        const texte = r >= 0 && j !== undefined ? texteDe(p.lignes[r].cellules[j]) : "";
        entrees.push({ libelle: `Filtrer sur « ${texte || "(Vides)"} »`, icone: "filtre", action: () => filtrer(colonne, new Set([texte])) });
      }
      // Le menu rend le focus au tableau en se fermant : la fenêtre du filtre s'ouvre ensuite, sans quoi elle le perdrait.
      entrees.push({ libelle: "Trier et filtrer…", icone: "trier", raccourci: "Alt+↓", action: () => window.setTimeout(() => ouvrirFiltre(colonne), duree.rapide * 1000) });
      if (filtres.has(colonne)) entrees.push({ libelle: "Effacer le filtre de la colonne", icone: "fermer", action: () => filtrer(colonne, null) });
    }
    if (filtres.size) entrees.push({ libelle: "Effacer tous les filtres", icone: "fermer", action: effacerFiltres });
    if (colonne) entrees.push({ libelle: "Masquer la colonne", icone: "oeilBarre", action: () => { c.current.setAnime(true); c.current.setMasquees((s) => new Set([...s, colonne])); } }, { libelle: "Ajuster la largeur au contenu", icone: "colonnes", action: () => ajuster(colonne) });
    if (masquees.size) entrees.push({ libelle: "Réafficher les colonnes masquées", icone: "oeil", action: () => { c.current.setAnime(true); c.current.setMasquees(new Set()); } });
    entrees.push({ libelle: reperes ? "Masquer les repères d'Excel" : "Afficher les repères d'Excel", icone: "tableau", action: basculerReperes });
    return entrees;
  };
  return { nomVisible, cleAffichee, caseDe, elementDe, choisir, nombre, choisirLigne, choisirColonne, toutSelectionner, montrer, atteindre, copier, trierPar, retirerTri, basculerReperes, filtrer, effacerFiltres, regler, ajuster, ouvrirFiltre, niveau, basculerLigne, basculerColonne, basculerAuClavier, entreesDeTableur };
}