// Classeurs ajoutés : tri des fichiers reçus (classeurs seuls, doublons, noms pris), fusion avec la liste du dossier, lecture et écriture par fichier ou par poignée.
import { describe, expect, it } from "vitest";
import type { Dossier, EntreeDossier } from "../types";
import { dossierAvecAjouts, droitEcriture, trierAjouts, type ClasseurAjoute, type PoigneeAjout } from "./ajouts";

const octets = (texte: string) => new TextEncoder().encode(texte);
const fichier = (nom: string, texte: string, modifie: number) => new File([octets(texte)], nom, { lastModified: modifie });
const ajout = (nom: string, texte: string, modifie: number): ClasseurAjoute => ({ nom, taille: octets(texte).length, modifie, origine: null, fichier: fichier(nom, texte, modifie), poignee: null });

function dossierImite(entrees: EntreeDossier[], ecrits?: string[]): Dossier {
  return { libelle: "C:\\Suivi", mode: "chemin", lister: async () => entrees, lire: async (nom) => octets(`dossier:${nom}`), ecrire: ecrits ? async (nom) => void ecrits.push(nom) : null };
}

describe("tri des fichiers reçus", () => {
  const liste: EntreeDossier[] = [{ nom: "Suivi 2026-09.xlsx", taille: 4, modifie: 100 }];
  it("prend les classeurs, refuse les autres fichiers en les nommant, écarte les doublons exacts", () => {
    const tri = trierAjouts([ajout("Suivi 2026-10.xlsx", "octo", 300), ajout("notes.txt", "x", 1), ajout("Budget.XLSM", "bud", 200), ajout("suivi 2026-09.xlsx", "sept", 100)], liste);
    expect(tri.pris.map((a) => a.nom)).toEqual(["Suivi 2026-10.xlsx", "Budget.XLSM"]);
    expect(tri.refuses).toEqual([{ nom: "notes.txt", motif: "pas un classeur .xlsx ou .xlsm" }]);
    expect(tri.doublons).toEqual(["suivi 2026-09.xlsx"]);
  });
  it("refuse un autre classeur du même nom, et un même fichier reçu deux fois n'est pris qu'une fois", () => {
    const tri = trierAjouts([ajout("Suivi 2026-09.xlsx", "autre contenu", 999), ajout("A.xlsx", "a", 5), ajout("A.xlsx", "a", 5)], liste);
    expect(tri.refuses.map((r) => r.nom)).toEqual(["Suivi 2026-09.xlsx"]);
    expect(tri.pris.map((a) => a.nom)).toEqual(["A.xlsx"]);
    expect(tri.doublons).toEqual(["A.xlsx"]);
  });
});

