// Écriture avec copie de repli, sur une fausse poignée de dossier : copie, numérotation, refus sans copie, classeur verrouillé (refus à la fermeture, comme en réel), pas de copie sans écriture ; contrôle du dossier choisi pour écrire.
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Dossier } from "../types";
import { autoriserEcriture, ecrireAvecRepli } from "./poignee";
import type { PoigneeFichier, Repertoire } from "./poignee";

interface Faux { fichiers: Map<string, Uint8Array<ArrayBuffer>>; sous: Map<string, Faux> }
interface Pannes { verrou?: string; ouvertureRefusee?: string; repliRefuse?: boolean; repliTronque?: boolean; retraitRefuse?: boolean }

// Message d'Edge vu en réel quand Excel tient le classeur : le refus tombe à la fermeture du flux.
const VERROU = "An operation that depends on state cached in an interface object was made but the state had changed since it was read from disk.";

const vide = (): Faux => ({ fichiers: new Map(), sous: new Map() });
const introuvable = (nom: string) => new DOMException(`${nom} introuvable`, "NotFoundError");

function poignee(f: Faux, racine: boolean, pannes: Pannes, nom: string): PoigneeFichier {
  return {
    getFile: async () => {
      const octets = f.fichiers.get(nom);
      if (!octets) throw introuvable(nom);
      return new File([octets], nom);
    },
    createWritable: async () => {
      if (racine && pannes.ouvertureRefusee === nom) throw new DOMException("Accès refusé", "NoModificationAllowedError");
      let contenu = new Uint8Array(0);
      return {
        write: async (octets) => { contenu = pannes.repliTronque && !racine ? octets.slice(0, 1) : octets; },
        close: async () => {
          if (racine && pannes.verrou === nom) throw new DOMException(VERROU, "InvalidStateError");
          f.fichiers.set(nom, contenu);
        },
        abort: async () => {},
      };
    },
  };
}

function repertoire(f: Faux, racine: boolean, pannes: Pannes): Repertoire {
  return {
    getFileHandle: async (nom, options) => {
      if (!f.fichiers.has(nom) && !options?.create) throw introuvable(nom);
      return poignee(f, racine, pannes, nom);
    },
    getDirectoryHandle: async (nom, options) => {
      if (pannes.repliRefuse) throw new DOMException("Accès refusé", "NotAllowedError");
      const sous = f.sous.get(nom) ?? vide();
      if (!f.sous.has(nom) && !options?.create) throw introuvable(nom);
      f.sous.set(nom, sous);
      return repertoire(sous, false, pannes);
    },
    removeEntry: async (nom) => {
      if (pannes.retraitRefuse) throw new DOMException("Accès refusé", "NotAllowedError");
      f.fichiers.delete(nom);
    },
    async *values() {
      for (const name of [...f.fichiers.keys(), ...f.sous.keys()]) yield { name };
    },
  };
}

function monter(pannes: Pannes = {}) {
  const f = vide();
  f.fichiers.set("Suivi.xlsx", new Uint8Array([1, 2, 3, 4]));
  return { f, ecrire: ecrireAvecRepli(repertoire(f, true, pannes)), copies: () => [...(f.sous.get("_backup")?.fichiers ?? new Map<string, Uint8Array>())] };
}

