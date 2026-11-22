// Relecture : cas limites des chemins, de la page de liste, de la copie de repli et du compte rendu ; un essai qui échoue montre un défaut.
import { describe, expect, it } from "vitest";
import type { LigneRevue, Revue, VersionRef } from "../types";
import { compteRendu } from "../exports/index";
import { lirePageListe, nomDeRepli, urlDuDossier } from "./liste";
import { ecrireAvecRepli } from "./poignee";
import type { PoigneeFichier, Repertoire } from "./poignee";

describe("chemin Windows en URL", () => {
  it("lettre de lecteur en minuscule, & et apostrophe, barres finales multiples", () => {
    expect(urlDuDossier("c:\\Revues\\Coût & délais d'été\\\\")).toBe("file:///c:/Revues/Co%C3%BBt%20%26%20d%C3%A9lais%20d'%C3%A9t%C3%A9/");
  });
  it("guillemets de l'Explorateur avec espaces autour", () => {
    expect(urlDuDossier("  \"C:\\a b\\c\"  ")).toBe("file:///C:/a%20b/c/");
  });
  it("chemin UNC : le serveur devient l'hôte de l'URL", () => {
    expect(urlDuDossier("\\\\serveur\\partage\\dossier")).toBe("file://serveur/partage/dossier/");
  });
});

describe("page de liste de Chromium", () => {
  const ligne = (nom: string, taille: string, date: string) => `<script>addRow(${JSON.stringify(nom)},"x",0,${taille},"…",${date},"…");</script>`;
  it("taille au-delà de 2 Go et nom à barre oblique inverse échappée", () => {
    expect(lirePageListe(ligne("a\\b.xlsx", "5368709120", "1794992400"))).toEqual([{ nom: "a\\b.xlsx", taille: 5368709120, modifie: 1794992400000 }]);
  });
  it("fichier daté d'avant 1970 (date négative) : il doit paraître", () => {
    expect(lirePageListe(ligne("Ancien.xlsx", "10", "-86400")).map((e) => e.nom)).toEqual(["Ancien.xlsx"]);
  });
  it("page qui n'est pas une liste de Chromium : erreur attendue, pas une liste vide", () => {
    expect(() => lirePageListe("<html><body>Contenu d'un fichier</body></html>")).toThrow();
  });
});

describe("nom de la copie de repli", () => {
  const date = new Date(2026, 10, 18, 9, 5);
  it("accents, espaces, parenthèses, points dans le nom, casse différente des copies existantes", () => {
    expect(nomDeRepli("Coût (v1.2) délais #2.xlsm", ["COÛT (V1.2) DÉLAIS #2_20261101-0900_v3.XLSM", "Coût (v1.2) délais #2_20261101-0900_v1.xlsx"], date)).toBe("Coût (v1.2) délais #2_20261118-0905_v4.xlsm");
  });
});

describe("écriture : message d'un refus sans copie préalable", () => {
  it("un fichier nouveau refusé n'est pas « ouvert dans Excel »", async () => {
    const poignee: PoigneeFichier = { getFile: async () => { throw new DOMException("absent", "NotFoundError"); }, createWritable: async () => { throw new DOMException("Accès refusé", "NotAllowedError"); } };
    const dossier: Repertoire = { getFileHandle: async (_nom, options) => { if (!options?.create) throw new DOMException("absent", "NotFoundError"); return poignee; }, getDirectoryHandle: async () => dossier, removeEntry: async () => {}, values: async function* () { yield* []; } };
    await expect(ecrireAvecRepli(dossier)("Nouveau.revue.json", new Uint8Array([1]))).rejects.toThrow(/^(?!.*ouvert dans Excel)/);
  });
});

describe("compte rendu Markdown", () => {
  const version = (id: string, libelle: string): VersionRef => ({ id, classeur: `${libelle}.xlsx`, libelle, regle: null });
  const REVUE: Revue = { format: 1, titre: "Revue", auteur: "JB", enregistree: null, principal: version("v2", "Octobre"), versions: [version("v1", "Septembre")], comparaisons: [], commentaires: [], pages: [] };
  const ligne = (commentaire: string): LigneRevue => ({ tableau: "T", pivot: "L01", colonne: "C", principal: "Octobre", version: "Septembre", sorte: "ecart", etat: "justifie", nature: "Écart", avant: "1", apres: "2", ecart: "+1", delta: 1, relatif: 1, lecture: "Neutre", significatif: true, cause: "", statut: "Justifié", commentaire, auteur: "", suivi: false, date: "", ref: "" });
  const rangee = (commentaire: string) => compteRendu(REVUE, [ligne(commentaire)], false).split("\n").filter((l) => l.startsWith("| L01"));
  it("retour chariot seul : la rangée reste sur une ligne", () => {
    expect(rangee("avant\rapres")[0]).not.toContain("\r");
  });
  it("barre déjà précédée d'une barre oblique inverse : la cellule n'est pas coupée", () => {
    expect(rangee("C:\\|D")[0]).not.toMatch(/(^|[^\\])(\\\\)*\\\\\|/);
  });
  it("chevrons : le texte ne se lit pas comme une balise HTML", () => {
    expect(rangee("voir <ancien lot>")[0]).not.toContain("<ancien lot>");
  });
});
