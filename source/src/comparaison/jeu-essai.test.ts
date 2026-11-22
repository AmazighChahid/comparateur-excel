// Essai d'intégration : suivis 09 et 10 du jeu d'essai lus par le module lecture, quatre tableaux comparés, résultat confronté à attendu.json.
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { lireTableau, ouvrirClasseur } from "../lecture/index";
import type { CelluleLue, ResultatComparaison, TableauLu, TypeDonnee, Valeur } from "../types";
import { candidatsPivot, comparer, lignesSommables, proposerCorrespondance, proposerReglages } from "./index";

interface CleAttendue { cle: string[]; occurrence: number }
interface CelluleAttendue extends CleAttendue { colonne: string; type: TypeDonnee; cas: string; avant: Valeur; apres: Valeur }
interface TableauAttendu { principale: string; comparee: string; pivot: string[]; colonnes: { renommees: { comparee: string; principale: string }[]; ajoutees: string[]; retirees: string[] }; lignes: { ajoutees: CleAttendue[]; supprimees: CleAttendue[]; nonRapprocheesPrincipale: { rang: number }[]; nonRapprocheesComparee: { rang: number }[] }; cellules: CelluleAttendue[] }
interface Attendu { comparaisons: { principal: string; compare: string; tableaux: TableauAttendu[] }[] }

const EXEMPLE = `${process.env.COMPARATEUR_PROJET}\\essais\\jeu-essai`;
const PRINCIPAL = "Suivi coûts projet ATLAS - 2026-10.xlsx";
const COMPARE = "Suivi coûts projet ATLAS - 2026-09.xlsx";
const ouvrir = (nom: string) => ouvrirClasseur(nom, new Uint8Array(readFileSync(`${EXEMPLE}\\${nom}`)));
// JSON du jeu d'essai, écrit par son générateur : sa forme est celle de LISEZ-MOI.md.
const attendu: Attendu = JSON.parse(readFileSync(`${EXEMPLE}\\attendu.json`, "utf-8"));
const comparaison = attendu.comparaisons.find((c) => c.principal === PRINCIPAL && c.compare === COMPARE);
/** Écarts d'attendu.json à la règle (catégorie : texte, 5 lignes au moins, au plus max(12, 20 % des lignes) valeurs distinctes) : la règle prévaut. */
const TYPES_DU_BRIEF: Record<string, TypeDonnee> = { "T_CAT/Pilote du lot": "categorie", "T_Risques/Pilote": "categorie" };

