// Contenu XML des onglets de la revue : données de l'onglet lisible (mention, tableau `T_Revue`), du tableau, de `Revue_Param` ; parties neuves quand l'onglet manque.
import type { LigneRevue } from "../types";
import { echapper, texteCellule } from "./xml";

export const TITRE_PARAM = "Comparateur Excel — revue (ne pas modifier)";
/** Longueur maximale d'une tranche du JSON : une cellule d'Excel en tient 32 767 caractères. */
const TRANCHE = 30000;
/** Texte d'une cellule de `T_Revue` au-delà duquel il est coupé ; le texte entier reste dans `Revue_Param`. */
const BORNE = 32000;
const SUITE = "… (suite dans l'outil)";
/** Ligne d'en-tête du tableau : la ligne 1 porte la mention, la 2 reste vide. */
export const ENTETE = 3;

const DECLARATION = "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\r\n";
const FEUILLE = "<worksheet xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\" xmlns:r=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships\">";

/** Colonne technique de `T_Revue` : l'ancre de chaque ligne, lue par la reprise d'un onglet modifié dans Excel. */
export const TITRE_REF = "Réf. (outil, ne pas modifier)";

/** Colonnes de `T_Revue`, dans l'ordre : champ de la ligne, en-tête, largeur en caractères (en-tête et bouton de filtre compris). */
export const COLONNES_REVUE: { champ: keyof LigneRevue; titre: string; largeur: number }[] = [{ champ: "tableau", titre: "Tableau", largeur: 16 }, { champ: "pivot", titre: "Pivot", largeur: 16 }, { champ: "colonne", titre: "Colonne", largeur: 20 }, { champ: "principal", titre: "Version principale", largeur: 21 }, { champ: "version", titre: "Version comparée", largeur: 20 }, { champ: "nature", titre: "Nature", largeur: 20 }, { champ: "avant", titre: "Valeur comparée", largeur: 19 }, { champ: "apres", titre: "Valeur principale", largeur: 19 }, { champ: "ecart", titre: "Écart", largeur: 16 }, { champ: "delta", titre: "Écart (valeur)", largeur: 16 }, { champ: "relatif", titre: "Écart (%)", largeur: 12 }, { champ: "lecture", titre: "Lecture", largeur: 13 }, { champ: "significatif", titre: "Significatif", largeur: 14 }, { champ: "cause", titre: "Cause", largeur: 13 }, { champ: "statut", titre: "Statut", largeur: 13 }, { champ: "commentaire", titre: "Commentaire", largeur: 60 }, { champ: "auteur", titre: "Auteur", largeur: 16 }, { champ: "date", titre: "Date", largeur: 18 }, { champ: "suivi", titre: "À suivre", largeur: 12 }, { champ: "ref", titre: TITRE_REF, largeur: 12 }];
const DERNIERE = String.fromCharCode(64 + COLONNES_REVUE.length);

/** Indices dans `cellXfs` des styles de l'écart en valeur, de l'écart en %, du commentaire et de la Réf. (petite, en gris). */
export interface Styles { valeur: number; relatif: number; commentaire: number; ref: number }

const deux = (n: number) => String(n).padStart(2, "0");

/** Date en « AAAA-MM-JJ HH:MM », heure locale. */
export function dateLisible(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) throw new Error(`Date de commentaire illisible : « ${iso} » (attendu : ISO 8601).`);
  return `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())} ${deux(d.getHours())}:${deux(d.getMinutes())}`;
}

/** Texte borné à `BORNE` caractères, sans couper une paire de substitution. */
export function borne(texte: string): string {
  if (texte.length <= BORNE) return texte;
  const fin = texte.charCodeAt(BORNE - 1) >= 0xd800 && texte.charCodeAt(BORNE - 1) <= 0xdbff ? BORNE - 1 : BORNE;
  return texte.slice(0, fin) + SUITE;
}

