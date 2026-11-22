// Filtres par condition d'une colonne : bornes des périodes autour de la date du jour, libellé d'une règle, test d'une cellule.
import type { CelluleLue, RegleFiltre, UnitePeriode } from "../../types";

/** Test d'une cellule ; une case sans cellule vaut une cellule vide. */
export type Testeur = (cellule: CelluleLue | null | undefined) => boolean;

/** Jour 0 des séries d'Excel exprimé dans l'époque Unix : 25569 = 1970-01-01. */
const EPOQUE = 25569;
const JOUR_MS = 86400000;
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
/** Série d'Excel (jour entier) d'une date ISO. */
export const serieDe = (date: string): number => Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10))) / JOUR_MS + EPOQUE;
/** Date ISO d'une série d'Excel ; l'heure est ignorée. */
export const isoDe = (serie: number): string => new Date(Math.floor(serie - EPOQUE) * JOUR_MS).toISOString().slice(0, 10);

/** Bornes ISO, incluses, d'une période autour de `jour` (date du jour par défaut) ; semaine du lundi au dimanche. */
export function bornesPeriode(unite: UnitePeriode, decalage: number, jour = new Date()): [string, string] {
  const a = jour.getFullYear(), m = jour.getMonth(), j = jour.getDate();
  if (unite === "jour") return [iso(new Date(a, m, j + decalage)), iso(new Date(a, m, j + decalage))];
  if (unite === "semaine") {
    const lundi = j - ((jour.getDay() + 6) % 7) + 7 * decalage;
    return [iso(new Date(a, m, lundi)), iso(new Date(a, m, lundi + 6))];
  }
  if (unite === "mois") return [iso(new Date(a, m + decalage, 1)), iso(new Date(a, m + decalage + 1, 0))];
  if (unite === "trimestre") {
    const debut = Math.floor(m / 3) * 3 + 3 * decalage;
    return [iso(new Date(a, debut, 1)), iso(new Date(a, debut + 3, 0))];
  }
  return [`${a + decalage}-01-01`, `${a + decalage}-12-31`];
}

const PERIODES: Record<UnitePeriode, [string, string, string]> = { jour: ["Hier", "Aujourd'hui", "Demain"], semaine: ["La semaine dernière", "Cette semaine", "La semaine prochaine"], mois: ["Le mois dernier", "Ce mois", "Le mois prochain"], trimestre: ["Le trimestre dernier", "Ce trimestre", "Le trimestre prochain"], annee: ["L'année dernière", "Cette année", "L'année prochaine"] };
const jourCourt = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`;
const nombre = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 6 });
// Milliers séparés par U+202F en fr-FR : remplacés par une espace insécable.
const texteBrut = (n: number) => nombre.format(n).replace(/ /g, " ");

/** Libellé d'une règle : pastille du filtre, pied de la fenêtre, ouverture de la présentation ; `taux` : nombres écrits en % (0,5 → « 50 % »), comme ils se saisissent. */
export function libelleRegle(r: RegleFiltre, taux = false): string {
  const texteNombre = (n: number) => (taux ? `${texteBrut(n * 100)} %` : texteBrut(n));
  switch (r.op) {
    case "periode": return PERIODES[r.unite][r.decalage + 1];
    case "avant": return `Avant le ${jourCourt(r.date)}`;
    case "apres": return `Après le ${jourCourt(r.date)}`;
    case "entreDates": return `Du ${jourCourt(r.de)} au ${jourCourt(r.a)}`;
    case "egal": return `Égal à ${texteNombre(r.valeur)}`;
    case "superieur": return `Supérieur à ${texteNombre(r.valeur)}`;
    case "inferieur": return `Inférieur à ${texteNombre(r.valeur)}`;
    case "entre": return `Entre ${texteNombre(r.de)} et ${texteNombre(r.a)}`;
    case "premiers": return `${r.n} premiers`;
    case "derniers": return `${r.n} derniers`;
    case "auDessus": return "Au-dessus de la moyenne";
    case "auDessous": return "Au-dessous de la moyenne";
    case "contient": return `Contient « ${r.texte} »`;
    case "sansContenir": return `Ne contient pas « ${r.texte} »`;
    case "commence": return `Commence par « ${r.texte} »`;
    case "termine": return `Se termine par « ${r.texte} »`;
  }
}

const nombreDe = (c: CelluleLue | null | undefined): number | null => (c?.valeur.t === "nombre" ? c.valeur.v : null);
const sansAccents = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
/** Écart toléré sur « égal à » : un nombre tapé se compare à la valeur, pas à ses derniers chiffres binaires. */
const TOLERANCE = 1e-9;

/** Test d'une règle ; `cellules` : la colonne entière, d'où se calculent les rangs et la moyenne. Une cellule sans nombre ne passe aucune règle de nombre ni de date. */
export function testeur(r: RegleFiltre, cellules: readonly (CelluleLue | null | undefined)[], jour = new Date()): Testeur {
  const dans = (de: number, a: number): Testeur => (c) => { const n = nombreDe(c); return n !== null && Math.floor(n) >= de && Math.floor(n) <= a; };
  const nombres = () => cellules.flatMap((c) => { const n = nombreDe(c); return n === null ? [] : [n]; }).sort((x, y) => x - y);
  const compare = (test: (n: number) => boolean): Testeur => (c) => { const n = nombreDe(c); return n !== null && test(n); };
  const texte = (test: (t: string) => boolean): Testeur => (c) => test(sansAccents(c?.texte ?? ""));
  switch (r.op) {
    case "periode": { const [de, a] = bornesPeriode(r.unite, r.decalage, jour); return dans(serieDe(de), serieDe(a)); }
    case "avant": return dans(-Infinity, serieDe(r.date) - 1);
    case "apres": return dans(serieDe(r.date) + 1, Infinity);
    case "entreDates": return dans(serieDe(r.de), serieDe(r.a));
    case "egal": return compare((n) => Math.abs(n - r.valeur) <= TOLERANCE * Math.max(1, Math.abs(r.valeur)));
    case "superieur": return compare((n) => n > r.valeur);
    case "inferieur": return compare((n) => n < r.valeur);
    case "entre": return compare((n) => n >= Math.min(r.de, r.a) && n <= Math.max(r.de, r.a));
    // Ex aequo au seuil retenus, comme dans Excel.
    case "premiers": { const tri = nombres(); const seuil = tri[Math.max(0, tri.length - r.n)]; return compare((n) => seuil !== undefined && n >= seuil); }
    case "derniers": { const tri = nombres(); const seuil = tri[Math.min(tri.length, r.n) - 1]; return compare((n) => seuil !== undefined && n <= seuil); }
    case "auDessus": case "auDessous": {
      const tri = nombres();
      const moyenne = tri.reduce((s, x) => s + x, 0) / tri.length;
      return compare((n) => (r.op === "auDessus" ? n > moyenne : n < moyenne));
    }
    case "contient": return texte((t) => t.includes(sansAccents(r.texte)));
    case "sansContenir": return texte((t) => !t.includes(sansAccents(r.texte)));
    case "commence": return texte((t) => t.startsWith(sansAccents(r.texte)));
    case "termine": return texte((t) => t.endsWith(sansAccents(r.texte)));
  }
}
