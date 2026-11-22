// Écart entre deux cellules d'une ligne commune selon le type de la colonne : cas, delta, tendance, lecture, libellés.
import { getFormatInfo } from "numfmt";
import { dateDeSerie, formater } from "../formats";
import type { CasEcart, CelluleLue, Ecart, Lecture, Nature, ReglageColonne, Sens, Tendance, TypeDonnee, Valeur } from "../types";
import { diffMots } from "./diff";
import { texteNormalise } from "./pivot";

/** Écart sans son ancre (clé, colonne, rang), posée par `comparer`. */
export type EcartCellule = Omit<Ecart, "cle" | "colonne" | "rang">;

const MOINS = "\u2212";
const ZERO: Valeur = { t: "nombre", v: 0 };
const NUMERIQUES: TypeDonnee[] = ["nombre", "taux", "date", "duree"];
const NATURES: Record<Nature, string> = { vide: "vide", nombre: "nombre", taux: "taux", date: "date", heure: "heure", duree: "durée", texte: "texte", bool: "booléen", erreur: "erreur" };

/** Signe affiché ; aucun pour zéro (« 0 j ouvré »). */
const signe = (n: number): string => (n < 0 ? MOINS : n > 0 ? "+" : "");
const majuscule = (texte: string): string => texte.charAt(0).toUpperCase() + texte.slice(1);
const UNE_DECIMALE = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });
const DEUX_DECIMALES = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 });
const POURCENT = new Intl.NumberFormat("fr-FR", { style: "percent", maximumFractionDigits: 1 });
const UNITE = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 10 });
// Intl sépare les milliers par une espace fine insécable (U+202F), lue comme non groupée : elle devient une insécable.
const enFrancais = (n: number, format: Intl.NumberFormat): string => format.format(n).replace(/\u202f/g, "\u00a0");

export function lectureDe(sens: Sens, tendance: Tendance): Lecture {
  if (sens === "neutre" || (tendance !== "hausse" && tendance !== "baisse")) return "neutre";
  return (tendance === "hausse") === (sens === "hausseFavorable") ? "favorable" : "defavorable";
}

/** Plus petite valeur qu'un format affiche : 10^−décimales, rapportée à son échelle (× 100 d'un pourcentage, ÷ 1 000 par virgule finale) ; « #,##0.0, "k€" » : 100. */
function plusPetiteUnite(format: string): number {
  const info = getFormatInfo(format || "General");
  return 10 ** -info.maxDecimals / info.scale;
}

/** Écart qui, au format de la cellule, ne montre que des zéros (« +0,0 k€ ») : sous la précision affichée. */
export const sousPrecision = (delta: number, format: string): boolean => !/[1-9]/.test(formater(Math.abs(delta), format));

/** Écart d'un nombre au format de sa cellule : « +12 400 € », « −3 250,50 € » ; sous la précision affichée, « < » et la plus petite unité, sans signe : « < 0,1 k€ ». */
export const libelleNombre = (delta: number, format: string): string => (sousPrecision(delta, format) ? `< ${formater(plusPetiteUnite(format), format)}` : signe(delta) + formater(Math.abs(delta), format));

/** Écart relatif en % : « +8,3 % » ; « < 0,1 % » sous la précision affichée. */
export function libelleRelatif(relatif: number): string {
  const pourcent = enFrancais(Math.abs(relatif), POURCENT);
  return /[1-9]/.test(pourcent) ? signe(relatif) + pourcent : `< ${enFrancais(0.001, POURCENT)}`;
}

/** Écart d'un taux en points, arrondi au centième avant l'accord : 0,12 − 0,1 vaut 0,0199999… et s'écrit « +2 pts ». */
function libellePoints(delta: number): string {
  const points = Math.round(Math.abs(delta) * 10000) / 100;
  return `${signe(delta)}${enFrancais(points, DEUX_DECIMALES)} ${points >= 2 ? "pts" : "pt"}`;
}