describe("écriture avec copie de repli", () => {
  it("écrit un fichier nouveau sans copie", async () => {
    const { f, ecrire } = monter();
    await ecrire("Nouveau.xlsx", new Uint8Array([5]));
    expect([...(f.fichiers.get("Nouveau.xlsx") ?? [])]).toEqual([5]);
    expect(f.sous.has("_backup")).toBe(false);
  });

  it("copie l'ancien fichier dans _backup, puis numérote les copies suivantes", async () => {
    const { f, ecrire, copies } = monter();
    await ecrire("Suivi.xlsx", new Uint8Array([9, 9]));
    await ecrire("Suivi.xlsx", new Uint8Array([7]));
    expect([...(f.fichiers.get("Suivi.xlsx") ?? [])]).toEqual([7]);
    const [premiere, seconde] = copies();
    expect(premiere[0]).toMatch(/^Suivi_\d{8}-\d{4}_v1\.xlsx$/);
    expect([...premiere[1]]).toEqual([1, 2, 3, 4]);
    expect(seconde[0]).toMatch(/^Suivi_\d{8}-\d{4}_v2\.xlsx$/);
    expect([...seconde[1]]).toEqual([9, 9]);
  });

  it("prend la suite du plus grand numéro déjà présent", async () => {
    const { f, ecrire, copies } = monter();
    f.sous.set("_backup", { fichiers: new Map([["Suivi_20260101-0000_v7.xlsx", new Uint8Array([0])], ["Autre_20260101-0000_v12.xlsx", new Uint8Array([0])]]), sous: new Map() });
    await ecrire("Suivi.xlsx", new Uint8Array([9]));
    expect(copies().map(([nom]) => nom)).toContainEqual(expect.stringMatching(/^Suivi_\d{8}-\d{4}_v8\.xlsx$/));
  });

  it("n'écrit rien si la copie est impossible", async () => {
    const { f, ecrire } = monter({ repliRefuse: true });
    await expect(ecrire("Suivi.xlsx", new Uint8Array([9]))).rejects.toThrow(/^Copie de repli impossible pour « Suivi\.xlsx » : rien n'a été écrit\. NotAllowedError : Accès refusé$/);
    expect([...(f.fichiers.get("Suivi.xlsx") ?? [])]).toEqual([1, 2, 3, 4]);
  });

  it("n'écrit rien si la copie n'a pas la taille de l'original", async () => {
    const { f, ecrire } = monter({ repliTronque: true });
    await expect(ecrire("Suivi.xlsx", new Uint8Array([9]))).rejects.toThrow(/Copie de repli impossible pour « Suivi\.xlsx » \(_backup\\Suivi_\d{8}-\d{4}_v1\.xlsx\) : rien n'a été écrit\. Error : copie de 1 octets pour 4$/);
    expect([...(f.fichiers.get("Suivi.xlsx") ?? [])]).toEqual([1, 2, 3, 4]);
  });

  it("classeur ouvert dans Excel : message et erreur brute vus en réel, classeur intact, aucune copie laissée, anciennes copies gardées", async () => {
    const { f, ecrire, copies } = monter({ verrou: "Suivi.xlsx" });
    f.sous.set("_backup", { fichiers: new Map([["Suivi_20260101-0000_v7.xlsx", new Uint8Array([0])]]), sous: new Map() });
    for (let essai = 0; essai < 2; essai++) await expect(ecrire("Suivi.xlsx", new Uint8Array([9]))).rejects.toThrow(`Écriture refusée : « Suivi.xlsx » est ouvert dans Excel. InvalidStateError : ${VERROU}`);
    expect([...(f.fichiers.get("Suivi.xlsx") ?? [])]).toEqual([1, 2, 3, 4]);
    expect(copies().map(([nom]) => nom)).toEqual(["Suivi_20260101-0000_v7.xlsx"]);
  });

  it("refus à l'ouverture du flux : aucune copie faite, message brut sans supposer Excel", async () => {
    const { f, ecrire } = monter({ ouvertureRefusee: "Suivi.xlsx" });
    await expect(ecrire("Suivi.xlsx", new Uint8Array([9]))).rejects.toThrow("Écriture refusée : « Suivi.xlsx » NoModificationAllowedError : Accès refusé");
    expect(f.sous.has("_backup")).toBe(false);
  });

  it("copie inutile impossible à retirer : les deux refus sont dits", async () => {
    const { ecrire } = monter({ verrou: "Suivi.xlsx", retraitRefuse: true });
    await expect(ecrire("Suivi.xlsx", new Uint8Array([9]))).rejects.toThrow(/^Écriture refusée : « Suivi\.xlsx » est ouvert dans Excel\. InvalidStateError : .+ La copie de repli inutile _backup\\Suivi_\d{8}-\d{4}_v1\.xlsx n'a pas pu être retirée : NotAllowedError : Accès refusé$/);
  });

  it("refus d'un fichier nouveau : message brut, sans supposer Excel", async () => {
    const { ecrire } = monter({ verrou: "Nouveau.xlsx" });
    await expect(ecrire("Nouveau.xlsx", new Uint8Array([9]))).rejects.toThrow(/^Écriture refusée : « Nouveau\.xlsx » InvalidStateError : /);
  });
});

describe("autoriser l'écriture", () => {
  const lu: Dossier = { libelle: "C:\\Revues\\ATLAS", mode: "chemin", lister: async () => [{ nom: "Suivi 10.xlsx", taille: 4, modifie: 2 }, { nom: "Suivi 09.xlsm", taille: 4, modifie: 1 }, { nom: "Suivi 10.revue.json", taille: 2, modifie: 3 }], lire: async () => new Uint8Array([1]), ecrire: null };
  const choix = (nom: string, fichiers: string[]) => vi.stubGlobal("window", { showDirectoryPicker: async () => ({ name: nom, async *values() { for (const f of fichiers) yield { kind: "file", name: f, getFile: async () => new File([""], f) }; } }) });
  afterEach(() => { vi.unstubAllGlobals(); });

  it("refuse un dossier où manque un des classeurs listés", async () => {
    choix("Autre", ["Suivi 10.xlsx", "notes.txt"]);
    await expect(autoriserEcriture(lu)).rejects.toThrow("Le dossier choisi « Autre » n'est pas celui des classeurs (« C:\\Revues\\ATLAS ») : il n'y a pas « Suivi 09.xlsm ».");
  });

  it("rend un dossier qui lit comme avant et peut écrire", async () => {
    choix("ATLAS", ["suivi 10.XLSX", "Suivi 09.xlsm"]);
    const ecrit = await autoriserEcriture(lu);
    expect([ecrit.libelle, ecrit.mode, ecrit.lister, ecrit.lire, typeof ecrit.ecrire]).toEqual([lu.libelle, "chemin", lu.lister, lu.lire, "function"]);
  });

  it("accepte un dossier quand aucun classeur n'est listé, et le dit dans le libellé", async () => {
    choix("Vide", []);
    const ecrit = await autoriserEcriture({ ...lu, lister: async () => [] });
    expect([ecrit.libelle, typeof ecrit.ecrire]).toEqual(["C:\\Revues\\ATLAS (écriture dans « Vide », non vérifié : aucun classeur listé)", "function"]);
  });
});
