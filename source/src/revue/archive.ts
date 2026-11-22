// Revue dans le classeur principal : onglet lisible et `Revue_Param` réécrits en place ou ajoutés, toute autre partie copiée octet pour octet ; relecture de la revue et des retouches de l'utilisateur.
import { strToU8 } from "fflate";
import type { LigneRevue, Revue } from "../types";
import { bornes, cellule, CELLULE, CLASSEUR, existe, LIENS, liensDe, lire, meme, nomExact, ongletLisible, ongletParam, onglets, ouvrir, prefixe, prefixeExige, relations, texteCellule, TYPES, type Classeur, type Onglet } from "./classeur";
import { depuisJson, versJson } from "./etat";
import { CALCULEES, colonnesTable, COLONNES_REVUE, donneesParam, ENTETE, TITRE_REF, donneesRevue, feuilleParam, feuilleRevue, liensFeuilleRevue, plageRevue, tableRevue } from "./onglets";
import { stylesRevue } from "./styles";
import { attribut, echapper, verifierXml } from "./xml";
import { ecrireArchive } from "./zip";

const RELATIONS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml";

type Donnees = { sheetData: string; dimension: string };
/** Parties réécrites (null = retirée) ou ajoutées, par nom exact : lues avant celles de l'archive. */
interface Edition { c: Classeur; textes: Map<string, string | null> }

const cle = (ed: Edition, nom: string) => (existe(ed.c, nom) ? nomExact(ed.c, nom) : nom);

function texte(ed: Edition, nom: string): string {
  const t = ed.textes.get(cle(ed, nom));
  if (t === null) throw new Error(`Partie ${nom} retirée puis relue.`);
  return t ?? lire(ed.c, nom);
}

const poser = (ed: Edition, nom: string, t: string | null) => ed.textes.set(cle(ed, nom), t);
const pris = (ed: Edition, nom: string) => existe(ed.c, nom) || [...ed.textes.keys()].some((k) => meme(k, nom));

function remplacerUn(xml: string, motif: RegExp, par: (trouve: string) => string, partie: string, quoi: string): string {
  if (!motif.test(xml)) throw new Error(`Partie ${partie} : ${quoi} introuvable.`);
  return xml.replace(motif, par);
}

/** Feuille existante : seules ses données et sa dimension changent ; mise en page, colonnes, relations restent. */
const remplir = (xml: string, donnees: Donnees, partie: string) => remplacerUn(xml, /<sheetData\b[^>]*?(?:\/>|>[\s\S]*?<\/sheetData>)/, () => donnees.sheetData, partie, "<sheetData>").replace(/<dimension\b[^>]*\/>/, () => donnees.dimension);

/** Une plage croise la zone du tableau : nos colonnes, de la ligne d'en-tête jusqu'en bas, quelle que soit la hauteur à venir. */
const dansZone = (plage: string) => bornes(plage).c1 <= COLONNES_REVUE.length && bornes(plage).l2 >= ENTETE;
const FUSIONS = /<mergeCells\b[^>]*>([\s\S]*?)<\/mergeCells>/;

/** Fusions de l'utilisateur qui croisent la zone du tableau : Excel répare un tableau posé sur une fusion. */
const fusionsDansZone = (feuille: string) => [...(FUSIONS.exec(feuille)?.[1] ?? "").matchAll(/<mergeCell\b[^>]*>/g)].map(([b]) => attribut(b, "ref") ?? "").filter(dansZone);

/** Onglet lisible : fusions de la zone retirées, marque de filtre actif (`sheetPr filterMode`) retirée avec le filtre. */
function nettoyerFeuille(xml: string): string {
  const sansFiltre = xml.replace(/(<sheetPr\b[^>]*?)\sfilterMode="[^"]*"/, "$1");
  const gardees = [...(FUSIONS.exec(sansFiltre)?.[1] ?? "").matchAll(/<mergeCell\b[^>]*>/g)].map(([b]) => b).filter((b) => !dansZone(attribut(b, "ref") ?? ""));
  return sansFiltre.replace(FUSIONS, (tout, interieur: string) => (gardees.length === [...interieur.matchAll(/<mergeCell\b/g)].length ? tout : gardees.length ? `<mergeCells count="${gardees.length}">${gardees.join("")}</mergeCells>` : ""));
}