/** Clé d'attendu.json écrite comme celle du module : texte normalisé (« # » doublé), date ISO en « JJ/MM/AAAA », occurrence en « #n ». */
function cleDuModule(cle: CleAttendue): string {
  const morceaux = cle.cle.map((m) => (/^\d{4}-\d{2}-\d{2}$/.test(m) ? m.split("-").reverse().join("/") : m.replace(/\s+/g, " ").trim().toLowerCase().replace(/#/g, "##")));
  return morceaux.join("¦") + (cle.occurrence > 1 ? `#${cle.occurrence}` : "");
}

/** Valeur écrite pour la comparaison : nombre à 12 chiffres significatifs (résultats de formule à 1e-9 près). */
const ecrire = (valeur: Valeur): string => (valeur.t === "vide" ? "vide" : valeur.t === "nombre" ? `nombre:${Number(valeur.v.toPrecision(12))}` : `${valeur.t}:${valeur.v}`);
/** Valeur d'une cellule ; pour un lien modifié, attendu.json porte la cible du lien. */
const valeurDe = (cellule: CelluleLue | null, cas: string): Valeur => (cellule === null ? { t: "vide" } : cas === "lienModifie" ? { t: "texte", v: cellule.lien ?? "" } : cellule.valeur);

/** Cellules en écart du résultat, au format d'attendu.json. */
function cellulesDuResultat(principale: TableauLu, resultat: ResultatComparaison): string[] {
  return resultat.ecarts.map((e) => {
    const ligne = resultat.lignes[e.rang];
    const i = principale.colonnes.findIndex((c) => c.nom === e.colonne);
    const apres = ligne.principale === null ? null : principale.lignes[ligne.principale].cellules[i];
    return `${e.cle} | ${e.colonne} | ${e.cas} | ${ecrire(valeurDe(ligne.avant[i], e.cas))} | ${ecrire(valeurDe(apres, e.cas))}`;
  });
}

const trier = (liste: string[]) => [...liste].sort();
/** Somme d'une colonne sur les lignes données. */
function sommeDe(tableau: TableauLu, colonne: string, rangs: number[]): number {
  const j = tableau.colonnes.findIndex((c) => c.nom === colonne);
  let total = 0;
  for (const rang of rangs) {
    const valeur = tableau.lignes[rang].cellules[j].valeur;
    if (valeur.t === "nombre") total += valeur.v;
  }
  return total;
}
const manquants = (attendus: string[], obtenus: string[]) => attendus.filter((a) => !obtenus.includes(a));

test.each(comparaison?.tableaux ?? [])("$principale : correspondance, pivot, types, lignes et cellules conformes à attendu.json", async (t) => {
  const [classeurP, classeurC] = await Promise.all([ouvrir(PRINCIPAL), ouvrir(COMPARE)]);
  const principale = lireTableau(classeurP, t.principale);
  const comparee = lireTableau(classeurC, t.comparee);

  // Correspondance : renommages trouvés seuls, sauf Responsable ↔ Pilote du lot, posé à la main.
  const correspondance = proposerCorrespondance(principale, comparee);
  for (const renommee of t.colonnes.renommees) {
    const lien = correspondance.liens.find((l) => l.principale === renommee.principale);
    if (renommee.comparee === "Responsable") {
      expect(lien).toMatchObject({ comparee: null, confiance: "aucune" });
      Object.assign(lien ?? {}, { comparee: renommee.comparee, confiance: "manuelle" });
      correspondance.orphelines = correspondance.orphelines.filter((o) => o !== renommee.comparee);
    } else expect(lien).toMatchObject({ comparee: renommee.comparee, confiance: "proche" });
  }
  expect(correspondance.liens.filter((l) => l.comparee === null).map((l) => l.principale)).toEqual(t.colonnes.ajoutees);
  expect(correspondance.orphelines).toEqual(t.colonnes.retirees);

  const candidats = candidatsPivot(principale, comparee, correspondance);
  expect(candidats[0].colonnes).toEqual(t.pivot);
  const reglages = proposerReglages(principale, t.pivot);
  expect(Object.fromEntries(t.cellules.map((c) => [c.colonne, reglages[c.colonne].type]))).toEqual(Object.fromEntries(t.cellules.map((c) => [c.colonne, TYPES_DU_BRIEF[`${t.principale}/${c.colonne}`] ?? c.type])));

  const resultat = comparer(principale, comparee, correspondance, t.pivot, reglages);
  // Écarts sous la précision affichée : comptés, jamais significatifs.
  const sousPrecision = resultat.ecarts.filter((e) => e.libelle.startsWith("< "));
  console.log(`${t.principale} : ${resultat.ecarts.length} écarts, dont ${sousPrecision.length} sous la précision affichée (${resultat.bilan.significatifs} significatifs) ; ${sousPrecision.map((e) => `${e.cle} ${e.colonne} ${e.avant} → ${e.apres} ${e.libelle}`).join(" ; ")}`);
  expect(sousPrecision.every((e) => !e.significatif)).toBe(true);
  // Total du CAT : il concorde avec la somme des seules lignes de premier niveau de plan, dans les deux tables.
  if (t.principale === "T_CAT") {
    const premierNiveau = (tableau: TableauLu) => sommeDe(tableau, "CAT", tableau.lignes.flatMap((l, rang) => (l.niveau === Math.min(...tableau.lignes.map((m) => m.niveau)) ? [rang] : [])));
    const total = resultat.totaux["CAT"];
    console.log(`T_CAT, total du CAT : 10 = ${total.principale}, 09 = ${total.comparee}, origine ${total.origine} ; premier niveau : 10 = ${premierNiveau(principale)}, 09 = ${premierNiveau(comparee)} ; lignes sommables : 10 = ${sommeDe(principale, "CAT", lignesSommables(principale))} (${lignesSommables(principale).length} lignes), 09 = ${sommeDe(comparee, "CAT", lignesSommables(comparee))} (${lignesSommables(comparee).length} lignes).`);
    expect(total.principale).toBeCloseTo(premierNiveau(principale), 6);
    expect(total.comparee).toBeCloseTo(premierNiveau(comparee), 6);
  }
  const cles = (etat: string) => trier(resultat.lignes.filter((l) => l.etat === etat).map((l) => l.cle));
  expect(cles("ajoutee")).toEqual(trier(t.lignes.ajoutees.map(cleDuModule)));
  expect(cles("supprimee")).toEqual(trier(t.lignes.supprimees.map(cleDuModule)));
  const nonRapprochees = resultat.lignes.filter((l) => l.etat === "nonRapprochee");
  expect(nonRapprochees.flatMap((l) => (l.principale === null ? [] : [l.principale + 1]))).toEqual(t.lignes.nonRapprocheesPrincipale.map((n) => n.rang));
  expect(nonRapprochees.flatMap((l) => (l.comparee === null || l.principale !== null ? [] : [l.comparee + 1]))).toEqual(t.lignes.nonRapprocheesComparee.map((n) => n.rang));

  const attendues = t.cellules.map((c) => `${cleDuModule(c)} | ${c.colonne} | ${c.cas} | ${ecrire(c.avant)} | ${ecrire(c.apres)}`);
  const obtenues = cellulesDuResultat(principale, resultat);
  expect({ manquantes: manquants(attendues, obtenues), enTrop: manquants(obtenues, attendues) }).toEqual({ manquantes: [], enTrop: [] });
});

test("attendu.json porte la comparaison 10 → 09 et ses quatre tableaux", () => {
  expect(comparaison?.tableaux.map((t) => t.principale)).toEqual(["T_CAT", "T_Risques", "T_Provisions", "T_Chronique"]);
});
