// Essais des lignes lisibles de la revue : ordre, nature, commentaire courant, libellés.
import { describe, expect, it } from "vitest";
import type { LigneComparee } from "../types";
import { LIBELLES_CAUSE, LIBELLES_STATUT, lignesDeRevue, versionSuivante } from "./index";
import { NOVEMBRE, RESULTATS, revueEssai } from "./essai-revue";

describe("lignesDeRevue", () => {
  const lignes = lignesDeRevue(revueEssai(), RESULTATS);
  const resume = lignes.map((l) => [l.version, l.nature, l.pivot, l.colonne, l.statut, l.commentaire]);

  it("par version : écarts, lignes ajoutées et supprimées dans l'ordre des lignes ; puis commentaires sans écart ; puis antérieurs", () => {
    expect(resume).toHaveLength(7);
    expect(resume[0]).toEqual(["Septembre", "Écart", "1.1", "CAT", "Justifié", "Hausse confirmée, à suivre"]);
    expect(resume[1]).toEqual(["Septembre", "Ligne ajoutée", "1.4", "", "Justifié", "Lot ajouté au périmètre"]);
    expect(resume[2]).toEqual(["Septembre", "Ligne supprimée", "1.3", "", "À justifier", ""]);
    expect(resume[3]).toEqual(["Septembre", "Écart", "1.2", "Statut", "À justifier", ""]);
    expect(resume[4]).toEqual(["Août", "Écart", "1.1", "CAT", "À justifier", ""]);
    expect(resume[5]).toEqual(["", "Commentaire", "2.1", "Responsable", "Justifié", "Valeur à confirmer"]);
    expect(resume[6]).toEqual(["Août", "Commentaire antérieur", "1.1", "CAT", "Justifié", "Révision du devis"]);
  });

  it("reprend valeurs, écart, nombres, lecture et significatif de l'écart, cause et auteur du commentaire", () => {
    expect(lignes[0]).toEqual({ tableau: "T_CAT", pivot: "1.1", colonne: "CAT", principal: "Octobre", version: "Septembre", sorte: "ecart", etat: "justifie", nature: "Écart", avant: "100,0 k€", apres: "112,0 k€", ecart: "+12,0 k€", delta: 12, relatif: 0.12, lecture: "Défavorable", significatif: true, cause: "Prix", statut: "Justifié", commentaire: "Hausse confirmée, à suivre", auteur: "J. Benabdallah", suivi: true, date: "2026-11-12T09:30:00", ref: "[\"c1\",\"v09\",\"1.1\",\"CAT\"]" });
    expect(lignes[3]).toMatchObject({ lecture: "Neutre", delta: null, relatif: null, cause: "", auteur: "", date: "" });
    expect(lignes[1]).toMatchObject({ cause: "Périmètre", significatif: true, avant: "", ecart: "" });
  });

  it("un commentaire antérieur garde ses libellés de versions, sans statut", () => {
    expect(lignes[6]).toMatchObject({ principal: "Septembre", version: "Août", significatif: false, delta: null, etat: null, statut: "Justifié" });
  });

  it("codes sorte et etat de chaque ligne", () => {
    expect(lignes.map((l) => [l.sorte, l.etat])).toEqual([["ecart", "justifie"], ["ajoutee", "justifie"], ["supprimee", "aJustifier"], ["ecart", "aJustifier"], ["ecart", "aJustifier"], ["commentaire", "justifie"], ["anterieur", null]]);
  });

  it("cellule sans écart commentée deux fois : une seule ligne, le commentaire le plus récent", () => {
    const base = revueEssai();
    const reponse = { ...base.commentaires[3], id: "k6", texte: "Confirmée", date: "2026-11-12T08:00:00" };
    const lignesDeux = lignesDeRevue({ ...base, commentaires: [...base.commentaires, reponse] }, RESULTATS).filter((l) => l.sorte === "commentaire");
    expect(lignesDeux.map((l) => l.commentaire)).toEqual(["Confirmée"]);
  });

  it("ligne non rapprochée, de la principale ou de la comparée : aucune ligne", () => {
    const seule = (principale: number | null, comparee: number | null): LigneComparee => ({ cle: "∅3", etat: "nonRapprochee", principale, comparee, avant: [], ecarts: [] });
    const resultats = { c1: { v09: { ...RESULTATS.c1.v09, lignes: [seule(3, null), seule(null, 4)] } } };
    expect(lignesDeRevue(revueEssai(), resultats).filter((l) => l.pivot === "∅3")).toEqual([]);
  });

  it("après la version suivante, sans résultat encore : tous les commentaires sont antérieurs", () => {
    expect(lignesDeRevue(versionSuivante(revueEssai(), NOVEMBRE), {}).map((l) => l.nature)).toEqual(Array(5).fill("Commentaire antérieur"));
  });

  it("libellés en français", () => {
    expect(Object.values(LIBELLES_CAUSE)).toEqual(["Périmètre", "Prix", "Planning", "Risque", "Correction", "Autre"]);
    expect(LIBELLES_STATUT).toEqual({ aJustifier: "À justifier", justifie: "Justifié" });
  });

  it("drapeau « à suivre » et justification acceptée : colonnes Statut et À suivre", () => {
    const base = revueEssai();
    const revue = { ...base, commentaires: base.commentaires.map((c) => (c.id === "k3" ? { ...c, texte: "", accepte: true } : c)) };
    const l = lignesDeRevue(revue, RESULTATS);
    expect(l.map((x) => [x.pivot, x.statut, x.suivi])).toEqual([["1.1", "Justifié", true], ["1.4", "Justifié (accepté)", false], ["1.3", "À justifier", false], ["1.2", "À justifier", false], ["1.1", "À justifier", false], ["2.1", "Justifié", false], ["1.1", "Justifié", false]]);
  });
});
