// Lecture d'un classeur Excel : liste de ses tableaux structurés, puis lecture d'un tableau en modèle prêt à afficher et à comparer. ExcelJS ne fait que lire.
import * as ExcelJS from "exceljs";
import { strFromU8, strToU8 } from "fflate";
import { ecrireArchive, lireArchive as lireZip } from "../revue/zip";
import type { CelluleLue, ClasseurOuvert, ColonneLue, LigneLue, ResumeTableau, StyleCellule, TableauLu } from "../types";
import { lettreColonne, lirePlage } from "./adresses";
import { lireBandeau } from "./bandeau";
import { lireFeuille } from "./feuilleXml";
import type { Lecteur } from "./formules";
import { preparerMfc } from "./mfc";
import { cleCouleur, styleCellule, type Contexte, type Couche, type StyleXl } from "./styles";
import { fabriquerStyleTableau, type Position } from "./stylesTableau";
import { contenu, formatDe, natureDe, texteDe, valeurCellule } from "./valeurs";
import { lireArchive, texte, type Archive, type TableXml } from "./xml";

// ExcelJS charge aussi un Uint8Array (JSZip) ; sa déclaration ne promet qu'un Buffer de Node.
declare module "exceljs" {
  interface Xlsx {
    load(octets: Uint8Array): Promise<Workbook>;
  }
}

/** Partie du classeur ouvert propre au module : `ClasseurOuvert.interne`. */
class Interne {
  constructor(readonly classeur: ExcelJS.Workbook, readonly archive: Archive) {}
}

/** Largeur d'une colonne, règle d'Excel : chiffre de 9 px de la police par défaut (Aptos Narrow 11) sur l'écran à 125 % du poste, ramené en pixels CSS (× 0,8 = 4 / 5) ; sans largeur : 64 px. */
const largeur = (w: number | undefined): number => (w ? (Math.trunc(((256 * w + Math.trunc(128 / 9)) / 256) * 9) * 4) / 5 : 64);
const pixels = (points: number): number => Math.round((points * 96) / 72);

/** Lignes de données : ni l'en-tête, ni le total, ni la ligne d'insertion d'un tableau vide. */
const nbDonnees = (t: TableXml): number => {
  const p = lirePlage(t.plage);
  return p.l2 - p.l1 + 1 - Number(t.entete) - Number(t.total) - Number(t.insertion);
};

const resumer = (t: TableXml): ResumeTableau => ({ nom: t.nom, feuille: t.feuille, plage: t.plage, lignes: nbDonnees(t), colonnes: t.colonnes });

/** Copie remise à ExcelJS, filtres des tableaux vidés : ExcelJS 4.4 s'arrête sur un critère qu'il ne connaît pas (dates groupées par mois…). Le filtre reste lu dans l'archive d'origine (`TableXml.filtre`). */
function sansFiltres(octets: Uint8Array, archive: Archive): Uint8Array {
  const remplacees = new Map<string, Uint8Array | null>();
  for (const [chemin, partie] of Object.entries(archive.parties)) {
    if (!chemin.startsWith("xl/tables/")) continue;
    const xml = strFromU8(partie), vide = xml.replace(/<filterColumn\b([^>]*[^/])>[\s\S]*?<\/filterColumn>/g, "<filterColumn$1/>");
    if (vide !== xml) remplacees.set(chemin, strToU8(vide));
  }
  return remplacees.size ? ecrireArchive(lireZip(octets), remplacees, []) : octets;
}

/** Charge le classeur et liste ses tableaux structurés dans l'ordre des feuilles. */
export async function ouvrirClasseur(nom: string, octets: Uint8Array): Promise<ClasseurOuvert> {
  // Un classeur chiffré n'est pas une archive zip mais un fichier composé (signature D0 CF 11 E0).
  if ([0xd0, 0xcf, 0x11, 0xe0].every((o, i) => octets[i] === o)) throw new Error(`Classeur illisible : ${nom} — il est protégé par un mot de passe`);
  try {
    const archive = lireArchive(octets);
    const classeur = new ExcelJS.Workbook();
    await classeur.xlsx.load(sansFiltres(octets, archive));
    return { nom, octets, tableaux: archive.tableaux.map(resumer), interne: new Interne(classeur, archive) };
  } catch (e) {
    throw new Error(`Classeur illisible : ${nom} — ${e instanceof Error ? e.message : String(e)}`);
  }
}

