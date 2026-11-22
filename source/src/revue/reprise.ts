// Reprise d'un onglet `Revue` modifié dans Excel : statut, drapeau « à suivre », cause et commentaire changés dans `T_Revue` reviennent dans la revue, ligne retrouvée par sa Réf. même triée ou filtrée.
import type { Cause, Commentaire, Revue, Statut } from "../types";
import { revueDeParam } from "./archive";
import { bornes, cellule, CELLULE, CLASSEUR, lire, ongletLisible, ongletParam, onglets, ouvrir, prefixe, relations, texteCellule } from "./classeur";
import { courant } from "./etat";
import { nomColonne } from "./noms";
import { LIBELLE_SUIVI, LIBELLES_CAUSE, LIBELLES_STATUT, libelleStatut } from "./lignes";
import { borne, dateLisible, TITRE_REF } from "./onglets";
import { attribut } from "./xml";

/** Colonnes lues dans `T_Revue`, par leur en-tête. */
type Colonne = "statut" | "suivi" | "cause" | "commentaire" | "auteur" | "date" | "avant" | "apres" | "ecart" | "ref" | "tableau" | "pivot" | "colonne" | "principal" | "version" | "nature";
const COLONNES: Record<Colonne, string> = { statut: "Statut", suivi: LIBELLE_SUIVI, cause: "Cause", commentaire: "Commentaire", auteur: "Auteur", date: "Date", avant: "Valeur comparée", apres: "Valeur principale", ecart: "Écart", ref: TITRE_REF, tableau: "Tableau", pivot: "Pivot", colonne: "Colonne", principal: "Version principale", version: "Version comparée", nature: "Nature" };
const LUES: Colonne[] = ["statut", "suivi", "cause", "commentaire", "auteur", "date", "avant", "apres", "ecart", "ref", "tableau", "pivot", "colonne", "principal", "version", "nature"];
/** Colonnes ajoutées à `T_Revue` après les premières revues : leur absence dit un onglet plus ancien, pas une perte ; elles ne sont simplement pas reprises. */
const RECENTES = [LIBELLE_SUIVI, TITRE_REF];
/** Colonnes qui rapprochent une ligne de son ancre quand l'onglet n'a pas de Réf. */
const LISIBLES: Colonne[] = ["tableau", "pivot", "colonne", "principal", "version", "nature"];
const CAUSES = Object.keys(LIBELLES_CAUSE).filter((x): x is Cause => x in LIBELLES_CAUSE);

const norme = (texte: string) => texte.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
const accord = (n: number, singulier: string, pluriel: string) => `${n} ${n > 1 ? pluriel : singulier}`;

/** « Justifié », « Justifié (accepté) », « À justifier », casse, accents et espaces tolérés ; null si illisible. */
function lireStatut(texte: string): { statut: Statut; accepte: boolean } | null {
  const t = norme(texte).replace(/^a /, "a");
  if (t.startsWith("justifi")) return { statut: "justifie", accepte: t.includes("accept") };
  return t.startsWith("ajustifi") ? { statut: "aJustifier", accepte: false } : null;
}

/** « Oui », « x » : à suivre ; vide ou « Non » : non ; null si illisible. */
function lireSuivi(texte: string): boolean | null {
  const t = norme(texte);
  if (["oui", "x", "vrai", "1"].includes(t)) return true;
  return ["", "non", "faux", "0"].includes(t) ? false : null;
}

/** Libellé ou code d'une cause, tolérant ; vide = sans cause ; undefined si illisible. */
function lireCause(texte: string): Cause | null | undefined {
  const t = norme(texte);
  if (!t) return null;
  return CAUSES.find((code) => norme(LIBELLES_CAUSE[code]) === t || norme(code) === t);
}

/** Date saisie : « AAAA-MM-JJ HH:MM » écrite par l'outil, ou nombre de jours d'Excel quand la cellule a été retapée ; null si illisible. */
function lireDate(texte: string): string | null {
  const m = /^(\d{4})-(\d\d)-(\d\d)(?: (\d\d):(\d\d))?$/.exec(texte.trim());
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4] ?? 0), Number(m[5] ?? 0)).toISOString();
  const serie = Number(texte);
  if (!texte.trim() || !Number.isFinite(serie)) return null;
  // Jours d'Excel depuis le 30/12/1899, heure murale : relue en heure locale.
  const d = new Date(Math.round((serie - 25569) * 86400000));
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes()).toISOString();
}

interface Ref { comparaison: string; version: string | null; cle: string; colonne: string | null; anterieur: string | null }

