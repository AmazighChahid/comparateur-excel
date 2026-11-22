// Lecture de la structure du classeur dans l'archive : parties (noms sans casse), relations, onglets, chaînes, cellules, et repérage des deux onglets de la revue.
import { strFromU8 } from "fflate";
import { COLONNES_REVUE, TITRE_PARAM } from "./onglets";
import { attribut, texteRelu } from "./xml";
import { contenu, debut, type Archive, type Entree, lireArchive } from "./zip";

export const CLASSEUR = "xl/workbook.xml";
export const LIENS = "xl/_rels/workbook.xml.rels";
export const TYPES = "[Content_Types].xml";
export const RELATIONS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

/** Classeur ouvert : ses entrées par nom de partie en minuscules (les noms de partie OPC ne distinguent pas la casse). */
export interface Classeur { archive: Archive; parNom: Map<string, Entree>; chaines: string[] | null }
/** Relation d'une partie ; `cible` : chemin de la partie visée dans l'archive ; `balise` : élément brut. */
export interface Relation { id: string; type: string; cible: string; balise: string }
/** Onglet ; `id` : son sheetId, `partie` : sa feuille. */
export interface Onglet { nom: string; id: string; partie: string }
/** Onglet lisible de la revue : sa feuille, la partie et l'élément de son tableau. */
export interface Lisible { onglet: Onglet; table: string; balise: string }

export function ouvrir(octets: Uint8Array): Classeur {
  const archive = lireArchive(octets);
  return { archive, parNom: new Map(archive.entrees.map((e) => [e.nom.toLowerCase(), e])), chaines: null };
}

export const existe = (c: Classeur, nom: string) => c.parNom.has(nom.toLowerCase());

/** Nom exact, dans l'archive, d'une partie désignée sans égard à la casse. */
export function nomExact(c: Classeur, nom: string): string {
  const e = c.parNom.get(nom.toLowerCase());
  if (!e) throw new Error(`Classeur sans partie ${nom} : ce n'est pas un classeur Excel lisible.`);
  return e.nom;
}

export function lire(c: Classeur, nom: string): string {
  const e = c.parNom.get(nom.toLowerCase());
  if (!e) throw new Error(`Classeur sans partie ${nom} : ce n'est pas un classeur Excel lisible.`);
  return strFromU8(contenu(c.archive, e));
}

export function exiger(balise: string, nom: string, partie: string): string {
  const valeur = attribut(balise, nom);
  if (valeur === null) throw new Error(`Partie ${partie} : attribut ${nom} absent de ${balise}.`);
  return valeur;
}

/** Chemin dans l'archive d'une cible de relation, absolue (« /xl/… ») ou relative au dossier de la partie source. */
function resoudre(dossier: string, cible: string): string {
  const chemin: string[] = [];
  for (const segment of (cible.startsWith("/") ? cible.slice(1) : dossier + cible).split("/")) {
    if (segment === "..") chemin.pop();
    else if (segment !== ".") chemin.push(segment);
  }
  return chemin.join("/");
}

export const dossierDe = (partie: string) => partie.slice(0, partie.lastIndexOf("/") + 1);
export const liensDe = (partie: string) => `${dossierDe(partie)}_rels/${partie.slice(partie.lastIndexOf("/") + 1)}.rels`;

/** Relations d'une partie, lues dans `texte` (ses liens, déjà lus) ou dans l'archive ; aucune si elle n'a pas de liens. */
export function relations(c: Classeur, source: string, texte?: string): Relation[] {
  const partie = liensDe(source);
  if (texte === undefined && !existe(c, partie)) return [];
  return [...(texte ?? lire(c, partie)).matchAll(/<Relationship\b[^>]*>/g)].map(([balise]) => ({ id: exiger(balise, "Id", partie), type: exiger(balise, "Type", partie), cible: resoudre(dossierDe(source), exiger(balise, "Target", partie)), balise }));
}

/** Préfixe du namespace des relations dans `workbook.xml` (« r » chez Excel) ; null pour un classeur OOXML strict. */
export const prefixe = (classeur: string): string | null => new RegExp(`xmlns:([\\w.-]+)="${RELATIONS}"`).exec(classeur)?.[1] ?? null;

export function prefixeExige(classeur: string): string {
  const r = prefixe(classeur);
  if (r === null) throw new Error(`Partie ${CLASSEUR} : namespace des relations non déclaré (classeur OOXML strict ?) : enregistrer le classeur au format « Classeur Excel (.xlsx) ».`);
  return r;
}