/** Tableau complet ; `limite` borne le nombre de lignes de données lues (aperçu), la MFC restant calculée sur toutes ses plages. */
export function lireTableau(classeur: ClasseurOuvert, nom: string, limite?: number): TableauLu {
  const interne = classeur.interne;
  if (!(interne instanceof Interne)) throw new Error(`Classeur ${classeur.nom} : non ouvert par ouvrirClasseur.`);
  const { archive } = interne;
  const table = archive.tableaux.find((t) => t.nom === nom);
  if (!table) throw new Error(`Tableau « ${nom} » absent du classeur ${classeur.nom} ; tableaux présents : ${archive.tableaux.map((t) => t.nom).join(", ") || "aucun"}.`);
  const feuille = interne.classeur.getWorksheet(table.feuille);
  if (!feuille) throw new Error(`Classeur ${classeur.nom} : feuille « ${table.feuille} » du tableau « ${nom} » introuvable.`);

  const avertissements = new Set<string>();
  const ctx: Contexte = { theme: archive.theme, clePolice: cleCouleur(archive.couleurPolice), avertir: (m) => avertissements.add(m) };
  const date1904 = !!interne.classeur.properties.date1904;
  const hauteurParDefaut = feuille.properties.defaultRowHeight || 15;
  const hauteur = (l: number) => pixels(feuille.getRow(l).height || hauteurParDefaut);
  const p = lirePlage(table.plage);
  const debut = p.l1 + Number(table.entete), nbLignes = nbDonnees(table);
  const { fusions, formulesLiens, regles } = lireFeuille(texte(archive.parties, table.partie));
  const styleTableau = fabriquerStyleTableau(table.style, { entete: table.entete, total: table.total, lignes: nbLignes, colonnes: table.colonnes.length }, archive, ctx);
  const lire: Lecteur = (nomFeuille, l, c) => {
    const f = nomFeuille === null ? feuille : interne.classeur.getWorksheet(nomFeuille);
    return f && l > 0 && c > 0 ? valeurCellule(f.getCell(l, c), date1904) : { t: "erreur", v: "#REF!" };
  };
  const mfc = preparerMfc({ regles, dxfs: archive.dxfs, lire, ctx, bornes: { l: feuille.rowCount, c: feuille.columnCount } }, { l1: debut, c1: p.c1, l2: debut + nbLignes - 1, c2: p.c2 });

  // Styles partagés entre cellules de même style ExcelJS et de même couche de tableau.
  const styles = new WeakMap<StyleXl, Map<Couche, StyleCellule>>();
  const AUCUNE: Couche = {};
  const style = (s: StyleXl, couche: Couche): StyleCellule => {
    let parCouche = styles.get(s);
    if (!parCouche) styles.set(s, (parCouche = new Map()));
    let resultat = parCouche.get(couche);
    if (!resultat) parCouche.set(couche, (resultat = styleCellule(s, couche, ctx)));
    return resultat;
  };

  /** Cellule de la feuille ; `position` null : hors du tableau (bandeau), sans style de tableau ni MFC. */
  const cellule = (l: number, c: number, position: Position | null): CelluleLue => {
    const xl = feuille.getCell(l, c);
    const s: StyleXl = xl.style;
    const format = formatDe(s.numFmt);
    const { valeur, formule, lien, note } = contenu(xl, date1904, formulesLiens);
    return { valeur, nature: natureDe(valeur, format), texte: texteDe(valeur, format), format, formule, lien, note, style: style(s, position ? styleTableau.couche(position) : AUCUNE), mfc: position?.zone === "donnees" ? mfc(l, c, valeur) : null };
  };

  const colonnes: ColonneLue[] = table.colonnes.map((nomColonne, j) => {
    const c = p.c1 + j, colonne = feuille.getColumn(c);
    // Tableau sans ligne d'en-tête : l'en-tête est le nom de la colonne, sans mise en forme.
    const entete: CelluleLue = table.entete ? cellule(p.l1, c, { zone: "entete", ligne: 0, colonne: j }) : { valeur: { t: "texte", v: nomColonne }, nature: "texte", texte: nomColonne, format: "General", formule: null, lien: null, note: null, style: style({}, AUCUNE), mfc: null };
    return { nom: nomColonne, lettre: lettreColonne(c), largeur: largeur(colonne.width), masquee: !!colonne.hidden, niveau: colonne.outlineLevel ?? 0, entete, total: table.total ? cellule(p.l2, c, { zone: "total", ligne: 0, colonne: j }) : null };
  });

  // Filtre actif : le fichier ne dit pas quelle ligne il masque ; une ligne masquée hors groupe est réputée filtrée et rendue visible.
  if (table.filtre) ctx.avertir("Le filtre posé dans Excel n'est pas repris : toutes les lignes sont affichées.");
  const lignes: LigneLue[] = [];
  for (let i = 0; i < Math.min(limite ?? nbLignes, nbLignes); i++) {
    const l = debut + i, rangee = feuille.getRow(l), niveau = rangee.outlineLevel ?? 0;
    lignes.push({ numero: l, hauteur: hauteur(l), masquee: !!rangee.hidden && !(table.filtre && niveau === 0), niveau, cellules: table.colonnes.map((_, j) => cellule(l, p.c1 + j, { zone: "donnees", ligne: i, colonne: j })) });
  }

  const vue = (feuille.views ?? []).find((v) => v.state === "frozen");
  const figees = vue && "xSplit" in vue ? vue.xSplit ?? 0 : 0;
  const plan = feuille.properties.outlineProperties;
  return {
    classeur: classeur.nom, nom: table.nom, feuille: table.feuille, plage: table.plage, colonnes, lignes,
    bandeau: lireBandeau(feuille, p, fusions, date1904, (l, c) => cellule(l, c, null), hauteur),
    hauteurEntete: table.entete ? hauteur(p.l1) : 0, hauteurTotal: table.total ? hauteur(p.l2) : null, bandes: styleTableau.bandes,
    colonnesFigees: Math.min(table.colonnes.length, Math.max(0, figees - p.c1 + 1)),
    syntheseDessous: plan?.summaryBelow !== false, syntheseDroite: plan?.summaryRight !== false,
    avertissements: [...avertissements],
  };
}