function lireRef(texte: string): Ref | null {
  let v: unknown;
  try {
    v = JSON.parse(texte);
  } catch {
    // Réf. retouchée : la ligne est dite non reconnue dans les changements.
    return null;
  }
  if (!Array.isArray(v) || (v.length !== 4 && v.length !== 5)) return null;
  const [comparaison, version, cle, colonne, anterieur] = v;
  const texteOuNul = (x: unknown) => x === null || typeof x === "string";
  if (typeof comparaison !== "string" || typeof cle !== "string" || !texteOuNul(version) || !texteOuNul(colonne) || (v.length === 5 && typeof anterieur !== "string")) return null;
  return { comparaison, version, cle, colonne: typeof colonne === "string" ? nomColonne(colonne) : null, anterieur: typeof anterieur === "string" ? anterieur : null };
}

/** Ancre d'une ligne d'un onglet écrit sans Réf., par ses colonnes lisibles (casse, accents et espaces tolérés) : tableau → comparaison, version comparée → version (vide pour un commentaire sans écart), pivot → clé, colonne (vide pour une ligne ajoutée ou supprimée) ; un commentaire antérieur est cherché dans la revue écrite. null : aucune ancre, ou plusieurs. */
function ancreLisible(lu: Record<"tableau" | "pivot" | "colonne" | "principal" | "version" | "nature", string>, revue: Revue, ecrite: Revue): Ref | null {
  const seul = <T,>(liste: T[]) => (liste.length === 1 ? liste[0] : null);
  const comparaison = seul(revue.comparaisons.filter((x) => norme(x.tableau) === norme(lu.tableau)));
  const cle = lu.pivot.trim();
  if (!comparaison || !cle) return null;
  // Nom de colonne écrit avant le décodage des `_xHHHH_` en minuscules : ramené à la règle du module lecture.
  const colonne = nomColonne(lu.colonne) || null;
  const nature = norme(lu.nature);
  if (nature.startsWith("commentaire anterieur")) {
    const ancien = seul(ecrite.commentaires.filter((x) => x.comparaison === comparaison.id && norme(x.cle) === norme(cle) && norme(x.colonne ?? "") === norme(colonne ?? "") && x.periode !== ecrite.principal.id && norme(x.libellePrincipal) === norme(lu.principal) && norme(x.libelleVersion ?? "") === norme(lu.version)));
    return ancien ? { comparaison: comparaison.id, version: ancien.version, cle: ancien.cle, colonne: ancien.colonne, anterieur: ancien.id } : null;
  }
  if (norme(lu.principal) !== norme(revue.principal.libelle)) return null;
  const version = lu.version.trim() ? seul(revue.versions.filter((v) => norme(v.libelle) === norme(lu.version))) : null;
  if (lu.version.trim() ? !version : !nature.startsWith("commentaire")) return null;
  if (nature === "ecart" ? !colonne : nature.startsWith("ligne") ? colonne !== null : !nature.startsWith("commentaire")) return null;
  // La clé écrite est celle du résultat ; un commentaire déjà posé donne sa graphie exacte quand la cellule ne diffère que par la casse ou les espaces.
  const connue = ecrite.commentaires.find((x) => x.comparaison === comparaison.id && norme(x.cle) === norme(cle));
  return { comparaison: comparaison.id, version: version?.id ?? null, cle: connue?.cle ?? cle, colonne, anterieur: null };
}

/** Ce que l'outil a écrit dans la ligne pour ce commentaire courant (ou son absence). */
const attenduDe = (c: Commentaire | undefined) => ({ statut: c ? libelleStatut(c) : LIBELLES_STATUT.aJustifier, suivi: c?.suivi ? "Oui" : "", cause: c?.cause ? LIBELLES_CAUSE[c.cause] : "", commentaire: borne(c?.texte ?? ""), auteur: c?.auteur ?? "", date: c ? dateLisible(c.date) : "" });