/** Cellule : nombre en valeur, texte en chaîne en ligne ; vide = pas de cellule. */
function cellule(ref: string, valeur: string | number | null, style?: number): string {
  if (valeur === null || valeur === "") return "";
  const s = style === undefined ? "" : ` s="${style}"`;
  if (typeof valeur === "number") return `<c r="${ref}"${s}><v>${valeur}</v></c>`;
  return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${texteCellule(valeur)}</t></is></c>`;
}

function valeur(ligne: LigneRevue, champ: keyof LigneRevue): string | number | null {
  const v = ligne[champ];
  // « À suivre » : « Oui » ou vide ; « Significatif » : « Oui » ou « Non ».
  if (typeof v === "boolean") return v ? "Oui" : champ === "suivi" ? null : "Non";
  if (typeof v === "string") return borne(champ === "date" ? dateLisible(v) : v);
  return v;
}

const lettre = (i: number) => String.fromCharCode(65 + i);

/** Plage du tableau : en-tête et lignes ; sans ligne, une ligne vide garde le tableau valide. */
export const plageRevue = (lignes: number) => `A${ENTETE}:${DERNIERE}${ENTETE + Math.max(lignes, 1)}`;

/** `<sheetData>` et `<dimension>` de l'onglet lisible : mention datée en A1, tableau à partir de la ligne 3. */
/** Colonnes de `T_Revue` que l'outil recalcule à chaque écriture : une retouche à la main y serait écrasée. Leurs valeurs écrites sont gardées dans la colonne B de `Revue_Param` pour la signaler. */
export const CALCULEES: (keyof LigneRevue)[] = ["tableau", "pivot", "colonne", "principal", "version", "nature", "avant", "apres", "ecart", "delta", "relatif", "lecture", "significatif"];
const TITRE_CONTROLE = "Valeurs écrites dans T_Revue, repère des retouches (ne pas modifier)";

/** Texte d'une cellule telle que l'outil l'écrit : nombre en chiffres, « Oui » / « Non », vide pour une cellule absente. */
const texteEcrit = (ligne: LigneRevue, champ: keyof LigneRevue) => String(valeur(ligne, champ) ?? "");

export function donneesRevue(lignes: LigneRevue[], styles: Styles, ecrite: Date): { sheetData: string; dimension: string; controle: Record<string, string[]> } {
  const mention = `Onglet écrit par le Comparateur Excel le ${dateLisible(ecrite.toISOString())}. Il est réécrit à chaque enregistrement de la revue : ne pas le modifier, copier ses données pour les retravailler.`;
  const style: Partial<Record<keyof LigneRevue, number>> = { delta: styles.valeur, relatif: styles.relatif, commentaire: styles.commentaire, ref: styles.ref };
  const entete = `<row r="${ENTETE}">${COLONNES_REVUE.map((k, i) => cellule(`${lettre(i)}${ENTETE}`, k.titre)).join("")}</row>`;
  const corps = lignes.map((ligne, k) => `<row r="${ENTETE + 1 + k}">${COLONNES_REVUE.map(({ champ }, i) => cellule(`${lettre(i)}${ENTETE + 1 + k}`, valeur(ligne, champ), style[champ])).join("")}</row>`).join("");
  const controle = Object.fromEntries(lignes.filter((l) => l.ref).map((l) => [l.ref, CALCULEES.map((champ) => texteEcrit(l, champ))]));
  return { sheetData: `<sheetData><row r="1">${cellule("A1", mention)}</row>${entete}${corps}</sheetData>`, dimension: `<dimension ref="A1:${plageRevue(lignes.length).split(":")[1]}"/>`, controle };
}

/** `<tableColumns>` de `T_Revue`. */
export const colonnesTable = () => `<tableColumns count="${COLONNES_REVUE.length}">${COLONNES_REVUE.map((k, i) => `<tableColumn id="${i + 1}" name="${echapper(k.titre)}"/>`).join("")}</tableColumns>`;

/** Feuille neuve de l'onglet lisible ; `relationTableau` : identifiant de la relation vers le tableau dans les liens de la feuille. */
export function feuilleRevue(donnees: { sheetData: string; dimension: string }, relationTableau: string): string {
  const largeurs = COLONNES_REVUE.map((k, i) => `<col min="${i + 1}" max="${i + 1}" width="${k.largeur}" customWidth="1"/>`).join("");
  return `${DECLARATION}${FEUILLE}${donnees.dimension}<cols>${largeurs}</cols>${donnees.sheetData}<tableParts count="1"><tablePart r:id="${relationTableau}"/></tableParts></worksheet>`;
}

export function tableRevue(id: number, nom: string, lignes: number): string {
  const plage = plageRevue(lignes);
  return `${DECLARATION}<table xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" id="${id}" name="${nom}" displayName="${nom}" ref="${plage}" totalsRowShown="0"><autoFilter ref="${plage}"/>${colonnesTable()}<tableStyleInfo name="TableStyleMedium2" showFirstColumn="0" showLastColumn="0" showRowStripes="1" showColumnStripes="0"/></table>`;
}

export const liensFeuilleRevue = (cibleTableau: string): string => `${DECLARATION}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/table" Target="${cibleTableau}"/></Relationships>`;

/** Tranches d'au plus `TRANCHE` caractères, sans couper une paire de substitution. */
function tranches(texte: string): string[] {
  const resultat: string[] = [];
  for (let debut = 0; debut < texte.length; ) {
    let fin = Math.min(debut + TRANCHE, texte.length);
    const code = texte.charCodeAt(fin - 1);
    if (fin < texte.length && code >= 0xd800 && code <= 0xdbff) fin--;
    resultat.push(texte.slice(debut, fin));
    debut = fin;
  }
  return resultat;
}

/** `<sheetData>` et `<dimension>` de `Revue_Param` : titre en A1, JSON de la revue à partir de A2 ; en colonne B, à partir de B2, les valeurs écrites dans les colonnes calculées de `T_Revue`, par Réf. (JSON). */
export function donneesParam(json: string, controle: Record<string, string[]>): { sheetData: string; dimension: string } {
  const [a, b] = [[TITRE_PARAM, ...tranches(json)], [TITRE_CONTROLE, ...tranches(JSON.stringify(controle))]];
  const lignes = Array.from({ length: Math.max(a.length, b.length) }, (_, k) => `<row r="${k + 1}">${cellule(`A${k + 1}`, a[k] ?? null)}${cellule(`B${k + 1}`, b[k] ?? null)}</row>`);
  return { sheetData: `<sheetData>${lignes.join("")}</sheetData>`, dimension: `<dimension ref="A1:B${lignes.length}"/>` };
}

export const feuilleParam = (donnees: { sheetData: string; dimension: string }): string => `${DECLARATION}${FEUILLE}${donnees.dimension}${donnees.sheetData}</worksheet>`;
