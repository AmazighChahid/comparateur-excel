// Données des widgets, tirées des comparaisons chargées : totaux, séries sur les versions, catégories, contributions, principaux écarts, jauge, extrait.
import { avancement, avancementDeRevue, nomDeLigne, type Avancement, type ComparaisonChargee } from "../etat";
import { formater } from "../formats";
import { fil } from "../revue";
import { lignesSommables } from "../comparaison";
import type { CelluleLue, Ecart, EcartTotal, Lecture, LigneComparee, Revue, Sens, Tendance } from "../types";
import { formaterNombre } from "../ui";
import type { FormatNombre, Source } from "./modele";
import { abregerAvecUnite, sansDecimales, uniteDe } from "./unites";

/** Source d'un widget introuvable (tableau, version ou colonne retirés) : le widget le dit et propose de le reconfigurer. */
export class SourceAbsente extends Error {}

export interface Contexte { revue: Revue; comparaisons: ComparaisonChargee[] }
type VersionChargee = ComparaisonChargee["versions"][number];
interface Lieu { c: ComparaisonChargee; v: VersionChargee }

export function comparaisonDe(ctx: Contexte, id: string): ComparaisonChargee {
  const c = ctx.comparaisons.find((x) => x.comparaison.id === id);
  if (!c) throw new SourceAbsente(id ? "Le tableau de ce widget n'est plus dans la revue." : "Choisissez un tableau.");
  return c;
}

export function lieuDe(ctx: Contexte, r: Pick<Source, "comparaison" | "version">): Lieu {
  const c = comparaisonDe(ctx, r.comparaison);
  const v = c.versions.find((x) => x.ref.id === r.version);
  if (!v) throw new SourceAbsente(r.version ? `La version «\u00a0${ctx.revue.versions.find((x) => x.id === r.version)?.libelle ?? "retirée"}\u00a0» n'est plus comparée à ${c.comparaison.tableau}.` : "Choisissez une version comparée.");
  return { c, v };
}

/** Rang d'une colonne de la principale. */
export function rangColonne(c: ComparaisonChargee, nom: string): number {
  const j = c.principale.colonnes.findIndex((x) => x.nom === nom);
  if (j < 0) throw new SourceAbsente(nom ? `La colonne «\u00a0${nom}\u00a0» n'existe plus dans ${c.comparaison.tableau}.` : "Choisissez une colonne.");
  return j;
}

/** Rang de la colonne correspondante dans le tableau de la version ; null si elle n'a pas de pendant. */
function rangDansVersion(c: ComparaisonChargee, v: VersionChargee, nom: string): number | null {
  const lien = c.comparaison.parVersion[v.ref.id]?.correspondance.liens.find((l) => l.principale === nom);
  if (!lien || lien.ignoree || lien.comparee === null) return null;
  const j = v.tableau.colonnes.findIndex((x) => x.nom === lien.comparee);
  return j < 0 ? null : j;
}

function exigerDansVersion(c: ComparaisonChargee, v: VersionChargee, nom: string): number {
  const j = rangDansVersion(c, v, nom);
  if (j === null) throw new SourceAbsente(`La colonne «\u00a0${nom}\u00a0» n'a pas de pendant dans ${v.ref.libelle}.`);
  return j;
}

const nombre = (cellule: CelluleLue | undefined): number | null => (cellule?.valeur.t === "nombre" ? cellule.valeur.v : null);

/** Total d'une colonne face à une version, tel que la comparaison le donne (ligne de total d'Excel, ou somme des lignes sommables). */
function totalDe(c: ComparaisonChargee, v: VersionChargee, colonne: string): EcartTotal {
  rangColonne(c, colonne);
  exigerDansVersion(c, v, colonne);
  const total = v.resultat.totaux[colonne];
  if (!total) throw new SourceAbsente(`La colonne «\u00a0${colonne}\u00a0» n'est pas une colonne de nombres\u00a0: elle n'a pas de total.`);
  return total;
}

/** Total de la colonne dans chaque version, de la plus ancienne à la principale ; null pour une version où elle n'a pas de pendant. */
const serieDe = (c: ComparaisonChargee, colonne: string, principale: number): (number | null)[] => [...[...c.versions].reverse().map((x) => x.resultat.totaux[colonne]?.comparee ?? null), principale];

export interface Formats { format: (n: number) => string; formatAxe: (n: number) => string }

