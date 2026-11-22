// Règles d'un dossier, sans navigateur : chemin Windows en URL, page de liste de Chromium, fichiers retenus, sélection, nom de la copie de repli.
import type { EntreeDossier, RegleSelection } from "../types";

export const CLASSEUR = /\.(xlsx|xlsm)$/i;
const RETENU = /\.(xlsx|xlsm|revue\.json)$/i;
// Chaîne JSON de la page de liste : guillemets et barres obliques inverses échappés.
const CHAINE = String.raw`"(?:[^"\\]|\\.)*"`;
// Un nom ne peut pas fermer la balise : la page écrit « < » en <.
const APPEL = /<script>addRow\((.*?)\);<\/script>/g;
const ARGUMENTS = new RegExp(String.raw`^(${CHAINE}),${CHAINE},([01]),(\d+),${CHAINE},(-?\d+),${CHAINE}$`);

export const messageBrut = (e: unknown): string => (e instanceof Error ? `${e.name} : ${e.message}` : String(e));

/** Chemin collé, débarrassé des espaces et guillemets de bord et de la barre finale. */
export const nettoyer = (chemin: string): string => chemin.trim().replace(/^"|"$/g, "").trim().replace(/(.)[\\/]+$/, "$1");

/** Chemin Windows → URL du dossier, barre finale comprise : « C:\a » → file:///C:/a/, « \\serveur\partage » → file://serveur/partage/ ; chaque nom est encodé, la lettre du lecteur et le serveur non. */
export function urlDuDossier(chemin: string): string {
  const propre = nettoyer(chemin);
  const noms = propre.replace(/^[\\/]+/, "").split(/[\\/]+/).map((s, i) => (i === 0 ? s : encodeURIComponent(s)));
  return (/^[\\/]{2}/.test(propre) ? "file://" : "file:///") + noms.join("/") + "/";
}

function argumentsDe(appel: RegExpExecArray): RegExpExecArray {
  const lu = ARGUMENTS.exec(appel[1]);
  if (!lu) throw new Error(`ligne illisible dans la page de liste de Chromium : ${appel[0]}`);
  return lu;
}

/** Fichiers de la page de liste de Chromium : lignes `addRow("nom","nom encodé",dossier 0 ou 1,taille,"…",date en secondes,"…")` ; sous-dossiers écartés ; une page sans `start(` ni `addRow(`, ou une ligne illisible, lève une erreur. */
export function lirePageListe(html: string): EntreeDossier[] {
  if (!/<script>(start|addRow)\(/.test(html)) throw new Error("ni start(…) ni addRow(…) : ce n'est pas une page de liste de Chromium");
  // Un fichier daté d'avant 1970 est gardé, à la date 0 : `modifie` compte depuis 1970.
  return [...html.matchAll(APPEL)].map(argumentsDe).filter((m) => m[2] === "0").map((m) => ({ nom: String(JSON.parse(m[1])), taille: Number(m[3]), modifie: Math.max(0, Number(m[4])) * 1000 }));
}

/** Classeurs .xlsx, .xlsm et fichiers .revue.json, sans les fichiers temporaires « ~$ » d'Excel, les plus récents d'abord. */
export const retenir = (entrees: EntreeDossier[]): EntreeDossier[] => entrees.filter((e) => RETENU.test(e.nom) && !e.nom.startsWith("~$")).sort((a, b) => b.modifie - a.modifie);

const plier = (texte: string) => texte.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("fr");

/** Classeur de rang `regle.rang` (0 = le plus récent) parmi ceux dont le nom contient `regle.contient`, casse et accents ignorés ; null s'il n'y en a pas assez. */
export function choisir(entrees: EntreeDossier[], regle: RegleSelection): EntreeDossier | null {
  const motif = plier(regle.contient);
  return retenir(entrees).filter((e) => CLASSEUR.test(e.nom) && plier(e.nom).includes(motif))[regle.rang] ?? null;
}

const echapper = (texte: string) => texte.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const deux = (n: number) => String(n).padStart(2, "0");

/** Nom de la copie de repli : « <nom sans extension>_<AAAAMMJJ-HHMM>_v<n><extension> », n = 1 + le plus grand numéro déjà présent dans `_backup` pour ce nom. */
export function nomDeRepli(nom: string, existants: string[], date: Date): string {
  const point = nom.lastIndexOf(".");
  const base = point > 0 ? nom.slice(0, point) : nom;
  const extension = point > 0 ? nom.slice(point) : "";
  const motif = new RegExp(`^${echapper(base)}_\\d{8}-\\d{4}_v(\\d+)${echapper(extension)}$`, "i");
  const dernier = Math.max(0, ...existants.map((e) => Number(motif.exec(e)?.[1] ?? 0)));
  const horodatage = `${date.getFullYear()}${deux(date.getMonth() + 1)}${deux(date.getDate())}-${deux(date.getHours())}${deux(date.getMinutes())}`;
  return `${base}_${horodatage}_v${dernier + 1}${extension}`;
}