/** Tableau existant : plage, filtre, tri, ligne de total et colonnes remis aux nôtres ; nom, style et identifiants restent. */
function remplirTable(xml: string, lignes: number, partie: string): string {
  const plage = plageRevue(lignes);
  const ouverture = remplacerUn(xml, /<table\b[^>]*>/, (b) => b.replace(/(\sref=")[^"]*"/, `$1${plage}"`).replace(/\stotalsRowCount="[^"]*"/, ""), partie, "<table>");
  const filtre = ouverture.replace(/<autoFilter\b[^>]*?(?:\/>|>[\s\S]*?<\/autoFilter>)/, () => `<autoFilter ref="${plage}"/>`).replace(/<sortState\b[^>]*?(?:\/>|>[\s\S]*?<\/sortState>)/, "");
  return remplacerUn(filtre, /<tableColumns\b[^>]*>[\s\S]*?<\/tableColumns>/, () => colonnesTable(), partie, "<tableColumns>");
}

/** Retire de `calcChain.xml` les renvois vers les feuilles réécrites ; la partie vide part avec sa relation et son type. */
function oublierCalculs(ed: Edition, feuilles: string[]): void {
  const lien = relations(ed.c, CLASSEUR, texte(ed, LIENS)).find((l) => l.type.endsWith("/calcChain"));
  if (!lien || !feuilles.length || !existe(ed.c, lien.cible)) return;
  const xml = texte(ed, lien.cible);
  const cellules = [...xml.matchAll(/<c\b[^>]*\/>/g)].map(([b]) => b);
  let feuille = "0";
  const gardees = cellules.flatMap((b) => {
    const i = attribut(b, "i");
    feuille = i ?? feuille;
    // Un renvoi sans `i` hérite de la feuille du précédent : celle-ci est écrite pour ne pas changer d'héritage.
    return feuilles.includes(feuille) ? [] : [i === null ? b.replace(/^<c\b/, `<c i="${feuille}"`) : b];
  });
  if (gardees.length === cellules.length) return;
  if (gardees.length) {
    poser(ed, lien.cible, xml.replace(/(<calcChain\b[^>]*>)[\s\S]*<\/calcChain>/, (_, debut: string) => debut + gardees.join("") + "</calcChain>"));
    return;
  }
  poser(ed, lien.cible, null);
  poser(ed, LIENS, texte(ed, LIENS).replace(lien.balise, ""));
  const type = [...texte(ed, TYPES).matchAll(/<Override\b[^>]*>/g)].find(([b]) => meme(attribut(b, "PartName") ?? "", `/${lien.cible}`));
  if (type) poser(ed, TYPES, texte(ed, TYPES).replace(type[0], ""));
}

function inserer(texteXml: string, avant: string, ajout: string, partie: string): string {
  const i = texteXml.lastIndexOf(avant);
  if (i < 0) throw new Error(`Partie ${partie} : ${avant} introuvable.`);
  return texteXml.slice(0, i) + ajout + texteXml.slice(i);
}

/** Premier nom libre (sans casse) : `premier`, puis `suivant(1)`, `suivant(2)`… */
function nomLibre(noms: string[], premier: string, suivant: (k: number) => string): string {
  let nom = premier;
  for (let k = 1; noms.some((n) => meme(n, nom)); k++) nom = suivant(k);
  return nom;
}

/** Numéro suivant le plus grand des parties « dossier/baseN.xml », casse ignorée. */
function numeroLibre(ed: Edition, dossier: string, base: string): number {
  const motif = new RegExp(`^${dossier}${base}(\\d+)\\.xml$`, "i");
  return 1 + Math.max(0, ...[...ed.c.parNom.keys(), ...ed.textes.keys()].map((n) => Number(motif.exec(n)?.[1] ?? 0)));
}

function libre(ed: Edition, nom: string): string {
  if (pris(ed, nom)) throw new Error(`Partie ${nom} déjà présente dans le classeur.`);
  return nom;
}

/** Ajoute les onglets manquants (lisible, `Revue_Param` masqué) en fin de classeur, sous des noms, numéros et identifiants libres. */
function ajouter(ed: Edition, liste: Onglet[], revue: Donnees | null, lignes: number, param: Donnees | null): void {
  const classeur = texte(ed, CLASSEUR);
  const r = prefixeExige(classeur);
  const noms = liste.map((o) => o.nom);
  const nouveaux: { nom: string; partie: string; masque: boolean }[] = [];
  const types: string[] = [];
  let n = numeroLibre(ed, "xl/worksheets/", "sheet");
  if (revue) {
    const tables = [...ed.c.parNom.keys()].filter((k) => /^xl\/tables\/[^/]+\.xml$/.test(k)).map((k) => /<table\b[^>]*>/.exec(lire(ed.c, k))?.[0] ?? "");
    const nomsPris = [...tables.map((b) => attribut(b, "name") ?? ""), ...[...classeur.matchAll(/<definedName\b[^>]*>/g)].map(([b]) => attribut(b, "name") ?? "")];
    const nomTable = nomLibre(nomsPris, "T_Revue", (k) => `T_Revue_${k + 1}`);
    const table = libre(ed, `xl/tables/table${numeroLibre(ed, "xl/tables/", "table")}.xml`);
    const partie = libre(ed, `xl/worksheets/sheet${n++}.xml`);
    poser(ed, partie, feuilleRevue(revue, "rId1"));
    poser(ed, libre(ed, liensDe(partie)), liensFeuilleRevue(`../tables/${table.slice("xl/tables/".length)}`));
    poser(ed, table, tableRevue(1 + Math.max(0, ...tables.map((b) => Number(attribut(b, "id") ?? 0))), nomTable, lignes));
    nouveaux.push({ nom: nomLibre(noms, "Revue", (k) => (k === 1 ? "Revue des écarts" : `Revue des écarts (${k})`)), partie, masque: false });
    types.push(`<Override PartName="/${partie}" ContentType="${MIME}.worksheet+xml"/><Override PartName="/${table}" ContentType="${MIME}.table+xml"/>`);
  }
  if (param) {
    const partie = libre(ed, `xl/worksheets/sheet${n}.xml`);
    poser(ed, partie, feuilleParam(param));
    nouveaux.push({ nom: nomLibre(noms, "Revue_Param", (k) => `Revue_Param (${k + 1})`), partie, masque: true });
    types.push(`<Override PartName="/${partie}" ContentType="${MIME}.worksheet+xml"/>`);
  }
  const ids = relations(ed.c, CLASSEUR, texte(ed, LIENS)).map((l) => l.id);
  const sheetId = 1 + Math.max(0, ...liste.map((o) => Number(o.id)));
  const ajouts = nouveaux.map((o, k) => {
    let i = ids.length + 1;
    while (ids.includes(`rId${i}`)) i++;
    ids.push(`rId${i}`);
    return { ...o, rel: `rId${i}`, sheetId: sheetId + k };
  });
  poser(ed, CLASSEUR, inserer(classeur, "</sheets>", ajouts.map((o) => `<sheet name="${echapper(o.nom)}" sheetId="${o.sheetId}"${o.masque ? " state=\"hidden\"" : ""} ${r}:id="${o.rel}"/>`).join(""), CLASSEUR));
  poser(ed, LIENS, inserer(texte(ed, LIENS), "</Relationships>", ajouts.map((o) => `<Relationship Id="${o.rel}" Type="${RELATIONS}/worksheet" Target="${o.partie.slice("xl/".length)}"/>`).join(""), LIENS));
  poser(ed, TYPES, inserer(texte(ed, TYPES), "</Types>", types.join(""), TYPES));
}

/** Classeur complété de la revue : onglet lisible (tableau `T_Revue`) et `Revue_Param` (JSON, masqué), réécrits en place s'ils existent, ajoutés sinon. */
export function ecrireRevue(octets: Uint8Array, revue: Revue, lignes: LigneRevue[]): Uint8Array {
  const c = ouvrir(octets);
  const ed: Edition = { c, textes: new Map() };
  const classeur = lire(c, CLASSEUR);
  const liens = relations(c, CLASSEUR);
  const liste = onglets(classeur, liens);
  const lisible = ongletLisible(c, liste);
  const param = ongletParam(c, liste, lisible?.onglet ?? null);
  if ((!lisible || !param) && /<workbookProtection\b[^>]*\slockStructure="(1|true)"/.test(classeur)) throw new Error("La structure du classeur est protégée : la revue ne peut pas y être ajoutée.");
  const lienStyles = liens.find((l) => l.type.endsWith("/styles"));
  if (!lienStyles) throw new Error(`Classeur sans styles (${LIENS}) : la revue ne peut pas y être écrite.`);
  const { styles, texte: stylesNeufs } = stylesRevue(lire(c, lienStyles.cible), lienStyles.cible);
  if (stylesNeufs) poser(ed, lienStyles.cible, stylesNeufs);
  const donnees = donneesRevue(lignes, styles, new Date());
  const json = donneesParam(versJson(revue), donnees.controle);
  if (lisible) poser(ed, lisible.onglet.partie, nettoyerFeuille(remplir(lire(c, lisible.onglet.partie), donnees, lisible.onglet.partie)));
  if (lisible) poser(ed, lisible.table, remplirTable(lire(c, lisible.table), lignes.length, lisible.table));
  if (param) poser(ed, param.partie, remplir(lire(c, param.partie), json, param.partie));
  oublierCalculs(ed, [lisible?.onglet.id, param?.id].filter((id): id is string => id !== undefined));
  if (!lisible || !param) ajouter(ed, liste, lisible ? null : donnees, lignes.length, param ? null : json);
  const remplacees = new Map<string, Uint8Array | null>();
  const ajoutees: [string, Uint8Array][] = [];
  for (const [nom, t] of ed.textes) {
    if (t !== null) verifierXml(t, nom);
    if (existe(c, nom)) remplacees.set(nom, t === null ? null : strToU8(t));
    else if (t !== null) ajoutees.push([nom, strToU8(t)]);
  }
  return ecrireArchive(c.archive, remplacees, ajoutees);
}

/** Revue lue dans l'onglet `Revue_Param` (cellules A2 et suivantes) ; null si le classeur ne la porte pas. */
export function lireRevue(octets: Uint8Array): Revue | null {
  const c = ouvrir(octets);
  const classeur = lire(c, CLASSEUR);
  if (prefixe(classeur) === null) return null;
  const param = ongletParam(c, onglets(classeur, relations(c, CLASSEUR)), null);
  return param ? revueDeParam(c, param) : null;
}

/** Revue portée par l'onglet `Revue_Param` (cellules A2 et suivantes, chaînes en ligne ou partagées). */
export function revueDeParam(c: Classeur, param: Onglet): Revue {
  const tranches: string[] = [];
  for (const [, attributs, contenu] of lire(c, param.partie).matchAll(CELLULE)) {
    const ref = /^A(\d+)$/.exec(attribut(attributs, "r") ?? "");
    if (ref && Number(ref[1]) >= 2) tranches.push(texteCellule(c, attributs, contenu ?? "", `Onglet ${param.nom}, cellule A${ref[1]}`));
  }
  try {
    return depuisJson(tranches.join(""));
  } catch (e) {
    throw new Error(`Onglet ${param.nom} du classeur : ${e instanceof Error ? e.message : String(e)}`);
  }
}

const compte = (n: number, nom: string) => `${n} ${nom}${n > 1 ? "s" : ""}`;

/** Colonnes ajoutées à `T_Revue` après les premières revues : leur absence dit un onglet écrit avant elles, pas une retouche ; l'écriture les ajoute. */
const NOUVELLES = ["À suivre", TITRE_REF];

/** Écarts entre les colonnes du tableau et les nôtres : un en-tête inconnu à la place d'un des nôtres disparu est un renommage, sinon un ajout ; un des nôtres disparu sans remplaçant est une suppression. */
function colonnesRetouchees(colonnes: string[], nom: string): string[] {
  const titres = COLONNES_REVUE.map((k) => k.titre);
  const renommage = (i: number) => i < titres.length && !colonnes.includes(titres[i]);
  const changees = colonnes.flatMap((t, i) => (titres.includes(t) ? [] : [renommage(i) ? `colonne « ${titres[i]} » de ${nom} renommée en « ${t} »` : `colonne « ${t} » ajoutée à ${nom}`]));
  const supprimees = titres.filter((t, i) => !colonnes.includes(t) && !NOUVELLES.includes(t) && (colonnes[i] === undefined || titres.includes(colonnes[i]))).map((t) => `colonne « ${t} » retirée de ${nom}`);
  return [...changees, ...supprimees];
}

/** Valeurs écrites dans les colonnes calculées de `T_Revue`, par Réf., lues en colonne B de `Revue_Param` ; null pour un onglet écrit avant ce repère. */
function controleDe(c: Classeur, param: Onglet): Record<string, string[]> | null {
  const tranches: string[] = [];
  for (const [, attributs, contenu] of lire(c, param.partie).matchAll(CELLULE)) {
    const ref = /^B(\d+)$/.exec(attribut(attributs, "r") ?? "");
    if (ref && Number(ref[1]) >= 2) tranches.push(texteCellule(c, attributs, contenu ?? "", `Onglet ${param.nom}, cellule B${ref[1]}`));
  }
  if (!tranches.length) return null;
  let lu: unknown;
  try {
    lu = JSON.parse(tranches.join(""));
  } catch (e) {
    throw new Error(`Onglet ${param.nom}, colonne B (valeurs écrites dans T_Revue) illisible : ${e instanceof Error ? e.message : String(e)}`);
  }
  if (typeof lu !== "object" || lu === null || Array.isArray(lu)) throw new Error(`Onglet ${param.nom}, colonne B : objet JSON attendu.`);
  return Object.fromEntries(Object.entries(lu).filter((e): e is [string, string[]] => Array.isArray(e[1]) && e[1].every((x) => typeof x === "string")));
}

/** Cellule inchangée depuis l'écriture : nombres comparés en valeur (Excel peut les réécrire autrement), textes à l'identique, sauts de ligne d'Excel ramenés. */
function inchangee(ecrite: string, lue: string): boolean {
  const [a, b] = [Number(ecrite), Number(lue)];
  if (ecrite.trim() && lue.trim() && Number.isFinite(a) && Number.isFinite(b)) return Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a));
  return ecrite === lue.replace(/\r\n?/g, "\n");
}

/** Par titre de colonne calculée : nombre de cellules retouchées à la main depuis l'écriture, lignes retrouvées par leur Réf. */
function valeursRetouchees(c: Classeur, feuille: string, noms: string[], zone: ReturnType<typeof bornes>, controle: Record<string, string[]>, ou: string): Map<string, number> {
  const cellules = new Map<string, string>();
  for (const [, attributs, contenu] of feuille.matchAll(CELLULE)) {
    const ref = attribut(attributs, "r");
    if (!ref) continue;
    const { colonne, ligne } = cellule(ref);
    if (ligne > zone.l1 && ligne <= zone.l2) cellules.set(`${ligne}:${colonne}`, texteCellule(c, attributs, contenu ?? "", `${ou}, cellule ${ref}`));
  }
  const texte = (ligne: number, titre: string) => (noms.includes(titre) ? cellules.get(`${ligne}:${zone.c1 + noms.indexOf(titre)}`) ?? "" : null);
  const titres = CALCULEES.map((champ) => COLONNES_REVUE.find((k) => k.champ === champ)?.titre ?? "");
  const comptes = new Map<string, number>();
  for (let ligne = zone.l1 + 1; ligne <= zone.l2; ligne++) {
    const ecrites = controle[texte(ligne, TITRE_REF) ?? ""];
    if (!ecrites) continue;
    titres.forEach((titre, i) => {
      const lue = texte(ligne, titre);
      if (lue !== null && !inchangee(ecrites[i] ?? "", lue)) comptes.set(titre, (comptes.get(titre) ?? 0) + 1);
    });
  }
  return comptes;
}

/** Ce que l'utilisateur a changé dans l'onglet lisible et qu'une écriture remettrait ou retirerait ; vide si rien. */
export function retouchesDeRevue(octets: Uint8Array): string[] {
  const c = ouvrir(octets);
  const classeur = lire(c, CLASSEUR);
  if (prefixe(classeur) === null) return [];
  const liste = onglets(classeur, relations(c, CLASSEUR));
  const lisible = ongletLisible(c, liste);
  if (!lisible) return [];
  const nom = attribut(lisible.balise, "name") ?? "";
  const noms = [...lire(c, lisible.table).matchAll(/<tableColumn\b[^>]*>/g)].map(([b]) => attribut(b, "name") ?? "");
  const colonnes = colonnesRetouchees(noms, nom);
  const total = Number(attribut(lisible.balise, "totalsRowCount") ?? 0) > 0 ? [`ligne de total ajoutée à ${nom}`] : [];
  const feuille = lire(c, lisible.onglet.partie);
  const formules = (feuille.match(/<f\b/g) ?? []).length;
  const zone = bornes(attribut(lisible.balise, "ref") ?? "A1");
  const hors = [...feuille.matchAll(CELLULE)].filter(([, a, contenu]) => {
    const ref = attribut(a, "r") ?? "A1";
    const { colonne, ligne } = cellule(ref);
    return ref !== "A1" && /<(v|f|is)\b/.test(contenu ?? "") && (colonne < zone.c1 || colonne > zone.c2 || ligne < zone.l1 || ligne > zone.l2);
  }).length;
  const fusions = fusionsDansZone(feuille).map((ref) => `cellules fusionnées ${ref} sur la zone du tableau`);
  const param = ongletParam(c, liste, lisible.onglet);
  const controle = param ? controleDe(c, param) : null;
  const retouchees = controle ? [...valeursRetouchees(c, feuille, noms, zone, controle, `Onglet ${lisible.onglet.nom}`)].map(([titre, n]) => (n > 1 ? `${n} valeurs retouchées dans la colonne « ${titre} » : elles seront réécrites` : `1 valeur retouchée dans la colonne « ${titre} » : elle sera réécrite`)) : [];
  return [...colonnes, ...total, ...(formules ? [compte(formules, "formule")] : []), ...(hors ? [`${compte(hors, "cellule")} remplie${hors > 1 ? "s" : ""} hors du tableau`] : []), ...fusions, ...retouchees];
}
