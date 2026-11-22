// Essais du déroulé de la présentation sur le jeu d'essai (octobre face à septembre, T_Risques puis T_CAT) : filtres de la grille, écarts présentés, lignes, lecture, ordre de lecture, non rapprochées.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { candidatsPivot, comparer, proposerCorrespondance, proposerReglages } from "../comparaison";
import type { ComparaisonChargee } from "../etat";
import { lireTableau, ouvrirClasseur } from "../lecture";
import { nouvelleRevue } from "../revue";
import type { Affichage, Commentaire, Comparaison, Revue, VersionRef } from "../types";
import { deroule, type Choix } from "./deroule";

const EXEMPLE = join(process.env.COMPARATEUR_PROJET ?? "", "essais", "jeu-essai");
const OCTOBRE: VersionRef = { id: "v10", classeur: "Suivi coûts projet ATLAS - 2026-10.xlsx", libelle: "Octobre 2026", regle: null };
const SEPTEMBRE: VersionRef = { id: "v09", classeur: "Suivi coûts projet ATLAS - 2026-09.xlsx", libelle: "Septembre 2026", regle: null };
const AFFICHAGE: Affichage = { zoom: 1, ecartsSeuls: false, supprimeesMasquees: false, fidele: false, groupes: null };
const TOUS: Choix = { retenus: "tous", lignes: [], lectures: [], ordre: "ligne" };

/** T_Risques, tous les pas par ligne : r-005 porte un commentaire de ligne (il passe avant ses cellules), r-009 · Échéance un commentaire de cellule ; la ligne au pivot vide (∅28) n'y est pas. */
const PAR_LIGNE = ["r-002 · ligne", "r-003 · Statut", "r-003 · Actif", "r-005 · ligne", "r-005 · Probabilité", "r-005 · Criticité", "r-006 · Provision (k€)", "r-007 · Impact (k€)", "r-007 · Criticité", "r-008 · Libellé", "r-009 · Échéance", "r-010 · Statut", "r-010 · Actif", "r-011 · ligne", "r-014 · Pilote", "r-015 · Statut", "r-019 · ligne", "r-021 · Statut", "r-021 · Actif", "r-017#2 · ligne", "r-031 · ligne", "r-032 · ligne", "r-033 · ligne", "r-034 · ligne"];
/** Même tableau par colonne : colonnes dans l'ordre de la principale (Libellé, Probabilité, Impact, Criticité, Provision, Pilote, Échéance, Statut, Actif), de haut en bas, puis ajoutées, supprimées, ligne commune commentée. */
const PAR_COLONNE = ["r-008 · Libellé", "r-005 · Probabilité", "r-007 · Impact (k€)", "r-005 · Criticité", "r-007 · Criticité", "r-006 · Provision (k€)", "r-014 · Pilote", "r-009 · Échéance", "r-003 · Statut", "r-010 · Statut", "r-015 · Statut", "r-021 · Statut", "r-003 · Actif", "r-010 · Actif", "r-021 · Actif", "r-031 · ligne", "r-032 · ligne", "r-033 · ligne", "r-034 · ligne", "r-002 · ligne", "r-011 · ligne", "r-019 · ligne", "r-017#2 · ligne", "r-005 · ligne"];
const AJOUTEES = ["r-031 · ligne", "r-032 · ligne", "r-033 · ligne", "r-034 · ligne"];
const SUPPRIMEES = ["r-002 · ligne", "r-011 · ligne", "r-019 · ligne", "r-017#2 · ligne"];

let revue: Revue;
let risques: ComparaisonChargee;
let cat: ComparaisonChargee;

const lire = async (ref: VersionRef, nom: string) => lireTableau(await ouvrirClasseur(ref.classeur, new Uint8Array(readFileSync(join(EXEMPLE, ref.classeur)))), nom);

/** Comparaison chargée d'un tableau d'octobre face à son pendant de septembre. */
async function charger(id: string, tableau: string, tableauCompare: string): Promise<ComparaisonChargee> {
  const p = await lire(OCTOBRE, tableau), c = await lire(SEPTEMBRE, tableauCompare);
  const correspondance = proposerCorrespondance(p, c);
  const pivot = candidatsPivot(p, c, correspondance)[0].colonnes;
  const comparaison: Comparaison = { id, tableau, pivot, parVersion: { v09: { tableau: tableauCompare, correspondance } }, reglages: proposerReglages(p, pivot), affichage: AFFICHAGE, annotations: [] };
  return { comparaison, principale: p, versions: [{ ref: SEPTEMBRE, tableau: c, resultat: comparer(p, c, correspondance, pivot, comparaison.reglages) }] };
}