/** Glissement en jours converti dans l'unité de la colonne : « +12 j », « −5 j ouvrés », « +2 sem. », « +1 mois ». */
function libelleGlissement(jours: number, reglage: ReglageColonne): string {
  const parJour = reglage.ouvres ? 5 / 7 : 1;
  const unites = { jour: { duree: 1, nom: reglage.ouvres ? (Math.abs(jours) >= 2 ? "j ouvrés" : "j ouvré") : "j" }, semaine: { duree: 7 * parJour, nom: "sem." }, mois: { duree: 30.4375 * parJour, nom: "mois" } };
  const unite = unites[reglage.unite];
  return `${signe(jours)}${enFrancais(Math.abs(jours) / unite.duree, UNE_DECIMALE)} ${unite.nom}`;
}

/** Durée en jours lue en jours, heures et minutes : « 1 h 30 », « 45 min », « 2 j 3 h ». */
function libelleDuree(delta: number): string {
  const minutes = Math.round(Math.abs(delta) * 1440);
  const [j, h, m] = [Math.floor(minutes / 1440), Math.floor((minutes % 1440) / 60), minutes % 60];
  const morceaux = [j ? `${j} j` : "", h ? `${h} h` : "", m ? (h ? String(m).padStart(2, "0") : `${m} min`) : ""].filter(Boolean);
  return signe(delta) + (morceaux.join(" ") || "0 min");
}

/** Jours ouvrés (lundi à vendredi) de la date `de` exclue à la date `a` incluse ; négatif si `a` précède `de`. */
function joursOuvres(de: number, a: number): number {
  // 0 − plutôt que le moins unaire : pas de zéro négatif pour un déplacement dans le week-end.
  if (a < de) return 0 - joursOuvres(a, de);
  const semaines = Math.floor((a - de) / 7);
  let jours = semaines * 5;
  for (let serie = de + semaines * 7 + 1; serie <= a; serie++) if (dateDeSerie(serie).getUTCDay() % 6 !== 0) jours++;
  return jours;
}

/** Nombre écrit en texte dans Excel (« 228,75 », « 1 200 », « −3.5 ») ; null si le texte n'en est pas un (« 100,59 - configuration », « NA »). */
export function nombreDeTexte(texte: string): number | null {
  const t = texte.replace(/\s/g, "").replace(/^[\u2212\u2013]/, "-");
  return /^[+-]?(\d+([.,]\d+)?|[.,]\d+)$/.test(t) ? Number(t.replace(",", ".")) : null;
}

/** Texte comparé selon la colonne : casse, bords et espaces multiples ignorés sauf si `casse`, comme la clé de pivot. */
const egaux = (a: string, b: string, casse: boolean): boolean => a === b || (!casse && texteNormalise(a) === texteNormalise(b));

/** Écart complet : événement sans grandeur par défaut, complété par `champs` ; construit seulement quand les cellules diffèrent. */
const nouvelEcart = (principale: CelluleLue, comparee: CelluleLue, reglage: ReglageColonne, champs: Partial<EcartCellule> & { libelle: string }): EcartCellule => ({ type: reglage.type, cas: "modifie", delta: null, relatif: null, tendance: "change", lecture: "neutre", significatif: true, avant: comparee.texte, apres: principale.texte, libelleRelatif: null, diff: null, ...champs });

function ecartNumerique(p: number, c: number, principale: CelluleLue, comparee: CelluleLue, reglage: ReglageColonne): EcartCellule | null {
  const date = reglage.type === "date";
  // Une date est égale ou non selon le calendrier : du samedi au dimanche, 0 jour ouvré, mais la date a changé.
  const calendaire = date ? Math.floor(p) - Math.floor(c) : p - c;
  if (Math.abs(calendaire) <= Math.max(reglage.tolerance, 1e-12 * Math.max(Math.abs(p), Math.abs(c)))) return null;
  const delta = date && reglage.ouvres ? joursOuvres(Math.floor(c), Math.floor(p)) : calendaire;
  const avecRelatif = reglage.type === "nombre" || reglage.type === "taux";
  const relatif = avecRelatif && c !== 0 ? delta / Math.abs(c) : null;
  const tendance: Tendance = calendaire > 0 ? "hausse" : "baisse";
  // Le seuil relatif ne vaut que pour un nombre ou un taux ; un écart parti de zéro l'atteint toujours.
  const seuilRelatif = avecRelatif ? reglage.seuilRelatif : null;
  const significatif = (reglage.seuilValeur === null && seuilRelatif === null) || (reglage.seuilValeur !== null && Math.abs(delta) >= reglage.seuilValeur) || (seuilRelatif !== null && (relatif === null || Math.abs(relatif) >= seuilRelatif));
  // Une cellule vidée comptée zéro n'a pas de format propre : celui de l'autre cellule.
  const format = principale.valeur.t === "vide" ? comparee.format : principale.format;
  // Sous la précision affichée (format de la cellule ; minute pour une durée) : « < » et la plus petite unité, jamais significatif.
  const minuscule = reglage.type === "duree" ? Math.round(Math.abs(delta) * 1440) === 0 : !date && sousPrecision(delta, format);
  const libelle = reglage.type === "nombre" ? libelleNombre(delta, format) : reglage.type === "taux" ? (minuscule ? `< ${enFrancais(plusPetiteUnite(format) * 100, UNITE)} pt` : libellePoints(delta)) : date ? libelleGlissement(delta, reglage) : minuscule ? "< 1 min" : libelleDuree(delta);
  return nouvelEcart(principale, comparee, reglage, { delta, relatif, tendance, lecture: lectureDe(reglage.sens, tendance), significatif: significatif && !minuscule, libelle, libelleRelatif: reglage.relatif && relatif !== null ? libelleRelatif(relatif) : null });
}

