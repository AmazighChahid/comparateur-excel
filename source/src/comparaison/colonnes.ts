// Correspondance des colonnes de deux tableaux : en-têtes normalisés, liens exacts puis proches, colonnes orphelines.
import type { Correspondance, LienColonne, Nature, TableauLu } from "../types";

/** En-tête comparable : bords, casse, accents, espaces multiples et sauts de ligne ignorés. */
export const normaliserEntete = (entete: string): string => entete.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();

/** Mot entier de la liste dans un en-tête normalisé, au singulier ou au pluriel. */
export const mots = (liste: string[]): RegExp => new RegExp(`(^|[^a-z0-9])(${liste.join("|")})[sx]?([^a-z0-9]|$)`);
const CODE = mots(["code", "id", "n°", "numero", "reference", "ref", "matricule"]);

/** En-tête qui nomme un code ou un identifiant : « Code WBS », « ID risque », « N° commande ». */
export const enteteDeCode = (entete: string): boolean => CODE.test(normaliserEntete(entete));

/** Une erreur d'Excel ne dit rien du type de la colonne : elle n'est comptée ni dans les natures ni dans les parts. */
export const porteUnType = (nature: Nature): boolean => nature !== "vide" && nature !== "erreur";

/** Nombre de cellules de chaque nature dans une colonne, vides et erreurs écartées. */
export function comptesNatures(tableau: TableauLu, indice: number): Map<Nature, number> {
  const comptes = new Map<Nature, number>();
  for (const ligne of tableau.lignes) {
    const nature = ligne.cellules[indice].nature;
    if (porteUnType(nature)) comptes.set(nature, (comptes.get(nature) ?? 0) + 1);
  }
  return comptes;
}

/** Nature la plus fréquente des cellules, vides et erreurs écartées ; « vide » si aucune. */
export function natureDominante(tableau: TableauLu, indice: number): Nature {
  let dominante: Nature = "vide";
  let maximum = 0;
  for (const [nature, compte] of comptesNatures(tableau, indice)) if (compte > maximum) [dominante, maximum] = [nature, compte];
  return dominante;
}

// Reste admis entre deux en-têtes dont l'un contient l'autre : une unité, entre parenthèses ou crochets, ou un symbole courant.
const UNITE = /^(\(.*\)|\[.*\]|(en )?(k?€|m€|k?eur|%|j|jours|h|heures|mois|etp|ht|ttc))$/;

/** Un en-tête contient l'autre au début ou à la fin, le reste étant une unité : « reste a engager » et « reste a engager (k€) ». */
function contientAUnitePres(a: string, b: string): boolean {
  const [court, long] = a.length <= b.length ? [a, b] : [b, a];
  if (!court) return false;
  const reste = long.startsWith(court) ? long.slice(court.length) : long.endsWith(court) ? long.slice(0, long.length - court.length) : null;
  return reste !== null && UNITE.test(reste.trim());
}

/** Distance d'édition de Levenshtein. */
function distance(a: string, b: string): number {
  let precedente = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const courante = [i];
    for (let j = 1; j <= b.length; j++) courante[j] = Math.min(precedente[j] + 1, courante[j - 1] + 1, precedente[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    precedente = courante;
  }
  return precedente[b.length];
}

/** Ressemblance de deux en-têtes, de 0 à 1 : 1 − distance d'édition / longueur du plus long. */
const ressemblance = (a: string, b: string): number => 1 - distance(a, b) / Math.max(a.length, b.length, 1);

/** Nombres écrits dans un en-tête : « budget 2026 » et « budget 2024 » ne sont jamais proches. */
const nombresDe = (entete: string): string => (entete.match(/\d+/g) ?? []).join(" ");

export function proposerCorrespondance(principale: TableauLu, comparee: TableauLu): Correspondance {
  const entetesP = principale.colonnes.map((c) => normaliserEntete(c.nom));
  const entetesC = comparee.colonnes.map((c) => normaliserEntete(c.nom));
  const prises = new Set<number>();
  const liens = principale.colonnes.map((colonne, i): LienColonne => {
    const j = entetesC.findIndex((entete, k) => entete === entetesP[i] && !prises.has(k));
    if (j < 0) return { principale: colonne.nom, comparee: null, ignoree: false, confiance: "aucune" };
    prises.add(j);
    return { principale: colonne.nom, comparee: comparee.colonnes[j].nom, ignoree: false, confiance: "exacte" };
  });
  // Les liens proches ne se cherchent qu'une fois tous les liens exacts posés : l'exact passe avant.
  const naturesP = principale.colonnes.map((_, i) => natureDominante(principale, i));
  const naturesC = comparee.colonnes.map((_, j) => natureDominante(comparee, j));
  liens.forEach((lien, i) => {
    if (lien.comparee !== null) return;
    let retenue = -1;
    let meilleure = 0;
    entetesC.forEach((entete, j) => {
      if (prises.has(j) || naturesP[i] !== naturesC[j] || nombresDe(entetesP[i]) !== nombresDe(entete)) return;
      const score = contientAUnitePres(entetesP[i], entete) ? 1 : ressemblance(entetesP[i], entete);
      if (score >= 0.8 && score > meilleure) [retenue, meilleure] = [j, score];
    });
    if (retenue < 0) return;
    prises.add(retenue);
    lien.comparee = comparee.colonnes[retenue].nom;
    lien.confiance = "proche";
  });
  return { liens, orphelines: comparee.colonnes.filter((_, j) => !prises.has(j)).map((c) => c.nom) };
}
