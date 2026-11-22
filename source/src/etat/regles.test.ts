// Essais des règles communes de l'état sur le jeu d'essai : nom d'une ligne, avancement, statut d'un commentaire, identité des comparaisons chargées, brouillon à proposer.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { candidatsPivot, proposerCorrespondance, proposerReglages } from "../comparaison";
import { lireTableau, ouvrirClasseur } from "../lecture";
import { nouvelleRevue } from "../revue";
import type { Revue, TableauLu, VersionRef } from "../types";
import { brouillonAProposer } from "./brouillons";
import { comparaisonsChargees, stabiliser } from "./calcul";
import { cleTableau, type AncreCommentaire, type ComparaisonChargee, type SaisieCommentaire } from "./contrat";
import { bascule, poserCommentaires } from "./operations";
import { avancement, momentDeSignature, nomDeLigne } from "./regles";

const EXEMPLE = join(process.env.COMPARATEUR_PROJET ?? "", "essais", "jeu-essai");
const OCTOBRE: VersionRef = { id: "v10", classeur: "Suivi coûts projet ATLAS - 2026-10.xlsx", libelle: "Octobre 2026", regle: null };
const SEPTEMBRE: VersionRef = { id: "v09", classeur: "Suivi coûts projet ATLAS - 2026-09.xlsx", libelle: "Septembre 2026", regle: null };

let revue: Revue;
let tableaux: Record<string, TableauLu>;
let chargee: ComparaisonChargee;

const lire = async (ref: VersionRef, nom: string) => lireTableau(await ouvrirClasseur(ref.classeur, new Uint8Array(readFileSync(join(EXEMPLE, ref.classeur)))), nom);
const saisie = (cle: string, colonne: string | null, texte: string, drapeaux: Pick<SaisieCommentaire, "suivi" | "accepte"> = {}): SaisieCommentaire => ({ comparaison: "c1", cle, colonne, version: "v09", avant: null, apres: null, ecart: null, texte, cause: null, ...drapeaux });
const ancre = (cle: string, colonne: string | null): AncreCommentaire => ({ comparaison: "c1", cle, colonne, version: "v09", avant: null, apres: null, ecart: null });

beforeAll(async () => {
  const p = await lire(OCTOBRE, "T_Risques"), c = await lire(SEPTEMBRE, "TableauRisques");
  const correspondance = proposerCorrespondance(p, c);
  const pivot = candidatsPivot(p, c, correspondance)[0].colonnes;
  tableaux = { [cleTableau(OCTOBRE.classeur, "T_Risques")]: p, [cleTableau(SEPTEMBRE.classeur, "TableauRisques")]: c };
  revue = { ...nouvelleRevue(OCTOBRE, "Essai"), versions: [SEPTEMBRE], comparaisons: [{ id: "c1", tableau: "T_Risques", pivot, parVersion: { v09: { tableau: "TableauRisques", correspondance } }, reglages: proposerReglages(p, pivot), affichage: { zoom: 1, ecartsSeuls: false, supprimeesMasquees: false, fidele: false, groupes: null }, annotations: [] }] };
  chargee = comparaisonsChargees(revue, tableaux)[0];
});