/** Revue complétée de ce que l'utilisateur a changé dans `T_Revue` depuis la dernière écriture (lue dans `Revue_Param`) ; `changements` dit en clair ce qui a été repris et ce qui a été ignoré. */
export function reprendreRevueExcel(octets: Uint8Array, revue: Revue): { revue: Revue; changements: string[] } {
  const c = ouvrir(octets);
  const classeur = lire(c, CLASSEUR);
  if (prefixe(classeur) === null) return { revue, changements: [] };
  const liste = onglets(classeur, relations(c, CLASSEUR));
  const lisible = ongletLisible(c, liste);
  if (!lisible) return { revue, changements: [] };
  const param = ongletParam(c, liste, lisible.onglet);
  const ecrite = param ? revueDeParam(c, param) : revue;
  const noms = [...lire(c, lisible.table).matchAll(/<tableColumn\b[^>]*>/g)].map(([b]) => attribut(b, "name") ?? "");
  const zone = bornes(attribut(lisible.balise, "ref") ?? "A1");
  const cellules = new Map<string, string>();
  for (const [, attributs, contenu] of lire(c, lisible.onglet.partie).matchAll(CELLULE)) {
    const ref = attribut(attributs, "r");
    if (!ref) continue;
    const { colonne, ligne } = cellule(ref);
    cellules.set(`${ligne}:${colonne}`, texteCellule(c, attributs, contenu ?? "", `Onglet ${lisible.onglet.nom}, cellule ${ref}`));
  }
  const absentes = Object.values(COLONNES).filter((t) => !noms.includes(t));
  const changements = absentes.filter((t) => !RECENTES.includes(t)).map((t) => `Colonne « ${t} » absente de ${attribut(lisible.balise, "name")} : non reprise.`);
  const parRef = !absentes.includes(TITRE_REF);
  if (!parRef && LISIBLES.some((col) => absentes.includes(COLONNES[col]))) return { revue, changements };
  const valeur = (ligne: number, col: Colonne) => (noms.includes(COLONNES[col]) ? cellules.get(`${ligne}:${zone.c1 + noms.indexOf(COLONNES[col])}`) ?? "" : null);

  const maintenant = new Date().toISOString();
  const compte = { justifies: 0, aJustifier: 0, commentaires: 0, suivis: 0, retires: 0, causes: 0, sansRef: 0, anterieurs: 0, refus: 0 };
  const illisibles: string[] = [];
  let commentaires = revue.commentaires;
  for (let ligne = zone.l1 + 1; ligne <= zone.l2; ligne++) {
    const texteRef = valeur(ligne, "ref") ?? "";
    const vide = LUES.every((col) => !(valeur(ligne, col) ?? ""));
    if (vide) continue;
    const ref = parRef ? lireRef(texteRef) : ancreLisible({ tableau: valeur(ligne, "tableau") ?? "", pivot: valeur(ligne, "pivot") ?? "", colonne: valeur(ligne, "colonne") ?? "", principal: valeur(ligne, "principal") ?? "", version: valeur(ligne, "version") ?? "", nature: valeur(ligne, "nature") ?? "" }, revue, ecrite);
    const connue = ref && revue.comparaisons.some((x) => x.id === ref.comparaison) && (ref.version === null || revue.versions.some((v) => v.id === ref.version));
    if (!ref || !connue) {
      compte.sansRef++;
      continue;
    }
    const base = ref.anterieur ? ecrite.commentaires.find((x) => x.id === ref.anterieur) : courant(ecrite, ref.comparaison, ref.version, ref.cle, ref.colonne);
    const attendu = attenduDe(base);
    // Excel enregistre un saut de ligne de cellule en « \r\n » : ramené à « \n », comme l'outil l'écrit.
    const lu = { statut: valeur(ligne, "statut"), suivi: valeur(ligne, "suivi"), cause: valeur(ligne, "cause"), commentaire: valeur(ligne, "commentaire")?.replace(/\r\n?/g, "\n") ?? null, auteur: valeur(ligne, "auteur"), date: valeur(ligne, "date") };
    const change = (col: "statut" | "suivi" | "cause") => lu[col] !== null && norme(lu[col] ?? "") !== norme(attendu[col]);
    const commentaireChange = lu.commentaire !== null && lu.commentaire !== attendu.commentaire;
    if (!change("statut") && !change("suivi") && !change("cause") && !commentaireChange) continue;
    if (ref.anterieur) {
      compte.anterieurs++;
      continue;
    }
    const statutLu = change("statut") ? lireStatut(lu.statut ?? "") : undefined;
    const suiviLu = change("suivi") ? lireSuivi(lu.suivi ?? "") : undefined;
    const causeLue = change("cause") ? lireCause(lu.cause ?? "") : undefined;
    if (statutLu === null) illisibles.push(`Statut « ${lu.statut} » (ligne ${ligne})`);
    if (suiviLu === null) illisibles.push(`${LIBELLE_SUIVI} « ${lu.suivi} » (ligne ${ligne})`);
    if (change("cause") && causeLue === undefined) illisibles.push(`Cause « ${lu.cause} » (ligne ${ligne})`);
    const actuel = courant({ ...revue, commentaires }, ref.comparaison, ref.version, ref.cle, ref.colonne);
    const texte = commentaireChange ? lu.commentaire ?? "" : actuel?.texte ?? "";
    const cause = causeLue !== undefined ? causeLue : actuel?.cause ?? null;
    const suivi = typeof suiviLu === "boolean" ? suiviLu : actuel?.suivi ?? false;
    // Un « Justifié » posé dans Excel sans commentaire est une acceptation ; « À justifier » lève l'acceptation, mais un commentaire justifie encore.
    const accepte = statutLu ? statutLu.statut === "justifie" && (statutLu.accepte || !texte.trim()) : actuel?.accepte ?? false;
    const statut: Statut = accepte || texte.trim() ? "justifie" : "aJustifier";
    if (statutLu?.statut === "aJustifier" && texte.trim()) compte.refus++;
    const avant: Statut = actuel?.statut ?? "aJustifier";
    if (texte === (actuel?.texte ?? "") && cause === (actuel?.cause ?? null) && suivi === (actuel?.suivi ?? false) && accepte === (actuel?.accepte ?? false)) continue;
    if (statut !== avant) compte[statut === "justifie" ? "justifies" : "aJustifier"]++;
    if (texte !== (actuel?.texte ?? "")) compte.commentaires++;
    if (suivi !== (actuel?.suivi ?? false)) compte[suivi ? "suivis" : "retires"]++;
    if (cause !== (actuel?.cause ?? null)) compte.causes++;
    const auteur = lu.auteur !== null && lu.auteur !== attendu.auteur && lu.auteur.trim() ? lu.auteur.trim() : revue.auteur;
    const dateLue = lu.date !== null && lu.date !== attendu.date ? lireDate(lu.date) : null;
    if (lu.date !== null && lu.date !== attendu.date && lu.date.trim() && dateLue === null) illisibles.push(`Date « ${lu.date} » (ligne ${ligne})`);
    const version = ref.version === null ? null : revue.versions.find((v) => v.id === ref.version) ?? null;
    const neuf: Commentaire = { id: actuel?.id ?? `m-${crypto.randomUUID().slice(0, 8)}`, comparaison: ref.comparaison, cle: ref.cle, colonne: ref.colonne, periode: revue.principal.id, version: ref.version, libellePrincipal: revue.principal.libelle, libelleVersion: version?.libelle ?? null, avant: actuel?.avant ?? (valeur(ligne, "avant") || null), apres: actuel?.apres ?? (valeur(ligne, "apres") || null), ecart: actuel?.ecart ?? (valeur(ligne, "ecart") || null), texte, cause, statut, suivi, accepte, auteur, date: dateLue ?? maintenant };
    commentaires = actuel ? commentaires.map((x) => (x === actuel ? neuf : x)) : [...commentaires, neuf];
  }
  const dits: [number, string, string][] = [[compte.justifies, "écart passé à justifié", "écarts passés à justifié"], [compte.aJustifier, "écart passé à justifier", "écarts passés à justifier"], [compte.commentaires, "commentaire modifié", "commentaires modifiés"], [compte.suivis, "ligne marquée à suivre", "lignes marquées à suivre"], [compte.retires, "drapeau « à suivre » retiré", "drapeaux « à suivre » retirés"], [compte.causes, "cause modifiée", "causes modifiées"]];
  const repris = dits.filter(([n]) => n > 0).map(([n, s, p]) => accord(n, s, p));
  if (repris.length) changements.push(`${repris.join(", ")}.`);
  if (compte.refus) changements.push(`${accord(compte.refus, "statut « À justifier » non repris", "statuts « À justifier » non repris")} : la ligne porte un commentaire, qui justifie l'écart.`);
  if (compte.anterieurs) changements.push(`${accord(compte.anterieurs, "commentaire antérieur modifié", "commentaires antérieurs modifiés")} dans Excel : l'historique ne se modifie pas, ignoré.`);
  if (compte.sansRef) changements.push(parRef ? `${accord(compte.sansRef, "ligne sans Réf. reconnue ignorée", "lignes sans Réf. reconnue ignorées")}.` : `${accord(compte.sansRef, "ligne rapprochée d'aucune ancre ou de plusieurs, ignorée", "lignes rapprochées d'aucune ancre ou de plusieurs, ignorées")} (tableau, pivot, colonne, versions, nature).`);
  if (illisibles.length) changements.push(`${accord(illisibles.length, "valeur illisible ignorée", "valeurs illisibles ignorées")} : ${illisibles.slice(0, 3).join(", ")}${illisibles.length > 3 ? "…" : ""}.`);
  return { revue: commentaires === revue.commentaires ? revue : { ...revue, commentaires }, changements };
}
