// Commandes du canevas, partagées par la souris, les menus, la barre d'outils et le clavier : chacune passe par `modifierRevue`, donc s'annule par Ctrl+Z.
import { useRef } from "react";
import { nouvelId, useActions } from "../etat";
import type { PageSynthese, Revue, SorteWidget, Widget } from "../types";
import { useDire, type ElementMenu } from "../ui";
import { aimanter, type Rect } from "./aimantation";
import { COMPOSITIONS, nouveauWidget, type Depart } from "./creation";
import type { Contexte } from "./donnees";
import { reduireImage } from "./image";
import { aBesoinDeSource, FICHES, PAGE, SORTES, surGrille, type Plat } from "./modele";
import { ajouterPage, ajouterWidgets, aligner, copiePage, copier, empiler, majPage, modifierWidgets, nomLibre, ordonnerPages, repartir, retirerPage, retirerWidgets, type Alignement, type Empilement } from "./operations";

/** Widgets copiés : gardés le temps de la session, d'une page à l'autre. */
let pressePapiers: Widget[] = [];

export interface Etat {
  revue: Revue; page: PageSynthese; ctx: Contexte; depart: Depart; zoom: number;
  selection: string[]; setSelection: (ids: string[]) => void;
  setPage: (id: string) => void;
  /** Rectangle d'où naît chaque widget posé (FLIP), en px de la fenêtre. */
  naitre: (naissances: Record<string, DOMRect>) => void;
  /** Centre de la partie visible de la page, en px de la page. */
  centreVisible: () => { x: number; y: number };
  onEditerTexte: (id: string) => void;
  onReconfigurer: (id: string) => void;
  /** Focus sur un widget posé : Entrée ouvre ensuite ses réglages. */
  onFocaliser: (id: string) => void;
  /** Focus rendu à la page après une suppression : le clavier du canevas reste actif. */
  onFocaliserPage: () => void;
}

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;