/** Mise en forme des nombres d'une colonne, valeurs et graduations : format Excel de sa première cellule numérique (graduations sans décimales), ou abrégé dans son unité ; un taux garde toujours son format. */
export function formatsDe(c: ComparaisonChargee, j: number, format: FormatNombre): Formats {
  const code = c.principale.lignes.find((l) => l.cellules[j].valeur.t === "nombre")?.cellules[j].format ?? "General", unite = uniteDe(code);
  if (format === "abrege" && unite !== "%") return { format: (n) => abregerAvecUnite(n, unite), formatAxe: (n) => abregerAvecUnite(n, unite) };
  const axe = sansDecimales(code);
  return { format: (n) => formater(n, code), formatAxe: (n) => formater(n, axe) };
}

/** Écart signé : le signe plus s'ajoute devant un écart positif. */
export const signe = (format: (n: number) => string) => (n: number) => (n > 0 ? "+" : "") + format(n);
export const relatifEnTexte = (relatif: number) => formaterNombre(relatif * 100, { decimales: 1, signe: true, unite: "%" });

export const tendanceDe = (delta: number): Exclude<Tendance, "change"> => (delta > 0 ? "hausse" : delta < 0 ? "baisse" : "egal");

/** Lecture d'un écart selon le sens favorable de la colonne : un CAT qui baisse est favorable. */
export function lectureDe(sens: Sens, delta: number): Lecture {
  if (sens === "neutre" || delta === 0) return "neutre";
  return (delta > 0) === (sens === "hausseFavorable") ? "favorable" : "defavorable";
}

/** Sens favorable d'une colonne, posé dans ses réglages. */
const sensColonne = (c: ComparaisonChargee, colonne: string): Sens => c.comparaison.reglages[colonne]?.sens ?? "neutre";

/** Libellés des versions de la plus ancienne à la principale. */
export const libellesVersions = (ctx: Contexte, c: ComparaisonChargee) => [...c.versions].reverse().map((v) => v.ref.libelle).concat(ctx.revue.principal.libelle);

export interface DonneesIndicateur extends Formats { principale: number; comparee: number; delta: number; relatif: number | null; lecture: Lecture; serie: (number | null)[]; libelles: string[]; version: string }

export function indicateur(ctx: Contexte, r: Source): DonneesIndicateur {
  const { c, v } = lieuDe(ctx, r);
  const t = totalDe(c, v, r.colonne);
  return { principale: t.principale, comparee: t.comparee, delta: t.delta, relatif: t.relatif, lecture: t.lecture, serie: serieDe(c, r.colonne, t.principale), libelles: libellesVersions(ctx, c), ...formatsDe(c, rangColonne(c, r.colonne), r.format), version: v.ref.libelle };
}

/** Texte d'une cellule de la ligne dans la colonne `nom` : principale, ou version pour une ligne supprimée. */
function texteCellule(c: ComparaisonChargee, v: VersionChargee, l: LigneComparee, nom: string): string {
  const j = c.principale.colonnes.findIndex((x) => x.nom === nom);
  if (l.principale !== null) return c.principale.lignes[l.principale].cellules[j]?.texte ?? "";
  const jv = rangDansVersion(c, v, nom);
  return l.comparee !== null && jv !== null ? v.tableau.lignes[l.comparee].cellules[jv]?.texte ?? "" : "";
}

export interface Contribution { libelle: string; delta: number }

/** Contribution de chaque ligne sommable à l'écart (lignes ajoutées et supprimées comprises) : leur somme vaut l'écart des sommes des deux tables. */
function contributionsParLigne({ c, v }: Lieu, colonne: string): (Contribution & { ligne: LigneComparee })[] {
  const j = rangColonne(c, colonne), jv = exigerDansVersion(c, v, colonne);
  const p = new Set(lignesSommables(c.principale)), q = new Set(lignesSommables(v.tableau));
  return v.resultat.lignes.flatMap((l) => {
    const avant = l.comparee !== null && q.has(l.comparee) ? nombre(v.tableau.lignes[l.comparee].cellules[jv]) ?? 0 : 0;
    const apres = l.principale !== null && p.has(l.principale) ? nombre(c.principale.lignes[l.principale].cellules[j]) ?? 0 : 0;
    return apres - avant === 0 ? [] : [{ libelle: nomDeLigne(c, v.ref.id, l.cle), delta: apres - avant, ligne: l }];
  });
}