export function onglets(classeur: string, liens: Relation[]): Onglet[] {
  const r = prefixeExige(classeur);
  return [...classeur.matchAll(/<sheet\b[^>]*>/g)].map(([balise]) => {
    const id = exiger(balise, `${r}:id`, CLASSEUR);
    const lien = liens.find((l) => l.id === id);
    if (!lien) throw new Error(`Partie ${CLASSEUR} : l'onglet de ${balise} renvoie à la relation ${id}, absente de ${LIENS}.`);
    return { nom: exiger(balise, "name", CLASSEUR), id: exiger(balise, "sheetId", CLASSEUR), partie: lien.cible };
  });
}

/** Excel tient pour identiques deux noms d'onglet, de tableau ou de partie qui ne diffèrent que par la casse. */
export const meme = (a: string, b: string) => a.toLocaleLowerCase() === b.toLocaleLowerCase();

const texteRiche = (xml: string) => [...xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, "").matchAll(/<t\b[^>]*?(?:\/>|>([\s\S]*?)<\/t>)/g)].map(([, t]) => texteRelu(t ?? "")).join("");

/** Chaînes partagées, lues une fois : runs concaténés, phonétique écartée. */
function chaines(c: Classeur): string[] {
  if (c.chaines) return c.chaines;
  const lien = relations(c, CLASSEUR).find((l) => l.type.endsWith("/sharedStrings"));
  c.chaines = lien && existe(c, lien.cible) ? [...lire(c, lien.cible).matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)].map(([, contenu]) => texteRiche(contenu ?? "")) : [];
  return c.chaines;
}

/** Texte d'une cellule `<c>` : chaîne en ligne, partagée, ou valeur. */
export function texteCellule(c: Classeur, attributs: string, contenu: string, ou: string): string {
  const type = attribut(attributs, "t");
  if (type === "inlineStr") return texteRiche(contenu);
  const valeur = /<v>([\s\S]*?)<\/v>/.exec(contenu)?.[1] ?? "";
  if (type !== "s") return texteRelu(valeur);
  const liste = chaines(c);
  if (!(Number(valeur) in liste)) throw new Error(`${ou} : chaîne partagée ${valeur} absente.`);
  return liste[Number(valeur)];
}

export const CELLULE = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;

/** Texte de A1, lu sur la seule première ligne de la feuille ; null si A1 est vide. */
function a1(c: Classeur, partie: string): string | null {
  const e = c.parNom.get(partie.toLowerCase());
  if (!e) return null;
  const ligne = /<sheetData\b[^>]*>\s*<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/.exec(debut(c.archive, e, (t) => /<\/row>|<\/sheetData>|<sheetData\/>/.test(t)));
  const cellule = /^<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/.exec(ligne?.[1] ?? "");
  return cellule && attribut(cellule[1], "r") === "A1" ? texteCellule(c, cellule[1], cellule[2] ?? "", `Feuille ${partie}, cellule A1`) : null;
}

/** Onglet lisible de la revue : celui qui porte un tableau `T_Revue` (ou `T_Revue_2`…) qui a gardé au moins la moitié de nos en-têtes, quel que soit son nom. */
export function ongletLisible(c: Classeur, liste: Onglet[]): Lisible | null {
  const titres = COLONNES_REVUE.map((k) => k.titre);
  for (const onglet of liste) {
    for (const lien of relations(c, onglet.partie).filter((l) => l.type.endsWith("/table") && existe(c, l.cible))) {
      const xml = lire(c, lien.cible);
      const balise = /<table\b[^>]*>/.exec(xml)?.[0] ?? "";
      const colonnes = [...xml.matchAll(/<tableColumn\b[^>]*>/g)].map(([b]) => attribut(b, "name") ?? "");
      if (/^T_Revue(_?\d+)?$/i.test(attribut(balise, "name") ?? "") && 2 * titres.filter((t) => colonnes.includes(t)).length >= titres.length) return { onglet, table: nomExact(c, lien.cible), balise };
    }
  }
  return null;
}

/** Onglet `Revue_Param` : celui dont A1 porte notre titre, quel que soit son nom ; `sauf` : onglet à ne pas lire. */
export const ongletParam = (c: Classeur, liste: Onglet[], sauf: Onglet | null): Onglet | null => liste.find((o) => o !== sauf && a1(c, o.partie) === TITRE_PARAM) ?? null;

/** Plage « A3:R10 » en bornes numériques : colonnes et lignes, de 1. */
export function bornes(plage: string): { c1: number; l1: number; c2: number; l2: number } {
  const [d, f] = plage.split(":").map(cellule);
  return { c1: d.colonne, l1: d.ligne, c2: (f ?? d).colonne, l2: (f ?? d).ligne };
}

export function cellule(ref: string): { colonne: number; ligne: number } {
  const m = /^\$?([A-Z]+)\$?(\d+)$/i.exec(ref);
  if (!m) throw new Error(`Référence de cellule illisible : « ${ref} ».`);
  return { colonne: [...m[1].toUpperCase()].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0), ligne: Number(m[2]) };
}
