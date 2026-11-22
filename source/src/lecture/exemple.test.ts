import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import type { ClasseurOuvert, TableauLu } from "../types";
import { lireTableau, ouvrirClasseur } from "./index";

const EXEMPLE = `${process.env.COMPARATEUR_PROJET}\\essais\\jeu-essai`;
const ouvrir = (chemin: string) => ouvrirClasseur(chemin, new Uint8Array(readFileSync(`${EXEMPLE}\\${chemin}`)));
const OCTOBRE = "Suivi coûts projet ATLAS - 2026-10.xlsx";

/** Cellule d'une ligne de données, par la première colonne (pivot) et le nom de colonne. */
function cellule(t: TableauLu, cle: string, colonne: string) {
  const ligne = t.lignes.find((l) => l.cellules[0].texte === cle);
  const j = t.colonnes.findIndex((c) => c.nom === colonne);
  if (!ligne || j < 0) throw new Error(`${t.nom} : ligne « ${cle} » ou colonne « ${colonne} » introuvable`);
  return ligne.cellules[j];
}

test("suivi d'octobre : tableaux listés dans l'ordre des feuilles", async () => {
  const c = await ouvrir(OCTOBRE);
  expect(c.tableaux.map((t) => `${t.nom}@${t.feuille}:${t.plage}:${t.lignes}x${t.colonnes.length}`)).toEqual(["T_CAT@CAT:A4:O50:45x15", "T_Risques@Risques:B3:M35:32x12", "T_Provisions@Provisions:A4:F64:60x6", "T_Chronique@Chronique:A3:H27:24x8"]);
  // Aucun avertissement : les traits du style Clair 9 de T_Provisions sont rendus.
  expect(c.tableaux.map((r) => lireTableau(c, r.nom).avertissements.join())).toEqual(["", "", "", ""]);
});

test("T_CAT : colonnes, groupes, volets, bandeau, total, couleur de thème teintée", async () => {
  const t = lireTableau(await ouvrir(OCTOBRE), "T_CAT");
  expect(t.colonnes.map((c) => c.nom)).toEqual(["Code WBS", "Lot", "Pilote du lot", "Budget initial", "Coût validé", "Engagé", "Dépensé", "Reste à engager (k€)", "CAT", "Écart CAT / Budget", "Marge", "Avancement physique", "Date de fin prévue", "Statut", "Commentaire"]);
  expect(t.colonnes.filter((c) => c.niveau === 1).map((c) => c.nom)).toEqual(["Engagé", "Dépensé"]);
  expect([t.colonnesFigees, t.syntheseDessous, t.syntheseDroite]).toEqual([2, false, true]);
  // Sous-lot ATL-1.1 replié : ses lots de travail sont au niveau 2 et masqués.
  expect(t.lignes.filter((l) => l.masquee).map((l) => [l.cellules[0].texte, l.niveau])).toEqual([["ATL-1.1.1", 2], ["ATL-1.1.2", 2]]);
  expect(t.bandeau.map((l) => l.cellules.filter((c) => c?.texte).map((c) => `${c?.texte.slice(0, 9)}|${c?.etendue}x${c?.lignes}`))).toEqual([["Suivi des|15x1"], ["Période :|1x1"], ["Budget|2x1", "Réalisé|3x1", "Prévision|5x1"]]);
  expect(t.colonnes[0].total?.texte).toBe("Total");
  expect(t.colonnes[3].total?.valeur.t).toBe("nombre");
  // Lignes de lot : Accent 1 (156082) éclairci de 60 %.
  expect(cellule(t, "ATL-1", "Lot").style.fond).toBe("#83CCEB");
  expect(cellule(t, "ATL-1.1.2", "Date de fin prévue")).toMatchObject({ nature: "date", texte: "04/07/2026" });
  expect(cellule(t, "ATL-1.1.1", "Avancement physique").nature).toBe("taux");
});

test("largeurs des 66 colonnes égales au relevé d'Excel (largeur en points × 4 / 3)", async () => {
  const octobre = await ouvrir(OCTOBRE), volume = await ouvrir("Volume\\Volume A.xlsx");
  const largeurs = (c: ClasseurOuvert, nom: string) => lireTableau(c, nom, 1).colonnes.map((x) => x.largeur);
  expect(largeurs(octobre, "T_CAT")).toEqual([92, 221.6, 120.8, 100, 99.2, 92, 92, 139.2, 92, 128.8, 92, 152, 127.2, 92, 351.2]);
  expect(largeurs(octobre, "T_Risques")).toEqual([77.6, 308, 106.4, 88, 90.4, 77.6, 102.4, 92, 120.8, 92, 106.4, 63.2]);
  expect(largeurs(octobre, "T_Provisions")).toEqual([135.2, 77.6, 92, 92, 92, 157.6]);
  expect(largeurs(octobre, "T_Chronique")).toEqual([77.6, 92, 92, 99.2, 103.2, 92, 120.8, 174.4]);
  expect(largeurs(volume, "T_Volume")).toEqual([77.6, 207.2, 106.4, 77.6, 120.8, 77.6, 86.4, 84.8, 72.8, 92.8, 92, 92, 92, 92, 92, 135.2, 65.6, 90.4, 135.2, 84.8, 70.4, 56, 293.6, 84.8, 103.2]);
});