/** Les `nombre` plus fortes, le reste regroupé en « Autres » ; libellés rendus uniques (ils servent de clés aux graphiques). */
function principales<T extends { libelle: string }>(liste: T[], nombre: number, poids: (x: T) => number, autres: (reste: T[]) => T | null): T[] {
  const tries = [...liste].sort((a, b) => poids(b) - poids(a));
  const reste = autres(tries.slice(nombre));
  const vus = new Map<string, number>();
  return [...tries.slice(0, nombre), ...(reste ? [reste] : [])].map((x) => {
    const n = (vus.get(x.libelle) ?? 0) + 1;
    vus.set(x.libelle, n);
    return n > 1 ? { ...x, libelle: `${x.libelle} (${n})` } : x;
  });
}

export interface DonneesPont extends Formats { depart: { libelle: string; valeur: number }; arrivee: { libelle: string; valeur: number }; pas: { libelle: string; delta: number; ton: Lecture }[]; resserre: boolean }

export function pont(ctx: Contexte, r: Source & { regroupement: string; nombre: number; echelle: "auto" | "zero" | "resserree" }): DonneesPont {
  const lieu = lieuDe(ctx, r), { c, v } = lieu;
  const j = rangColonne(c, r.colonne);
  const { principale, comparee, delta } = totalDe(c, v, r.colonne);
  const parLigne = contributionsParLigne(lieu, r.colonne);
  const groupees: Contribution[] = r.regroupement ? regrouper(parLigne.map((x) => ({ cle: categorieDe(lieu, x.ligne, r.regroupement), delta: x.delta }))) : parLigne;
  // Total lu sur la ligne de total d'Excel qui ne vaut pas la somme des lignes : l'écart qui reste est un pas à part, le pont tombe juste.
  const reste = delta - parLigne.reduce((s, x) => s + x.delta, 0);
  const brutes = Math.abs(reste) > Math.max(1e-9, 1e-12 * (Math.abs(principale) + Math.abs(comparee))) ? [...groupees, { libelle: "Hors lignes (ligne de total)", delta: reste }] : groupees;
  const sens = sensColonne(c, r.colonne);
  const liste = principales(brutes, r.nombre, (x) => Math.abs(x.delta), (reste) => {
    const delta = reste.reduce((s, x) => s + x.delta, 0);
    return reste.length && delta !== 0 ? { libelle: `Autres (${reste.length})`, delta } : null;
  });
  // Échelle resserrée d'office quand les pas sont petits devant les totaux : partie de zéro, elle les écraserait.
  let cumul = comparee, bas = comparee, haut = comparee;
  for (const x of liste) {
    cumul += x.delta;
    bas = Math.min(bas, cumul);
    haut = Math.max(haut, cumul);
  }
  const petits = Math.min(principale, comparee) > 0 && haut - bas < 0.25 * Math.max(principale, comparee);
  return { depart: { libelle: v.ref.libelle, valeur: comparee }, arrivee: { libelle: ctx.revue.principal.libelle, valeur: principale }, pas: liste.map((x) => ({ libelle: x.libelle, delta: x.delta, ton: lectureDe(sens, x.delta) })), ...formatsDe(c, j, r.format), resserre: r.echelle === "resserree" || (r.echelle === "auto" && petits) };
}

function regrouper(liste: { cle: string; delta: number }[]): Contribution[] {
  const parCle = new Map<string, number>();
  for (const x of liste) parCle.set(x.cle, (parCle.get(x.cle) ?? 0) + x.delta);
  return [...parCle].map(([libelle, delta]) => ({ libelle, delta }));
}

/** Catégorie d'une ligne : texte de la colonne de regroupement, « (vide) » sans valeur. */
const categorieDe = ({ c, v }: Lieu, l: LigneComparee, regroupement: string) => texteCellule(c, v, l, regroupement).trim() || "(vide)";

export interface DonneesBarres extends Formats { series: string[]; categories: { libelle: string; valeurs: (number | null)[] }[]; ecarts: { libelle: string; delta: number; ton: Lecture }[] }