export function useCommandes(e: Etat) {
  const actions = useActions();
  const dire = useDire();
  // Les commandes lisent toujours l'état du dernier rendu, même appelées depuis un menu ouvert plus tôt.
  const etat = useRef(e);
  etat.current = e;
  const modifierPage = (maj: (p: PageSynthese) => PageSynthese) => {
    const id = etat.current.page.id;
    actions.modifierRevue((r) => majPage(r, id, maj));
  };
  const choisis = () => etat.current.page.widgets.filter((w) => etat.current.selection.includes(w.id));

  /** Pose des widgets : choisis (une composition est posée sans sélection, la page au repos) ; un widget seul prend le focus, ou ouvre ses réglages s'il lui faut une source. */
  const poser = (widgets: Widget[], depuis?: DOMRect | null, choisir = true) => {
    if (!widgets.length) return;
    modifierPage((p) => ajouterWidgets(p, widgets));
    etat.current.setSelection(choisir ? widgets.map((w) => w.id) : []);
    if (depuis) etat.current.naitre(Object.fromEntries(widgets.map((w) => [w.id, depuis])));
    const seul = choisir && widgets.length === 1 ? widgets[0] : null;
    if (seul && aBesoinDeSource(seul)) requestAnimationFrame(() => etat.current.onReconfigurer(seul.id));
    else if (seul) etat.current.onFocaliser(seul.id);
  };

  /** Emplacement aimanté d'un widget de la sorte dont le coin haut gauche est voulu en `coin`. */
  const emplacement = (sorte: SorteWidget, coin: { x: number; y: number }): { rect: Rect; guides: ReturnType<typeof aimanter>["guides"] } => {
    const { largeur, hauteur } = FICHES[sorte];
    const a = aimanter({ x: coin.x, y: coin.y, largeur, hauteur }, etat.current.page.widgets, 6 / etat.current.zoom);
    return { rect: { x: a.x, y: a.y, largeur, hauteur }, guides: a.guides };
  };

  /** Dépôt depuis la palette : à l'emplacement aimanté, le widget naît du fantôme. */
  const poserA = (sorte: SorteWidget, coin: { x: number; y: number }, depuis: DOMRect) => {
    const { rect } = emplacement(sorte, coin);
    poser([nouveauWidget(sorte, rect.x, rect.y, etat.current.ctx, etat.current.depart)], depuis);
  };

  const ajouterAuCentre = (sorte: SorteWidget, depuis: DOMRect | null, reglages: Plat = {}) => {
    const { x, y } = etat.current.centreVisible(), { largeur, hauteur } = FICHES[sorte];
    let coin = { x: surGrille(x - largeur / 2), y: surGrille(y - hauteur / 2) };
    // Un widget posé au même endroit qu'un autre glisse en escalier pour rester visible.
    while (etat.current.page.widgets.some((w) => w.x === coin.x && w.y === coin.y) && coin.x + largeur + 16 <= PAGE.largeur && coin.y + hauteur + 16 <= PAGE.hauteur) coin = { x: coin.x + 16, y: coin.y + 16 };
    poser([nouveauWidget(sorte, coin.x, coin.y, etat.current.ctx, etat.current.depart, reglages)], depuis);
  };

  const supprimer = (ids = etat.current.selection) => {
    if (!ids.length) return;
    const { id, nom } = etat.current.page;
    const { remise } = retirerWidgets(etat.current.page, ids);
    modifierPage((p) => retirerWidgets(p, ids).page);
    etat.current.setSelection([]);
    etat.current.onFocaliserPage();
    // « Annuler » remet les widgets sur leur page, même si une autre est affichée ; une page retirée entre-temps le dit.
    const remettre = () => {
      if (!etat.current.revue.pages.some((p) => p.id === id)) {
        dire(`La page «\u00a0${nom}\u00a0» n'existe plus\u00a0: ses widgets supprimés ne peuvent pas y revenir. Ctrl+Z rend d'abord la page.`, { ton: "erreur" });
        return;
      }
      actions.modifierRevue((r) => majPage(r, id, remise));
      etat.current.setPage(id);
    };
    dire(`${pluriel(ids.length, "widget")} supprimé${ids.length > 1 ? "s" : ""}.`, { action: { libelle: "Annuler", executer: remettre } });
  };

  const dupliquer = () => poser(copier(choisis(), 16));
  const copierSelection = () => { pressePapiers = choisis().map((w) => ({ ...w, reglages: { ...w.reglages } })); };
  const coller = () => {
    const presents = pressePapiers.some((w) => etat.current.page.widgets.some((x) => x.id === w.id || (x.x === w.x && x.y === w.y)));
    poser(copier(pressePapiers, presents ? 16 : 0));
  };
  const modifier = (changements: Record<string, Partial<Widget>>) => modifierPage((p) => modifierWidgets(p, changements));
  const deplacer = (dx: number, dy: number) => modifier(Object.fromEntries(choisis().map((w) => [w.id, { x: w.x + dx, y: w.y + dy }])));
  const ordonner = (sens: Empilement) => modifierPage((p) => empiler(p, etat.current.selection, sens));
  // Un widget seul s'aligne sur la page.
  const alignerSur = (bord: Alignement) => {
    const ws = choisis();
    if (!ws.length) return;
    const page: Widget = { id: "", sorte: "forme", x: 0, y: 0, largeur: PAGE.largeur, hauteur: PAGE.hauteur, reglages: {} };
    const changements = aligner(ws.length === 1 ? [...ws, page] : ws, bord);
    delete changements[""];
    modifier(changements);
  };
  const repartirSur = (axe: "x" | "y") => { if (choisis().length >= 3) modifier(repartir(choisis(), axe)); };

  const poserImage = async (fichier: File, coin: { x: number; y: number } | null) => {
    try {
      const image = await reduireImage(fichier, fichier.name);
      // Cadre à l'image de ses proportions, 480 × 320 px au plus.
      const echelle = Math.min(1, 480 / image.largeur, 320 / image.hauteur);
      const largeur = Math.max(48, surGrille(image.largeur * echelle)), hauteur = Math.max(48, surGrille(image.hauteur * echelle));
      const centre = coin ?? etat.current.centreVisible();
      const w = { ...nouveauWidget("image", surGrille(centre.x - largeur / 2), surGrille(centre.y - hauteur / 2), etat.current.ctx, etat.current.depart, { donnees: image.donnees, description: fichier.name.replace(/\.[^.]+$/, "") }), largeur, hauteur };
      poser([{ ...w, x: Math.min(w.x, PAGE.largeur - largeur), y: Math.min(w.y, PAGE.hauteur - hauteur) }]);
    } catch (raison) {
      dire(raison instanceof Error ? raison.message : String(raison), { ton: "erreur" });
    }
  };

  const pages = {
    ajouter: () => {
      const id = nouvelId("p");
      actions.modifierRevue((r) => ajouterPage(r, { id, nom: nomLibre(r), widgets: [] }));
      etat.current.setPage(id);
    },
    renommer: (id: string, nom: string) => actions.modifierRevue((r) => majPage(r, id, (p) => ({ ...p, nom }))),
    dupliquer: (id: string) => {
      const source = etat.current.revue.pages.find((p) => p.id === id);
      if (!source) return;
      const page = copiePage(source);
      actions.modifierRevue((r) => ajouterPage(r, page, r.pages.findIndex((p) => p.id === id) + 1));
      etat.current.setPage(page.id);
    },
    supprimer: (id: string) => {
      const { revue } = etat.current;
      if (revue.pages.length < 2) return;
      const rang = revue.pages.findIndex((p) => p.id === id), nom = revue.pages[rang]?.nom;
      const { remise } = retirerPage(revue, id);
      actions.modifierRevue((r) => retirerPage(r, id).revue);
      etat.current.setPage(revue.pages[rang + 1]?.id ?? revue.pages[rang - 1]?.id ?? "");
      dire(`Page «\u00a0${nom}\u00a0» supprimée.`, { action: { libelle: "Annuler", executer: () => { actions.modifierRevue(remise); etat.current.setPage(id); } } });
    },
    ordonner: (ordre: string[]) => actions.modifierRevue((r) => ordonnerPages(r, ordre)),
  };

  const composer = (id: string) => {
    const composition = COMPOSITIONS.find((c) => c.id === id);
    if (composition) poser(composition.widgets(etat.current.ctx, etat.current.depart), null, false);
  };

  /** Menu du clic droit d'un widget ; il porte sur la sélection si le widget en fait partie. */
  const menuWidget = (id: string): ElementMenu[] => {
    const sel = etat.current.selection.includes(id) ? etat.current.selection : [id];
    const w = etat.current.page.widgets.find((x) => x.id === id);
    const plusieurs = sel.length > 1;
    return [
      ...(w?.sorte === "texte" && !plusieurs ? [{ libelle: "Modifier le texte", icone: "modifier" as const, raccourci: "Entrée", action: () => etat.current.onEditerTexte(id) }] : []),
      { libelle: "Régler", icone: "reglages", raccourci: w?.sorte === "texte" ? undefined : "Entrée", desactive: plusieurs, action: () => etat.current.onReconfigurer(id) },
      { type: "separateur" },
      { libelle: "Dupliquer", icone: "copier", raccourci: "Ctrl+D", action: dupliquer },
      { libelle: "Copier", icone: "copier", raccourci: "Ctrl+C", action: copierSelection },
      { libelle: "Coller", icone: "televerser", raccourci: "Ctrl+V", desactive: !pressePapiers.length, action: coller },
      { type: "separateur" },
      { type: "sousMenu", libelle: "Ordre", icone: "lignes", elements: [
        { libelle: "Premier plan", raccourci: "Ctrl+Maj+↑", action: () => ordonner("devant") },
        { libelle: "Avancer", raccourci: "Ctrl+↑", action: () => ordonner("avancer") },
        { libelle: "Reculer", raccourci: "Ctrl+↓", action: () => ordonner("reculer") },
        { libelle: "Arrière-plan", raccourci: "Ctrl+Maj+↓", action: () => ordonner("derriere") },
      ] },
      { type: "sousMenu", libelle: plusieurs ? "Aligner et répartir" : "Aligner sur la page", icone: "colonnes", elements: [
        { libelle: "À gauche", raccourci: "Alt+Maj+←", action: () => alignerSur("gauche") },
        { libelle: "Au centre", raccourci: "Alt+Maj+C", action: () => alignerSur("centreH") },
        { libelle: "À droite", raccourci: "Alt+Maj+→", action: () => alignerSur("droite") },
        { type: "separateur" },
        { libelle: "En haut", raccourci: "Alt+Maj+↑", action: () => alignerSur("haut") },
        { libelle: "Au milieu", raccourci: "Alt+Maj+M", action: () => alignerSur("centreV") },
        { libelle: "En bas", raccourci: "Alt+Maj+↓", action: () => alignerSur("bas") },
        { type: "separateur" },
        { libelle: "Répartir horizontalement", raccourci: "Alt+Maj+H", desactive: sel.length < 3, action: () => repartirSur("x") },
        { libelle: "Répartir verticalement", raccourci: "Alt+Maj+V", desactive: sel.length < 3, action: () => repartirSur("y") },
      ] },
      { type: "separateur" },
      { libelle: plusieurs ? `Supprimer ${sel.length} widgets` : "Supprimer", icone: "supprimer", raccourci: "Suppr", danger: true, action: () => supprimer(sel) },
    ];
  };

  const menuPage = (zoom: { ajuster: () => void; reel: () => void }): ElementMenu[] => [
    { type: "sousMenu", libelle: "Ajouter un widget", icone: "plus", elements: SORTES.map((sorte) => ({ libelle: FICHES[sorte].libelle, icone: FICHES[sorte].icone, action: () => ajouterAuCentre(sorte, null) })) },
    { libelle: "Coller", icone: "televerser", raccourci: "Ctrl+V", desactive: !pressePapiers.length, action: coller },
    { libelle: "Tout sélectionner", icone: "coche", raccourci: "Ctrl+A", desactive: !etat.current.page.widgets.length, action: () => etat.current.setSelection(etat.current.page.widgets.map((w) => w.id)) },
    { type: "separateur" },
    { libelle: "Ajuster à la fenêtre", icone: "pleinEcran", raccourci: "F", action: zoom.ajuster },
    { libelle: "Taille réelle", icone: "zoomPlus", raccourci: "0", action: zoom.reel },
  ];

  return { poser, poserA, emplacement, ajouterAuCentre, supprimer, dupliquer, copier: copierSelection, coller, modifier, deplacer, ordonner, aligner: alignerSur, repartir: repartirSur, poserImage, pages, composer, menuWidget, menuPage, aDesCopies: () => pressePapiers.length > 0 };
}