const commentaire = (id: string, cle: string, colonne: string | null, texte: string): Commentaire => ({ id, comparaison: "c1", cle, colonne, periode: "v10", version: "v09", libellePrincipal: OCTOBRE.libelle, libelleVersion: SEPTEMBRE.libelle, avant: null, apres: null, ecart: null, texte, cause: null, statut: "justifie", suivi: false, accepte: false, auteur: "Essai", date: "2026-11-19T10:00:00.000Z" });

/** Même comparaison, affichage de la grille remplacé. */
const avec = (chargee: ComparaisonChargee, affichage: Partial<Affichage>): ComparaisonChargee => ({ ...chargee, comparaison: { ...chargee.comparaison, affichage: { ...AFFICHAGE, ...affichage } } });

/** Pas d'écart du déroulé, lus « clé · colonne » (« clé · ligne » pour un pas de ligne). */
const lus = (chargees: ComparaisonChargee[], choix: Partial<Choix> = {}) => deroule(revue, chargees, "v09", { ...TOUS, ...choix }, false).pas.flatMap((p) => (p.sorte === "ecart" || p.sorte === "ligne" ? [`${p.cle} · ${p.colonne ?? "ligne"}`] : []));

beforeAll(async () => {
  risques = await charger("c1", "T_Risques", "TableauRisques");
  cat = await charger("c2", "T_CAT", "T_CAT");
  revue = { ...nouvelleRevue(OCTOBRE, "Essai"), versions: [SEPTEMBRE], comparaisons: [risques.comparaison, cat.comparaison], commentaires: [commentaire("k1", "r-005", null, "Risque requalifié en comité."), commentaire("k2", "r-009", "Échéance", "Échéance repoussée par le client.")] };
});