export function barres(ctx: Contexte, r: Source & { regroupement: string; nombre: number }): DonneesBarres {
  const lieu = lieuDe(ctx, r), { c, v } = lieu;
  const j = rangColonne(c, r.colonne), jv = exigerDansVersion(c, v, r.colonne);
  if (!r.regroupement) throw new SourceAbsente("Choisissez une colonne de regroupement.");
  rangColonne(c, r.regroupement);
  const p = new Set(lignesSommables(c.principale)), q = new Set(lignesSommables(v.tableau));
  const sommes = new Map<string, { avant: number; apres: number }>();
  for (const l of v.resultat.lignes) {
    const avant = l.comparee !== null && q.has(l.comparee) ? nombre(v.tableau.lignes[l.comparee].cellules[jv]) : null;
    const apres = l.principale !== null && p.has(l.principale) ? nombre(c.principale.lignes[l.principale].cellules[j]) : null;
    if (avant === null && apres === null) continue;
    const cle = categorieDe(lieu, l, r.regroupement), s = sommes.get(cle) ?? { avant: 0, apres: 0 };
    sommes.set(cle, { avant: s.avant + (avant ?? 0), apres: s.apres + (apres ?? 0) });
  }
  const liste = principales([...sommes].map(([libelle, s]) => ({ libelle, ...s })), r.nombre, (x) => Math.max(Math.abs(x.apres), Math.abs(x.avant)), (reste) => (reste.length ? { libelle: `Autres (${reste.length})`, avant: reste.reduce((t, x) => t + x.avant, 0), apres: reste.reduce((t, x) => t + x.apres, 0) } : null));
  const sens = sensColonne(c, r.colonne);
  return {
    series: [ctx.revue.principal.libelle, v.ref.libelle],
    categories: liste.map((x) => ({ libelle: x.libelle, valeurs: [x.apres, x.avant] })),
    ecarts: liste.map((x) => ({ libelle: x.libelle, delta: x.apres - x.avant, ton: lectureDe(sens, x.apres - x.avant) })),
    ...formatsDe(c, j, r.format),
  };
}

export interface DonneesTendance extends Formats { libelles: string[]; valeurs: (number | null)[]; nom: string }

export function tendance(ctx: Contexte, r: Source & { cle: string }): DonneesTendance {
  const c = comparaisonDe(ctx, r.comparaison);
  const j = rangColonne(c, r.colonne);
  const premiere = c.versions[0];
  if (!premiere) throw new SourceAbsente(`${c.comparaison.tableau} n'est comparé à aucune version.`);
  if (!r.cle) return { libelles: libellesVersions(ctx, c), valeurs: serieDe(c, r.colonne, totalDe(c, premiere, r.colonne).principale), nom: `Total ${r.colonne}`, ...formatsDe(c, j, r.format) };
  const ici = premiere.resultat.lignes.find((l) => l.cle === r.cle);
  if (!ici || ici.principale === null) throw new SourceAbsente("La ligne suivie n'est plus dans le tableau principal.");
  const valeurs = [...c.versions].reverse().map((x) => {
    const l = x.resultat.lignes.find((y) => y.cle === r.cle), jx = rangDansVersion(c, x, r.colonne);
    return l && l.comparee !== null && jx !== null ? nombre(x.tableau.lignes[l.comparee].cellules[jx]) : null;
  });
  return { libelles: libellesVersions(ctx, c), valeurs: [...valeurs, nombre(c.principale.lignes[ici.principale].cellules[j])], nom: nomDeLigne(c, premiere.ref.id, ici.cle), ...formatsDe(c, j, r.format) };
}

/** Lignes de la principale, pour choisir la ligne suivie : clé et texte du pivot. */
export function lignesAuChoix(ctx: Contexte, comparaison: string): { cle: string; texte: string }[] {
  const c = ctx.comparaisons.find((x) => x.comparaison.id === comparaison), v = c?.versions[0];
  if (!c || !v) return [];
  return v.resultat.lignes.filter((l) => l.principale !== null).map((l) => ({ cle: l.cle, texte: nomDeLigne(c, v.ref.id, l.cle) }));
}

/** `suivi` : écart marqué « à suivre » ; `justifie` : sa justification, par texte ou par la coche. */
export interface ElementPrincipal { ecart: Ecart; ligne: string; commentaire: string | null; suivi: boolean; justifie: boolean }

/** Poids d'un écart pour le classement : écart relatif, ou 100 % pour un changement de texte ou d'état, un mois de glissement pour une date. */
function poidsEcart(e: Ecart): number {
  if (e.relatif !== null) return Math.abs(e.relatif);
  if (e.delta === null) return 1;
  return e.type === "date" || e.type === "duree" ? Math.min(1, Math.abs(e.delta) / 30) : 1;
}

