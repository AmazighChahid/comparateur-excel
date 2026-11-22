// Règles d'un dossier : page de liste réelle de Chromium (capturée dans Edge piloté), chemin en URL, sélection, nom de la copie de repli.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { choisir, lirePageListe, nomDeRepli, retenir, urlDuDossier } from "./liste";

const PAGE = readFileSync(new URL("./liste-chromium.html", import.meta.url), "utf8");
const instant = (iso: string) => Date.parse(iso);

describe("page de liste de Chromium", () => {
  it("rend les fichiers avec nom accentué, taille et date ; écarte le sous-dossier", () => {
    const entrees = lirePageListe(PAGE);
    expect(entrees.map((e) => e.nom)).toEqual(["~$Suivi coûts projet ATLAS - 2026-10.xlsx", "Coût & délais #2 (50%).xlsm", "notes ü ñ 📊.txt", "Suivi coûts projet ATLAS - 2026-09.xlsx", "Suivi coûts projet ATLAS - 2026-10.revue.json", "Suivi coûts projet ATLAS - 2026-10.xlsx"]);
    expect(entrees.at(-1)).toEqual({ nom: "Suivi coûts projet ATLAS - 2026-10.xlsx", taille: 56789, modifie: instant("2026-11-03T17:42:10Z") });
    expect(entrees[1]).toEqual({ nom: "Coût & délais #2 (50%).xlsm", taille: 4096, modifie: instant("2026-11-10T09:00:00Z") });
  });

  it("retient classeurs et revues sans « ~$ », les plus récents d'abord", () => {
    expect(retenir(lirePageListe(PAGE)).map((e) => e.nom)).toEqual(["Coût & délais #2 (50%).xlsm", "Suivi coûts projet ATLAS - 2026-10.revue.json", "Suivi coûts projet ATLAS - 2026-10.xlsx", "Suivi coûts projet ATLAS - 2026-09.xlsx"]);
  });

  it("lit un nom échappé en JSON", () => {
    expect(lirePageListe(String.raw`<script>addRow("a\"b\u003C.xlsx","a",0,10,"10 B",1,"");</script>`)).toEqual([{ nom: 'a"b<.xlsx', taille: 10, modifie: 1000 }]);
  });
});

describe("page de liste : erreurs et cas limites", () => {
  it("dossier vide : liste vide, sans erreur", () => {
    expect(lirePageListe(`<script>start("C:\\\\Vide\\\\");</script>`)).toEqual([]);
  });
  it("ligne illisible : erreur qui la cite", () => {
    expect(() => lirePageListe(`<script>addRow("a.xlsx","a",0,"dix","…",1,"…");</script>`)).toThrow(/^ligne illisible dans la page de liste de Chromium : <script>addRow\("a\.xlsx"/);
  });
  it("page qui n'est pas une liste : erreur", () => {
    expect(() => lirePageListe("PK\u0003\u0004")).toThrow("ce n'est pas une page de liste de Chromium");
  });
  it("date d'avant 1970 : fichier gardé, date 0", () => {
    expect(lirePageListe(`<script>addRow("Ancien.xlsx","a",0,10,"…",-86400,"…");</script>`)).toEqual([{ nom: "Ancien.xlsx", taille: 10, modifie: 0 }]);
  });
});

describe("chemin Windows en URL", () => {
  it("encode chaque nom, garde la lettre du lecteur, tolère guillemets et barre finale", () => {
    expect(urlDuDossier(String.raw` "C:\Users\Jo\Revue d'été #2 (100%)\" `)).toBe("file:///C:/Users/Jo/Revue%20d'%C3%A9t%C3%A9%20%232%20(100%25)/");
    expect(urlDuDossier("C:/a/b/")).toBe("file:///C:/a/b/");
    expect(urlDuDossier("C:\\")).toBe("file:///C:/");
    expect(urlDuDossier("\\\\serveur\\partage\\Revue été\\")).toBe("file://serveur/partage/Revue%20%C3%A9t%C3%A9/");
  });
});

describe("choisir", () => {
  const entrees = [
    { nom: "Suivi coûts ATLAS - 2026-09.xlsx", taille: 1, modifie: 100 },
    { nom: "SUIVI COUTS atlas - 2026-10.xlsm", taille: 1, modifie: 200 },
    { nom: "Suivi coûts ATLAS - 2026-10.revue.json", taille: 1, modifie: 300 },
    { nom: "~$Suivi coûts ATLAS - 2026-10.xlsx", taille: 1, modifie: 400 },
    { nom: "Autre.xlsx", taille: 1, modifie: 500 },
  ];
  it("prend le plus récent des classeurs dont le nom contient le motif, casse et accents ignorés", () => {
    expect(choisir(entrees, { contient: "suivi Coûts", rang: 0 })?.nom).toBe("SUIVI COUTS atlas - 2026-10.xlsm");
    expect(choisir(entrees, { contient: "suivi couts", rang: 1 })?.nom).toBe("Suivi coûts ATLAS - 2026-09.xlsx");
  });
  it("rend null s'il n'y en a pas assez", () => {
    expect(choisir(entrees, { contient: "suivi couts", rang: 2 })).toBeNull();
    expect(choisir(entrees, { contient: "inconnu", rang: 0 })).toBeNull();
  });
});

describe("nom de la copie de repli", () => {
  const date = new Date(2026, 10, 18, 9, 5);
  it("numérote après le plus grand numéro déjà présent pour ce nom", () => {
    const existants = ["Suivi (v2)_20261101-0900_v1.xlsx", "Suivi (v2)_20261102-1000_v7.xlsx", "Suivi (v2)_v9.xlsx", "Autre_20261101-0900_v12.xlsx", "Suivi (v2)_20261102-1000_v11.xlsm"];
    expect(nomDeRepli("Suivi (v2).xlsx", existants, date)).toBe("Suivi (v2)_20261118-0905_v8.xlsx");
  });
  it("commence à v1", () => {
    expect(nomDeRepli("Revue.revue.json", [], date)).toBe("Revue.revue_20261118-0905_v1.json");
  });
});