function ecartTexte(principale: CelluleLue, comparee: CelluleLue, reglage: ReglageColonne): EcartCellule | null {
  if (egaux(principale.texte, comparee.texte, reglage.casse)) return null;
  if (reglage.type === "texteLong") return nouvelEcart(principale, comparee, reglage, { libelle: "Texte modifié", diff: diffMots(comparee.texte, principale.texte) });
  const rang = (texte: string): number => reglage.ordre.findIndex((o) => egaux(o, texte, false));
  const [rangP, rangC] = reglage.type === "categorie" ? [rang(principale.texte), rang(comparee.texte)] : [-1, -1];
  const tendance: Tendance = rangP < 0 || rangC < 0 ? "change" : rangP > rangC ? "hausse" : "baisse";
  return nouvelEcart(principale, comparee, reglage, { tendance, lecture: lectureDe(reglage.sens, tendance), libelle: `${comparee.texte} → ${principale.texte}` });
}

/** Écart d'une cellule de la principale avec celle de la comparée ; null si elles sont égales. Dans une colonne de nombres, un nombre écrit en texte est comparé comme un nombre. */
export function comparerCellules(principaleLue: CelluleLue, compareeLue: CelluleLue, reglage: ReglageColonne): EcartCellule | null {
  const enNombre = (c: CelluleLue): CelluleLue => {
    const n = reglage.type === "nombre" && c.valeur.t === "texte" ? nombreDeTexte(c.valeur.v) : null;
    return n === null ? c : { ...c, valeur: { t: "nombre", v: n }, nature: "nombre", format: "General" };
  };
  const principale = enNombre(principaleLue), comparee = enNombre(compareeLue);
  const zero = reglage.videZero && reglage.type === "nombre";
  const p = zero && principale.valeur.t === "vide" && comparee.valeur.t === "nombre" ? ZERO : principale.valeur;
  const c = zero && comparee.valeur.t === "vide" && principale.valeur.t === "nombre" ? ZERO : comparee.valeur;
  if (p.t === "vide" && c.t === "vide") return null;
  const evenement = (cas: CasEcart, libelle: string, lecture: Lecture = "neutre"): EcartCellule => nouvelEcart(principale, comparee, reglage, { cas, libelle, lecture });
  if (p.t === "erreur" && (c.t !== "erreur" || c.v !== p.v)) return evenement("erreurApparue", `Erreur ${p.v}`, "defavorable");
  if (c.t === "erreur" && p.t !== "erreur") return evenement("erreurDisparue", "Erreur levée", "favorable");
  if (p.t === "vide") return evenement("vide", "Vidé");
  if (c.t === "vide") return evenement("renseigne", "Renseigné");
  if (p.t !== c.t) return evenement("typeChange", `${majuscule(NATURES[comparee.nature])} → ${NATURES[principale.nature]}`);
  const ecart = p.t === "nombre" && c.t === "nombre" && NUMERIQUES.includes(reglage.type) ? ecartNumerique(p.v, c.v, principale, comparee, reglage) : ecartTexte(principale, comparee, reglage);
  if (ecart) return ecart;
  return principale.lien !== comparee.lien ? evenement("lienModifie", "Lien modifié") : null;
}