describe("dossier fusionné", () => {
  it("liste le dossier et les ajouts ensemble, les plus récents d'abord ; lit chacun à sa source", async () => {
    const dossier = dossierAvecAjouts(dossierImite([{ nom: "Suivi 2026-09.xlsx", taille: 4, modifie: 100 }, { nom: "Suivi 2026-08.xlsx", taille: 4, modifie: 50 }]), [ajout("Suivi 2026-10.xlsx", "octo", 300), ajout("Ancien.xlsx", "anc", 10)], async () => undefined);
    expect((await dossier.lister()).map((e) => e.nom)).toEqual(["Suivi 2026-10.xlsx", "Suivi 2026-09.xlsx", "Suivi 2026-08.xlsx", "Ancien.xlsx"]);
    expect(new TextDecoder().decode(await dossier.lire("Suivi 2026-10.xlsx"))).toBe("octo");
    expect(new TextDecoder().decode(await dossier.lire("Suivi 2026-09.xlsx"))).toBe("dossier:Suivi 2026-09.xlsx");
    expect(dossier.mode).toBe("chemin");
    expect(dossier.libelle).toBe("C:\\Suivi");
  });
  it("sans dossier ouvert, les ajouts forment la liste ; sans poignée, pas de droit d'écriture", async () => {
    const dossier = dossierAvecAjouts(null, [ajout("Seul.xlsx", "s", 1)], async () => undefined);
    expect((await dossier.lister()).map((e) => e.nom)).toEqual(["Seul.xlsx"]);
    expect(dossier.libelle).toBe("Classeurs ajoutés");
    expect(dossier.ecrire).toBeNull();
    await expect(dossier.lire("Absent.xlsx")).rejects.toThrow("ne fait pas partie des classeurs ajoutés");
  });
  it("écrit un classeur ajouté par sa poignée après en avoir gardé la version actuelle ; sans copie, rien n'est écrit", async () => {
    let contenu = "avant";
    const poignee: PoigneeAjout = { name: "Poignee.xlsx", getFile: async () => fichier("Poignee.xlsx", contenu, 7), createWritable: async () => { let tampon = ""; return { write: async (o) => void (tampon = new TextDecoder().decode(o)), close: async () => void (contenu = tampon), abort: async () => undefined }; }, requestPermission: async () => "granted" };
    const copies: string[] = [];
    const ecrits: string[] = [];
    const a: ClasseurAjoute = { nom: "Poignee.xlsx", taille: 5, modifie: 7, origine: null, fichier: null, poignee };
    const dossier = dossierAvecAjouts(dossierImite([], ecrits), [a], async (nom, o) => void copies.push(`${nom}:${new TextDecoder().decode(o)}`));
    await dossier.ecrire?.("Poignee.xlsx", octets("après"));
    expect(copies).toEqual(["Poignee.xlsx:avant"]);
    expect(contenu).toBe("après");
    await dossier.ecrire?.("Autre.xlsx", octets("x"));
    expect(ecrits).toEqual(["Autre.xlsx"]);
    const sansCopie = dossierAvecAjouts(null, [a], async () => { throw new Error("mémoire pleine"); });
    await expect(sansCopie.ecrire?.("Poignee.xlsx", octets("jamais"))).rejects.toThrow("rien n'a été écrit");
    expect(contenu).toBe("après");
  });
  it("dit le droit d'écriture fichier par fichier : classeur ajouté avec poignée oui, classeur du dossier sans droit non", () => {
    const poignee: PoigneeAjout = { name: "P.xlsx", getFile: async () => fichier("P.xlsx", "p", 1), createWritable: async () => ({ write: async () => undefined, close: async () => undefined, abort: async () => undefined }) };
    const dossier = dossierAvecAjouts(dossierImite([{ nom: "Dossier.xlsx", taille: 1, modifie: 1 }]), [{ nom: "P.xlsx", taille: 1, modifie: 1, origine: null, fichier: null, poignee }, ajout("SansPoignee.xlsx", "s", 2)], async () => undefined);
    expect(droitEcriture(dossier, "P.xlsx")).toBe(true);
    expect(droitEcriture(dossier, "Dossier.xlsx")).toBe(false);
    expect(droitEcriture(dossier, "SansPoignee.xlsx")).toBe(false);
    expect(droitEcriture(dossierImite([], []), "X.xlsx")).toBe(true);
    expect(droitEcriture(dossierImite([]), "X.xlsx")).toBe(false);
  });
  it("relit un classeur ajouté par sa poignée quand son fichier ne se lit plus", async () => {
    const perime = { slice: () => ({ arrayBuffer: async () => { throw new DOMException("changé", "NotReadableError"); } }) } as unknown as File;
    const poignee: PoigneeAjout = { name: "P.xlsx", getFile: async () => fichier("P.xlsx", "frais", 9), createWritable: async () => { throw new Error("inutile"); } };
    const dossier = dossierAvecAjouts(null, [{ nom: "P.xlsx", taille: 5, modifie: 9, origine: null, fichier: perime, poignee }], async () => undefined);
    expect(new TextDecoder().decode(await dossier.lire("P.xlsx"))).toBe("frais");
    const sansPoignee = dossierAvecAjouts(null, [{ nom: "P.xlsx", taille: 5, modifie: 9, origine: null, fichier: perime, poignee: null }], async () => undefined);
    await expect(sansPoignee.lire("P.xlsx")).rejects.toThrow("ne se relit plus");
  });
});