describe("règles communes (etat/regles.ts)", () => {
  it("nom d'une ligne : texte du pivot, comparée pour une supprimée, « Ligne n » pour un pivot vide ; jamais la clé normalisée", () => {
    const lignes = chargee.versions[0].resultat.lignes;
    const commune = lignes.find((l) => l.etat === "commune");
    const supprimee = lignes.find((l) => l.etat === "supprimee");
    const vide = lignes.find((l) => l.etat === "nonRapprochee" && l.principale !== null);
    expect(commune && nomDeLigne(chargee, "v09", commune.cle)).toBe("R-001");
    expect(supprimee && nomDeLigne(chargee, "v09", supprimee.cle)).toBe("R-002");
    expect(vide && nomDeLigne(chargee, "v09", vide.cle)).toMatch(/^Ligne \d+$/);
  });

  it("avancement : écarts significatifs, lignes ajoutées et supprimées, chacun à son statut ; « à suivre » compté à part", () => {
    const depart = avancement(revue, chargee, "v09");
    const r = chargee.versions[0].resultat;
    expect(depart.significatifs).toBe(r.ecarts.filter((e) => e.significatif).length + r.bilan.ajoutees + r.bilan.supprimees);
    expect(depart.aJustifier).toBe(depart.significatifs);
    const ajoutee = r.lignes.find((l) => l.etat === "ajoutee");
    const ecart = r.ecarts.find((e) => e.significatif);
    if (!ajoutee || !ecart) throw new Error("jeu d'essai sans ligne ajoutée ni écart significatif");
    const apres = avancement(poserCommentaires(revue, [saisie(ajoutee.cle, null, "Nouveau risque"), saisie(ecart.cle, ecart.colonne, "", { suivi: true }), saisie(ajoutee.cle, null, "Nouveau risque", { suivi: true })], "Essai", "2026-11-18T10:00:00.000Z"), chargee, "v09");
    expect(apres).toEqual({ significatifs: depart.significatifs, justifies: 1, aJustifier: depart.significatifs - 1, aSuivre: 2 });
  });

  it("justification automatique : texte non vide = justifié, texte vidé = à justifier, accepté sans texte = justifié ; drapeau et coche gardés d'une saisie à l'autre", () => {
    const date = "2026-11-18T10:00:00.000Z";
    const poser = (r: Revue, s: SaisieCommentaire) => poserCommentaires(r, [s], "Essai", date);
    const etat = (r: Revue) => r.commentaires.map((c) => [c.statut, c.suivi, c.accepte]);
    const un = poser(revue, saisie("r-001", "Statut", "Vu en comité"));
    expect(etat(un)).toEqual([["justifie", false, false]]);
    expect(etat(poser(un, saisie("r-001", "Statut", " ")))).toEqual([["aJustifier", false, false]]);
    const accepte = poser(revue, saisie("r-001", "Statut", "", { accepte: true, suivi: true }));
    expect(etat(accepte)).toEqual([["justifie", true, true]]);
    expect(etat(poser(poser(accepte, saisie("r-001", "Statut", "Relancé")), saisie("r-001", "Statut", "")))).toEqual([["justifie", true, true]]);
    expect(etat(poser(accepte, saisie("r-001", "Statut", "", { accepte: false })))).toEqual([["aJustifier", true, false]]);
  });

  it("bascules : la coche accepte puis lève l'acceptation, le drapeau se pose et s'enlève sans toucher à la justification ; texte et cause gardés", () => {
    const date = "2026-11-18T10:00:00.000Z";
    const basculer = (r: Revue, champ: "accepte" | "suivi") => poserCommentaires(r, [bascule(r, ancre("r-001", "Statut"), champ)], "Essai", date);
    const etat = (r: Revue) => r.commentaires.map((c) => [c.statut, c.suivi, c.accepte, c.texte]);
    const accepte = basculer(revue, "accepte");
    expect(etat(accepte)).toEqual([["justifie", false, true, ""]]);
    expect(etat(basculer(accepte, "accepte"))).toEqual([["aJustifier", false, false, ""]]);
    const suivi = basculer(revue, "suivi");
    expect(etat(suivi)).toEqual([["aJustifier", true, false, ""]]);
    const ecrit = poserCommentaires(suivi, [{ ...saisie("r-001", "Statut", "Vu"), cause: "prix" }], "Essai", date);
    expect(etat(basculer(ecrit, "suivi"))).toEqual([["justifie", false, false, "Vu"]]);
    expect(basculer(ecrit, "suivi").commentaires[0].cause).toBe("prix");
  });

  it("un commentaire ne change ni la comparaison chargée, ni ses versions, ni ses résultats, ni la liste", () => {
    const avant = comparaisonsChargees(revue, tableaux);
    const commentee = poserCommentaires(revue, [saisie("r-001", "Statut", "Vu")], "Essai", "2026-11-18T10:00:00.000Z");
    const apres = comparaisonsChargees(commentee, tableaux);
    expect(apres[0]).toBe(avant[0]);
    expect(stabiliser(apres, avant)).toBe(avant);
    const regle = { ...commentee, comparaisons: commentee.comparaisons.map((c) => ({ ...c, reglages: { ...c.reglages } })) };
    expect(comparaisonsChargees(regle, tableaux)[0]).not.toBe(avant[0]);
  });

  it("brouillon à proposer : différent de la revue enregistrée, et la prolongeant ou gardé après elle", () => {
    const enregistree = { ...revue, enregistree: "2026-11-18T10:00:00.000Z" };
    const modifie = { ...enregistree, titre: "Revue modifiée" };
    expect(brouillonAProposer({ revue: enregistree, garde: "2026-11-18T11:00:00.000Z" }, enregistree)).toBeNull();
    expect(brouillonAProposer({ revue: modifie, garde: null }, enregistree)?.revue.titre).toBe("Revue modifiée");
    expect(brouillonAProposer({ revue: { ...modifie, enregistree: "2026-11-18T09:00:00.000Z" }, garde: "2026-11-18T11:00:00.000Z" }, enregistree)?.revue.titre).toBe("Revue modifiée");
    expect(brouillonAProposer({ revue: { ...modifie, enregistree: "2026-11-18T08:00:00.000Z" }, garde: "2026-11-18T09:00:00.000Z" }, enregistree)).toBeNull();
  });
});

describe("signature des commentaires", () => {
  it("demande le nom une fois, tout de suite hors présentation, à la sortie pendant une présentation, jamais quand il est connu", () => {
    expect(momentDeSignature("", false, false)).toBe("maintenant");
    expect(momentDeSignature("", false, true)).toBe("sortiePresentation");
    expect(momentDeSignature("", true, false)).toBe("jamais");
    expect(momentDeSignature("Claire Essai", false, true)).toBe("jamais");
  });
});
