// Dossiers récents : entrée d'un dossier ouvert, ordre (épinglés, puis plus récents), plafond de 12, épingle, retrait et remise, dernière revue, chemin abrégé.
import { describe, expect, it } from "vitest";
import type { Dossier } from "../types";
import { cheminAbrege, entreeRecente, epinglerRecent, marquerIntrouvable, noterRecent, noterRevueRecente, PLAFOND_RECENTS, retirerRecent, type DossierRecent } from "./recents";

const parChemin = (chemin: string): Dossier & { chemin: string } => ({ libelle: chemin, chemin, mode: "chemin", lister: async () => [], lire: async () => new Uint8Array(), ecrire: null });
const heure = (h: number) => new Date(Date.UTC(2026, 10, 19, h)).toISOString();
const entree = (chemin: string) => {
  const e = entreeRecente(parChemin(chemin), []);
  if (!e) throw new Error("entrée attendue");
  return e;
};
const ids = (liste: DossierRecent[]) => liste.map((r) => r.libelle);

describe("dossiers récents", () => {
  it("note chaque dossier ouvert en tête ; une réouverture le remonte sans doublon et garde sa dernière revue", () => {
    let liste = noterRecent([], entree("C:\\Projets\\ATLAS"), heure(8));
    liste = noterRecent(liste, entree("C:\\Projets\\BOREAL"), heure(9));
    expect(ids(liste)).toEqual(["C:\\Projets\\BOREAL", "C:\\Projets\\ATLAS"]);
    liste = noterRevueRecente(liste, "chemin:c:\\projets\\atlas", "Revue d'octobre");
    liste = noterRecent(liste, entree("c:\\projets\\atlas"), heure(10));
    expect(ids(liste)).toEqual(["c:\\projets\\atlas", "C:\\Projets\\BOREAL"]);
    expect(liste[0].revue).toBe("Revue d'octobre");
    expect(liste[0].ouvert).toBe(heure(10));
  });

  it("garde 12 dossiers au plus : les plus anciens non épinglés sortent, un épinglé reste en tête", () => {
    let liste = noterRecent([], entree("C:\\D0"), heure(0));
    liste = epinglerRecent(liste, "chemin:c:\\d0", true);
    for (let i = 1; i <= 14; i++) liste = noterRecent(liste, entree(`C:\\D${i}`), heure(i));
    expect(liste).toHaveLength(PLAFOND_RECENTS);
    expect(liste[0].libelle).toBe("C:\\D0");
    expect(liste[1].libelle).toBe("C:\\D14");
    expect(ids(liste)).not.toContain("C:\\D1");
    expect(ids(liste)).not.toContain("C:\\D3");
    expect(ids(liste)).toContain("C:\\D4");
  });

  it("retire une entrée et la remet par « Annuler » à sa place ; un dossier introuvable reste dans la liste, marqué", () => {
    let liste = noterRecent(noterRecent([], entree("C:\\A"), heure(1)), entree("C:\\B"), heure(2));
    const { liste: sans, remise } = retirerRecent(liste, "chemin:c:\\a");
    expect(ids(sans)).toEqual(["C:\\B"]);
    expect(ids(remise(sans))).toEqual(["C:\\B", "C:\\A"]);
    liste = marquerIntrouvable(liste, "chemin:c:\\b", true);
    expect(liste.find((r) => r.libelle === "C:\\B")?.introuvable).toBe(true);
    expect(noterRecent(liste, entree("C:\\B"), heure(3))[0].introuvable).toBe(false);
  });

  it("note un dossier fait de classeurs ajoutés, avec leurs poignées ; rien sans dossier ni classeur", () => {
    const ajout = (nom: string) => ({ nom, taille: 1, modifie: 1, origine: null, fichier: null, poignee: null });
    const e = entreeRecente(null, [ajout("B.xlsx"), ajout("A.xlsx"), ajout("C.xlsx")]);
    expect(e?.mode).toBe("fichiers");
    expect(e?.libelle).toBe("A.xlsx et 2 autres");
    expect(e?.ajouts.map((a) => a.nom)).toEqual(["B.xlsx", "A.xlsx", "C.xlsx"]);
    expect(entreeRecente(null, [])).toBeNull();
  });

  it("abrège un long chemin à ses trois derniers dossiers", () => {
    expect(cheminAbrege("C:\\Users\\moi\\OneDrive\\Projets\\ATLAS\\Suivi")).toBe("…\\Projets\\ATLAS\\Suivi");
    expect(cheminAbrege("C:\\Suivi")).toBe("C:\\Suivi");
  });
});
