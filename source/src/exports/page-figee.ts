// Page figée : la page telle qu'elle a été chargée (un seul fichier, scripts et styles en ligne), retenue avant le premier rendu, et l'instantané embarqué ; les mises en forme de cellule n'y sont écrites qu'une fois, un script les reconstitue avant le démarrage de l'application.
import type { Instantane } from "../etat";
import type { CelluleLue, LigneLue, Revue, TableauLu, Valeur } from "../types";

/** Valeur compacte : nombre, texte et booléen tels quels ; null = vide ; `{ e }` = erreur. */
type ValeurCompacte = number | string | boolean | null | { e: string };
/** Forme partagée par des cellules. */
type Forme = Pick<CelluleLue, "nature" | "format" | "style">;
type Complement = Partial<Pick<CelluleLue, "formule" | "lien" | "note" | "mfc">>;
/** Cellule compacte : valeur, texte affiché (null = le texte de la valeur, vide pour une cellule vide), rang de sa forme, compléments non nuls. */
type CelluleCompacte = [ValeurCompacte, string | null, number, Complement?];
type TableauCompact = Omit<TableauLu, "lignes"> & { lignes: (Omit<LigneLue, "cellules"> & { cellules: CelluleCompacte[] })[] };
/** Instantané compact ; sans clé `tableaux`, la lecture de la page le refuse s'il n'a pas été déplié. */
export interface InstantaneCompact { revue: Revue; formes: Forme[]; compacts: Record<string, TableauCompact> }

export function compacter({ revue, tableaux }: Instantane): InstantaneCompact {
  const formes: Forme[] = [];
  const rangs = new Map<string, number>();
  const rangDe = ({ nature, format, style }: CelluleLue): number => {
    const cle = JSON.stringify([nature, format, style]);
    const connu = rangs.get(cle);
    if (connu !== undefined) return connu;
    rangs.set(cle, formes.length);
    return formes.push({ nature, format, style }) - 1;
  };
  const valeurDe = (v: Valeur): ValeurCompacte => (v.t === "vide" ? null : v.t === "erreur" ? { e: v.v } : v.v);
  const cellule = (c: CelluleLue): CelluleCompacte => {
    const complement: Complement = {};
    if (c.formule !== null) complement.formule = c.formule;
    if (c.lien !== null) complement.lien = c.lien;
    if (c.note !== null) complement.note = c.note;
    if (c.mfc !== null) complement.mfc = c.mfc;
    const texteDeduit = c.valeur.t === "texte" ? c.valeur.v : c.valeur.t === "vide" ? "" : null;
    const texte = c.texte === texteDeduit ? null : c.texte;
    return Object.keys(complement).length ? [valeurDe(c.valeur), texte, rangDe(c), complement] : [valeurDe(c.valeur), texte, rangDe(c)];
  };
  const compacts = Object.fromEntries(Object.entries(tableaux).map(([cle, t]) => [cle, { ...t, lignes: t.lignes.map((l) => ({ ...l, cellules: l.cellules.map(cellule) })) }]));
  return { revue, formes, compacts };
}

/** Instantané déplié. Fonction autonome, sans référence hors de son corps : son texte est recopié dans la page figée. */
export function deplier(compact: InstantaneCompact): Instantane {
  const valeur = (v: ValeurCompacte): Valeur => (v === null ? { t: "vide" } : typeof v === "number" ? { t: "nombre", v } : typeof v === "string" ? { t: "texte", v } : typeof v === "boolean" ? { t: "bool", v } : { t: "erreur", v: v.e });
  const cellule = ([v, texte, forme, complement]: CelluleCompacte): CelluleLue => ({ valeur: valeur(v), texte: texte ?? (typeof v === "string" ? v : ""), ...compact.formes[forme], formule: null, lien: null, note: null, mfc: null, ...complement });
  return { revue: compact.revue, tableaux: Object.fromEntries(Object.entries(compact.compacts).map(([cle, t]) => [cle, { ...t, lignes: t.lignes.map((l) => ({ ...l, cellules: l.cellules.map(cellule) })) }])) };
}

/** JSON à embarquer dans une balise <script> : tout « < » est échappé, ce qui neutralise « </script> » et « <!-- ». */
export const jsonEmbarque = (instantane: Instantane): string => JSON.stringify(compacter(instantane)).replace(/</g, "\\u003c");

/** Script classique, exécuté pendant la lecture de la page, donc avant le module de l'application : il remplace l'instantané compact par l'instantané déplié, « < » échappé pour qu'une page figée se fige à nouveau sans casser sa balise. */
export const scriptDeDepliage = (): string => `(function () { var balise = document.getElementById("instantane"); balise.textContent = JSON.stringify((${deplier.toString()})(JSON.parse(balise.textContent))).replace(/</g, "\\\\u003c"); })();`.replace(/<\/script/gi, "<\\/script");

/** Page telle qu'elle a été chargée : attributs de `<html>` et de `<body>`, contenu de `<head>`, enfants de `<body>` (racine encore vide), sans l'instantané d'une page déjà figée. */
export interface PageChargee { attributs: [string, string][]; tete: string; attributsCorps: [string, string][]; corps: string[] }

/** Posés sur `<html>` par le script de tête d'après les préférences de qui exporte : la page figée les recalcule chez qui l'ouvre. */
const POSES_AU_CHARGEMENT = new Set(["data-habillage", "data-mouvement"]);
const NOTRES = new Set(["instantane", "instantane-depli"]);

function retenirPage(document: Document): PageChargee {
  const paires = (e: Element): [string, string][] => [...e.attributes].map((a) => [a.name, a.value]);
  return { attributs: paires(document.documentElement).filter(([nom]) => !POSES_AU_CHARGEMENT.has(nom)), tete: document.head.innerHTML, attributsCorps: paires(document.body), corps: [...document.body.children].filter((e) => !NOTRES.has(e.id)).map((e) => e.outerHTML) };
}

// Retenue à l'évaluation du module, avant le premier rendu de l'application : ni menu, ni fenêtre, ni bulle, ni classe de transition, ni mode épuré n'y ont encore rien posé. Hors navigateur (essais), il n'y a pas de page.
const chargees = new WeakMap<Document, PageChargee>();
if (typeof document !== "undefined") chargees.set(document, retenirPage(document));

const enAttributs = (paires: [string, string][]) => paires.map(([nom, valeur]) => ` ${nom}="${valeur.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}"`).join("");

/** Page figée assemblée depuis la page chargée : son en-tête et son corps d'origine, puis l'instantané et son script de dépliage. */
export function assembler(page: PageChargee, instantane: Instantane): string {
  const donnees = `<script id="instantane" type="application/json">${jsonEmbarque(instantane)}</script>`;
  const depli = `<script id="instantane-depli">${scriptDeDepliage()}</script>`;
  return `<!DOCTYPE html>\n<html${enAttributs(page.attributs)}><head>${page.tete}</head><body${enAttributs(page.attributsCorps)}>${page.corps.join("")}${donnees}${depli}</body></html>`;
}

/** Page HTML autonome de la revue ouverte : la page telle qu'elle a été chargée (aucun état passager de la page vivante), son instantané embarqué dans <script id="instantane" type="application/json">. */
export function pageFigee(instantane: Instantane, document: Document): string {
  const page = chargees.get(document);
  if (!page) throw new Error("Page figée\u00a0: la page n'a pas été retenue à son chargement.");
  return assembler(page, instantane);
}
