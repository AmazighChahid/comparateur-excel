// Actualisation sur le jeu d'essai : classeurs changés (taille, date) ou absents, tableaux relus dans le seul classeur changé, bilan des cellules et lignes changées, commentaire resté sans écart.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { candidatsPivot, proposerCorrespondance, proposerReglages } from "../comparaison";
import { lireTableau, ouvrirClasseur } from "../lecture";
import { nouvelleRevue } from "../revue";
import type { ClasseurOuvert, Revue, TableauLu, VersionRef } from "../types";
import { bilanActualisation, classeursChanges, empreintesDe, relireTableaux } from "./actualisation";
import { comparaisonsChargees } from "./calcul";
import { cleTableau } from "./contrat";
import { poserCommentaires } from "./operations";

const EXEMPLE = join(process.env.COMPARATEUR_PROJET ?? "", "essais", "jeu-essai");
const OCTOBRE: VersionRef = { id: "v10", classeur: "Suivi coûts projet ATLAS - 2026-10.xlsx", libelle: "Octobre 2026", regle: null };
const SEPTEMBRE: VersionRef = { id: "v09", classeur: "Suivi coûts projet ATLAS - 2026-09.xlsx", libelle: "Septembre 2026", regle: null };
const ouvrir = (fichier: string, nom = fichier) => ouvrirClasseur(nom, new Uint8Array(readFileSync(join(EXEMPLE, fichier))));

let revue: Revue;
let tableaux: Record<string, TableauLu>;
let aout: ClasseurOuvert;

beforeAll(async () => {
  const p = lireTableau(await ouvrir(OCTOBRE.classeur), "T_Risques"), c = lireTableau(await ouvrir(SEPTEMBRE.classeur), "TableauRisques");
  const correspondance = proposerCorrespondance(p, c);
  const pivot = candidatsPivot(p, c, correspondance)[0].colonnes;
  tableaux = { [cleTableau(OCTOBRE.classeur, "T_Risques")]: p, [cleTableau(SEPTEMBRE.classeur, "TableauRisques")]: c };
  revue = { ...nouvelleRevue(OCTOBRE, "Essai"), versions: [SEPTEMBRE], comparaisons: [{ id: "c1", tableau: "T_Risques", pivot, parVersion: { v09: { tableau: "TableauRisques", correspondance } }, reglages: proposerReglages(p, pivot), affichage: { zoom: 1, ecartsSeuls: false, supprimeesMasquees: false, fidele: false, groupes: null }, annotations: [] }] };
  // Le classeur de septembre « change sur le disque » : son contenu devient celui d'août, sous le même nom.
  aout = await ouvrir("Suivi coûts projet ATLAS - 2026-08.xlsx", SEPTEMBRE.classeur);
});

describe("actualisation (etat/actualisation.ts)", () => {
  it("ne retient que les classeurs dont la taille ou la date a changé ; un classeur disparu est signalé à part", () => {
    const entrees = [{ nom: OCTOBRE.classeur, taille: 100, modifie: 1 }, { nom: SEPTEMBRE.classeur, taille: 90, modifie: 1 }];
    const empreintes = empreintesDe(revue, entrees);
    expect(classeursChanges(revue, empreintes, entrees)).toEqual({ changes: [], absents: [] });
    expect(classeursChanges(revue, empreintes, [entrees[0], { ...entrees[1], modifie: 2 }]).changes).toEqual([SEPTEMBRE.classeur]);
    expect(classeursChanges(revue, empreintes, [{ ...entrees[0], taille: 101 }, entrees[1]]).changes).toEqual([OCTOBRE.classeur]);
    expect(classeursChanges(revue, empreintes, [entrees[0]]).absents).toEqual([SEPTEMBRE.classeur]);
  });

  it("relit les seuls tableaux du classeur changé et dit ce qui a changé : cellules, lignes ajoutées ou supprimées", () => {
    const relus = relireTableaux(revue, tableaux, { [SEPTEMBRE.classeur]: aout });
    expect(relus[cleTableau(OCTOBRE.classeur, "T_Risques")]).toBe(tableaux[cleTableau(OCTOBRE.classeur, "T_Risques")]);
    expect(relus[cleTableau(SEPTEMBRE.classeur, "TableauRisques")]).not.toBe(tableaux[cleTableau(SEPTEMBRE.classeur, "TableauRisques")]);
    const bilan = bilanActualisation(revue, comparaisonsChargees(revue, tableaux), comparaisonsChargees(revue, relus));
    expect(bilan.cellules.length).toBeGreaterThan(0);
    expect(bilan.lignes).toBeGreaterThan(0);
    expect(bilanActualisation(revue, comparaisonsChargees(revue, tableaux), comparaisonsChargees(revue, tableaux))).toEqual({ cellules: [], lignes: 0, sansEcart: 0 });
  });

  it("un commentaire dont l'écart disparaît reste dans la revue et est compté sans écart", () => {
    const avant = comparaisonsChargees(revue, tableaux);
    const ecart = avant[0].versions[0].resultat.ecarts.find((e) => e.colonne === "Statut");
    if (!ecart) throw new Error("écart de statut attendu dans le jeu d'essai");
    const commentee = poserCommentaires(revue, [{ comparaison: "c1", cle: ecart.cle, colonne: ecart.colonne, version: "v09", avant: ecart.avant, apres: ecart.apres, ecart: ecart.libelle, texte: "Risque clos après les essais.", cause: "risque" }], "Essai", "2026-11-19T10:00:00.000Z");
    const v = avant[0].versions[0];
    const apres = [{ ...avant[0], versions: [{ ...v, resultat: { ...v.resultat, ecarts: v.resultat.ecarts.filter((e) => e !== ecart) } }] }];
    const bilan = bilanActualisation(commentee, avant, apres);
    expect(bilan.cellules).toEqual([{ comparaison: "c1", cle: ecart.cle, colonne: "Statut" }]);
    expect(bilan.sansEcart).toBe(1);
    expect(commentee.commentaires).toHaveLength(1);
  });
});