describe("déroulé de la présentation (presentation/deroule.ts)", () => {
  it("par ligne : l'ordre du tableau ; lignes non rapprochées jamais présentées", () => {
    expect(lus([risques])).toEqual(PAR_LIGNE);
    expect(risques.versions[0].resultat.lignes.some((l) => l.etat === "nonRapprochee")).toBe(true);
  });

  it("par colonne : écarts colonne après colonne, de haut en bas, puis ajoutées, supprimées, lignes communes commentées", () => {
    expect(lus([risques], { ordre: "colonne" })).toEqual(PAR_COLONNE);
  });

  it("par colonne : tableau après tableau", () => {
    const pas = lus([risques, cat], { ordre: "colonne" });
    expect(pas.slice(0, PAR_COLONNE.length)).toEqual(PAR_COLONNE);
    expect(pas[PAR_COLONNE.length]).toBe("atl-2 · Budget initial");
    expect(pas.slice(-5)).toEqual(["atl-3.2.3 · ligne", "atl-4.1.3 · ligne", "atl-5.2.2 · ligne", "atl-2.2.3 · ligne", "atl-6.1.3 · ligne"]);
    const tableaux = deroule(revue, [risques, cat], "v09", { ...TOUS, ordre: "colonne" }, false).pas.flatMap((p) => (p.sorte === "ecart" || p.sorte === "ligne" ? [p.tableau] : []));
    expect(tableaux.lastIndexOf("T_Risques")).toBeLessThan(tableaux.indexOf("T_CAT"));
  });

  it("lignes : chaque choix seul, combinés ; aucun : toutes ; « Modifiées » couvre écarts de cellule et lignes communes commentées", () => {
    expect(lus([risques], { lignes: ["ajoutees"] })).toEqual(AJOUTEES);
    expect(lus([risques], { lignes: ["supprimees"] })).toEqual(SUPPRIMEES);
    expect(lus([risques], { lignes: ["modifiees"] })).toEqual(PAR_LIGNE.filter((p) => !AJOUTEES.includes(p) && !SUPPRIMEES.includes(p)));
    expect(lus([risques], { lignes: ["modifiees"] })).toContain("r-005 · ligne");
    expect(lus([risques], { lignes: ["supprimees", "ajoutees"] })).toEqual(PAR_LIGNE.filter((p) => AJOUTEES.includes(p) || SUPPRIMEES.includes(p)));
    expect(lus([risques], { lignes: [] })).toEqual(PAR_LIGNE);
  });

  it("lecture : porte sur les écarts de cellule, les pas de ligne passent ; plusieurs choix ; aucun : toutes", () => {
    expect(lus([risques], { lectures: ["defavorable"] })).toEqual(["r-002 · ligne", "r-005 · ligne", "r-009 · Échéance", "r-011 · ligne", "r-019 · ligne", "r-017#2 · ligne", ...AJOUTEES]);
    expect(lus([risques], { lectures: ["favorable"] })).not.toContain("r-009 · Échéance");
    const cat2 = lus([cat], { lectures: ["favorable", "defavorable"] });
    expect(cat2).toContain("atl-1 · Dépensé");
    expect(cat2).toContain("atl-1 · Avancement physique");
    expect(cat2).not.toContain("atl-1 · Engagé");
    expect(lus([cat], { lectures: [] })).toEqual(lus([cat]));
  });

  it("écarts présentés combinés aux lignes et à la lecture", () => {
    expect(lus([risques], { retenus: "commentes", lignes: ["modifiees"] })).toEqual(["r-005 · ligne", "r-009 · Échéance"]);
    expect(lus([risques], { retenus: "commentes", lignes: ["ajoutees"] })).toEqual([]);
    expect(lus([risques], { retenus: "significatifs", lignes: ["modifiees"], lectures: ["defavorable"] })).toEqual(["r-009 · Échéance"]);
    expect(lus([cat], { retenus: "significatifs" })).not.toContain("atl-1 · CAT");
    expect(lus([cat], { retenus: "significatifs", lectures: ["defavorable"] })).toContain("atl-1 · Dépensé");
  });

  it("comptes : écarts présentés sous les autres choix, Lignes sans le choix Lignes, Lecture sans le choix Lecture", () => {
    const { comptes } = deroule(revue, [risques], "v09", { retenus: "tous", lignes: ["modifiees"], lectures: ["defavorable"], ordre: "ligne" }, false);
    expect(comptes.retenus).toEqual({ commentes: 2, significatifs: 1, tous: 2 });
    expect(comptes.lignes).toEqual({ modifiees: 2, ajoutees: 4, supprimees: 4 });
    expect(comptes.lectures).toEqual({ favorable: 0, defavorable: 1, neutre: 14 });
  });

  it("filtres de la grille : textes retenus, règle, les deux ; filtres de lignes de la grille ignorés ; résumé par tableau", () => {
    expect(lus([avec(risques, { filtres: { Statut: ["Clos"] } })])).toEqual(["r-003 · Statut", "r-003 · Actif", "r-005 · ligne", "r-005 · Probabilité", "r-005 · Criticité", "r-008 · Libellé", "r-010 · Statut", "r-010 · Actif", "r-032 · ligne"]);
    // Une ligne supprimée se lit dans la comparée : r-011 (échéance du 08/06/2027 en septembre) passe.
    expect(lus([avec(risques, { regles: { Échéance: { op: "apres", date: "2027-03-01" } } })])).toEqual(["r-003 · Statut", "r-003 · Actif", "r-007 · Impact (k€)", "r-007 · Criticité", "r-008 · Libellé", "r-010 · Statut", "r-010 · Actif", "r-011 · ligne", "r-014 · Pilote", "r-032 · ligne", "r-034 · ligne"]);
    const deux = avec(risques, { filtres: { Statut: ["Clos"] }, regles: { Échéance: { op: "apres", date: "2027-03-01" } }, filtresLignes: ["ajoutees"] });
    expect(lus([deux])).toEqual(["r-003 · Statut", "r-003 · Actif", "r-008 · Libellé", "r-010 · Statut", "r-010 · Actif", "r-032 · ligne"]);
    expect(lus([deux], { ordre: "colonne" })).toEqual(["r-008 · Libellé", "r-003 · Statut", "r-010 · Statut", "r-003 · Actif", "r-010 · Actif", "r-032 · ligne"]);
    const { bilans } = deroule(revue, [deux, cat], "v09", TOUS, false);
    expect(bilans.map((b) => b.filtres)).toEqual([["Échéance : Après le 01/03/2027", "Statut : 1 valeur"], []]);
  });
});