test("T_CAT : une formule au résultat 0 est lue 0, pas vide", async () => {
  const t = lireTableau(await ouvrir(OCTOBRE), "T_CAT");
  const reste = t.lignes.find((l) => l.numero === 10)?.cellules[7];
  expect(reste).toMatchObject({ valeur: { t: "nombre", v: 0 }, nature: "nombre" });
  expect(reste?.formule).toMatch(/^=/);
  expect(reste?.texte).toMatch(/^0,0\s?k€$/);
});

test("T_CAT : MFC évaluée (barre de données, feux, règle de valeur, échelle à 3 couleurs)", async () => {
  const t = lireTableau(await ouvrir(OCTOBRE), "T_CAT");
  expect(cellule(t, "ATL-1.2.1", "Avancement physique").mfc?.barreDonnees).toEqual({ part: 1, couleur: "#5B9BD5", negatif: false, degrade: true });
  expect(cellule(t, "ATL-1.1.2", "Écart CAT / Budget").mfc?.icone).toEqual({ jeu: "3TrafficLights1", rang: 2, sur: 3 });
  expect(cellule(t, "ATL-1.2.1", "Statut").mfc).toEqual({ fond: "#C6EFCE", couleur: "#006100" });
  // Couleurs relevées dans Excel (DisplayFormat) : le minimum et le milieu exacts, les autres à un point près.
  expect(cellule(t, "ATL-1", "CAT").mfc?.fond).toBe("#F8696B");
  expect(cellule(t, "ATL-1.2.1", "CAT").mfc?.fond).toBe("#FFEA84");
  expect(t.lignes.every((l) => l.cellules[8].mfc?.fond)).toBe(true);
});

test("T_Risques : liens, note, booléens écrits Oui / Non", async () => {
  const t = lireTableau(await ouvrir(OCTOBRE), "T_Risques");
  expect(t.lignes.filter((l) => l.cellules[1].lien).length).toBe(4);
  expect(cellule(t, "R-008", "Libellé").lien).toMatch(/R-008-rev2$/);
  expect(cellule(t, "R-018", "Impact (k€)").note).toBeTruthy();
  expect(cellule(t, "R-001", "Actif")).toMatchObject({ valeur: { t: "texte", v: "Oui" } });
});

test("bandeaux de T_Provisions (ligne vide franchie) et de T_Chronique ; hauteur par défaut de la feuille", async () => {
  const c = await ouvrir(OCTOBRE);
  const resume = (nom: string) => lireTableau(c, nom).bandeau.map((l) => `${l.cellules.find((x) => x?.texte)?.texte ?? ""}|${l.hauteur}`);
  expect(resume("T_Provisions")).toEqual(["Provisions calendaires — Projet ATLAS|32", "Situation au 31/10/2026|24", "|19"]);
  expect(resume("T_Chronique")).toEqual(["Chronique de dépense — Projet ATLAS|32", "Réalisé connu jusqu'au 31/10/2026|24"]);
  expect(lireTableau(c, "T_CAT").lignes[5].hauteur).toBe(19);
});

test("T_Provisions et T_Chronique : mois mmm-yy, erreur, durée [h]:mm, mois futurs vides", async () => {
  const c = await ouvrir(OCTOBRE);
  const provisions = lireTableau(c, "T_Provisions"), chronique = lireTableau(c, "T_Chronique");
  expect(provisions.lignes[0].cellules[1]).toMatchObject({ nature: "date", texte: "janv-26" });
  expect(provisions.lignes.some((l) => l.cellules.some((x) => x.valeur.t === "erreur" && x.valeur.v === "#DIV/0!"))).toBe(true);
  expect(chronique.lignes[0].cellules[7]).toMatchObject({ nature: "duree", texte: "70:45" });
  expect(chronique.lignes[23].cellules[2].valeur.t).toBe("vide");
});

test("septembre : TableauRisques ; classeur complet (.xlsm, TCD, requête, graphique) lisible", async () => {
  expect((await ouvrir("Suivi coûts projet ATLAS - 2026-09.xlsx")).tableaux.map((t) => t.nom)).toContain("TableauRisques");
  const complet = await ouvrir("Complet\\Classeur complet.xlsm");
  for (const r of complet.tableaux) expect(lireTableau(complet, r.nom).lignes.length).toBe(r.lignes);
  expect(complet.tableaux.map((t) => t.nom)).toEqual(expect.arrayContaining(["T_Ventes", "T_Synthese"]));
});

test("volume : 5 000 lignes × 25 colonnes lues en moins de 3 s", async () => {
  for (const nom of ["Volume A.xlsx", "Volume B.xlsx"]) {
    const debut = performance.now();
    const c = await ouvrir(`Volume\\${nom}`);
    const ouvert = performance.now();
    const t = lireTableau(c, "T_Volume");
    const fin = performance.now();
    console.info(`${nom} : ouverture ${Math.round(ouvert - debut)} ms, lecture ${Math.round(fin - ouvert)} ms, total ${Math.round(fin - debut)} ms`);
    expect(t.lignes.length * t.colonnes.length).toBeGreaterThanOrEqual(5000 * 25);
    expect(fin - debut).toBeLessThan(3000);
  }
});