export function principaux(ctx: Contexte, r: Source & { nombre: number; significatifs: boolean }): { elements: ElementPrincipal[]; total: number } {
  const lieu = lieuDe(ctx, r), { c, v } = lieu;
  if (r.colonne) rangColonne(c, r.colonne);
  const retenus = v.resultat.ecarts.filter((e) => (!r.colonne || e.colonne === r.colonne) && (!r.significatifs || e.significatif));
  const tries = [...retenus].sort((a, b) => (r.colonne ? Math.abs(b.delta ?? 0) - Math.abs(a.delta ?? 0) : poidsEcart(b) - poidsEcart(a)));
  // Commentaire courant : le plus récent du fil de l'ancre, saisi sous le principal actuel pour cette version.
  const courant = (e: Ecart) => fil(ctx.revue, c.comparaison.id, e.cle, e.colonne).find((m) => m.version === v.ref.id && m.periode === ctx.revue.principal.id);
  return { elements: tries.slice(0, r.nombre).map((e) => { const m = courant(e); return { ecart: e, ligne: nomDeLigne(c, v.ref.id, e.cle), commentaire: m?.texte || null, suivi: m?.suivi ?? false, justifie: m?.statut === "justifie" }; }), total: retenus.length };
}

/** Avancement de la justification et sa portée : un tableau face à une version, ou toute la revue (chaque tableau face à sa version la plus proche). Règle commune de `etat`, la même que le volet et la présentation. */
export function jauge(ctx: Contexte, r: Pick<Source, "comparaison" | "version">): Avancement & { portee: string } {
  if (!r.comparaison) {
    if (!ctx.comparaisons.length) throw new SourceAbsente("Aucun tableau de la revue n'est chargé.");
    return { ...avancementDeRevue(ctx.revue, ctx.comparaisons), portee: "Toute la revue · chaque tableau face à sa version la plus proche" };
  }
  const { c, v } = lieuDe(ctx, r);
  return { ...avancement(ctx.revue, c, v.ref.id), portee: `${c.comparaison.tableau} · ${ctx.revue.principal.libelle} face à ${v.ref.libelle}` };
}

export interface LigneExtrait { cle: string; etat: LigneComparee["etat"]; cellules: { texte: string; ecart: Ecart | null }[] }

/** Colonnes de l'extrait : celles choisies (liste JSON), sinon le pivot et les quatre colonnes qui portent le plus d'écarts. */
export function colonnesExtrait(c: ComparaisonChargee, v: VersionChargee | undefined, choisies: string): string[] {
  let lues: unknown = [];
  try {
    if (choisies) lues = JSON.parse(choisies);
  } catch (erreur) {
    throw new SourceAbsente(`Colonnes de l'extrait illisibles (${erreur instanceof Error ? erreur.message : String(erreur)})\u00a0: choisissez-les à nouveau.`);
  }
  const liste = Array.isArray(lues) ? lues.filter((x): x is string => typeof x === "string") : [];
  if (liste.length) return liste;
  const parColonne = new Map<string, number>();
  for (const e of v?.resultat.ecarts ?? []) parColonne.set(e.colonne, (parColonne.get(e.colonne) ?? 0) + 1);
  const autres = [...parColonne].filter(([nom]) => !c.comparaison.pivot.includes(nom)).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([nom]) => nom);
  return [...c.comparaison.pivot, ...c.principale.colonnes.map((x) => x.nom).filter((nom) => autres.includes(nom))];
}

export function extrait(ctx: Contexte, r: Source & { colonnes: string; filtre: "ecarts" | "toutes"; nombre: number }): { colonnes: string[]; lignes: LigneExtrait[]; total: number } {
  const lieu = lieuDe(ctx, r), { c, v } = lieu;
  const colonnes = colonnesExtrait(c, v, r.colonnes);
  const rangs = colonnes.map((nom) => rangColonne(c, nom));
  const retenues = v.resultat.lignes.filter((l) => r.filtre === "toutes" || l.etat !== "commune" || rangs.some((j) => l.ecarts[j] !== null));
  return { colonnes, total: retenues.length, lignes: retenues.slice(0, r.nombre).map((l) => ({ cle: l.cle, etat: l.etat, cellules: colonnes.map((nom, i) => ({ texte: texteCellule(c, v, l, nom), ecart: l.ecarts[rangs[i]] })) })) };
}
