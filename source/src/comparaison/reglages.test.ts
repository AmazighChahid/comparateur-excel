// Essais des réglages proposés : type de chaque colonne tiré des cellules et de l'en-tête, sens favorable, valeurs par défaut.
import { expect, test } from "vitest";
import type { Saisie } from "./essai-tableau";
import { tableau } from "./essai-tableau";
import { LIBELLES_TYPE, proposerReglages } from "./index";

const entetes = ["Lot", "Code projet", "N° commande", "Taux d'avancement", "Date de fin", "Date de début", "Durée", "Heure", "Actif", "Validé", "Coché", "CAT", "Qualité", "Mixte", "Commentaire", "Note", "Statut", "Coûts (k€)", "Pénalités", "Résumé", "Catégorie", "Idée", "O/N", "Vrai/faux"];
const ligne = (i: number): Saisie[] => [`L${i}`, `P-${i}`, i < 2 ? "C1" : "C2", { v: 0.1 * i, f: "0%" }, { v: 45945 + i, f: "dd/mm/yyyy" }, { v: 45900 + i, f: "dd/mm/yyyy" }, { v: i / 24, f: "[h]:mm" }, { v: 0.5 + i / 48, f: "hh:mm" }, i % 2 === 0, i % 2 ? "Oui" : "non", i % 2 ? "x" : null, 1000 * i, i === 4 ? "n.c." : 10 * i, i < 3 ? i : "à voir", "x".repeat(70) + i, { v: "y".repeat(45) + i, renvoi: true }, i < 3 ? "Ouvert" : "Clos", 5 * i, i, "z".repeat(55) + i, i, `Idée ${i}`, i % 2 ? "o" : "n", i % 2 ? "Vrai" : "faux"];
const reglages = proposerReglages(tableau(entetes, [0, 1, 2, 3, 4].map(ligne)), ["Lot"]);
const types = Object.fromEntries(Object.entries(reglages).map(([nom, r]) => [nom, r.type]));
const sens = Object.fromEntries(Object.entries(reglages).map(([nom, r]) => [nom, r.sens]));

test("type proposé selon les cellules et l'en-tête", () => {
  expect(types).toEqual({ Lot: "identifiant", "Code projet": "identifiant", "N° commande": "categorie", "Taux d'avancement": "taux", "Date de fin": "date", "Date de début": "date", Durée: "duree", Heure: "duree", Actif: "booleen", Validé: "booleen", Coché: "booleen", CAT: "nombre", Qualité: "nombre", Mixte: "texte", Commentaire: "texteLong", Note: "texteLong", Statut: "categorie", "Coûts (k€)": "nombre", Pénalités: "nombre", Résumé: "categorie", Catégorie: "nombre", Idée: "categorie", "O/N": "booleen", "Vrai/faux": "booleen" });
});

test("texte long : plus de 60 caractères en moyenne, ou renvoyé à la ligne et plus de 40 ; 41 à 60 sans renvoi n'en est pas", () => {
  expect(types["Résumé"]).toBe("categorie");
  expect(types["Note"]).toBe("texteLong");
});

test("catégorie : au plus max(12, 20 % des lignes) valeurs distinctes ; texte au-delà, ou sous 5 lignes", () => {
  const distinctes = (n: number, valeurs: number) => Array.from({ length: n }, (_, i): Saisie[] => [`Libellé ${i % valeurs}`]);
  expect(proposerReglages(tableau(["Libellé"], distinctes(13, 13)), [])["Libellé"].type).toBe("texte");
  expect(proposerReglages(tableau(["Libellé"], distinctes(12, 12)), [])["Libellé"].type).toBe("categorie");
  expect(proposerReglages(tableau(["Libellé"], distinctes(100, 20)), [])["Libellé"].type).toBe("categorie");
  expect(proposerReglages(tableau(["Libellé"], distinctes(100, 21)), [])["Libellé"].type).toBe("texte");
  expect(proposerReglages(tableau(["Statut"], [["Ouvert"], ["Clos"]]), [])["Statut"].type).toBe("texte");
  expect(proposerReglages(tableau(["Vide"], [[null]]), [])["Vide"].type).toBe("texte");
});

test("sens favorable tiré de l'en-tête : coût, CAT, pénalité en baisse ; qualité, avancement en hausse ; date de fin plus tôt ; neutre sinon, « Catégorie » n'est pas un CAT", () => {
  expect(sens).toMatchObject({ CAT: "baisseFavorable", "Coûts (k€)": "baisseFavorable", Pénalités: "baisseFavorable", Qualité: "hausseFavorable", "Taux d'avancement": "hausseFavorable", "Date de fin": "baisseFavorable", "Date de début": "neutre", Statut: "neutre", Mixte: "neutre", Catégorie: "neutre" });
});

test("valeurs proposées : relatif pour un nombre seulement, tolérance 1e-9, sans seuil, jour calendaire, sans ordre", () => {
  expect(reglages["CAT"]).toEqual({ type: "nombre", relatif: true, seuilValeur: null, seuilRelatif: null, tolerance: 1e-9, sens: "baisseFavorable", unite: "jour", ouvres: false, casse: false, videZero: false, ordre: [] });
  expect(Object.entries(reglages).filter(([, r]) => r.relatif).map(([nom]) => nom)).toEqual(["CAT", "Qualité", "Coûts (k€)", "Pénalités", "Catégorie"]);
});

test("libellés des types", () => {
  expect(LIBELLES_TYPE).toEqual({ nombre: "Nombre", taux: "Taux", date: "Date", duree: "Durée", texte: "Texte court", texteLong: "Texte long", categorie: "Catégorie", booleen: "Oui / non", identifiant: "Identifiant" });
});

test("nombres écrits en texte comptés comme des nombres ; « NA », « n.c. », « - » hors du compte", () => {
  expect(proposerReglages(tableau(["Montant"], [["228,75"], ["16,8"], ["NA"], ["n.c."], ["-"], [52.1], ["1 200"]]), [])["Montant"].type).toBe("nombre");
  expect(proposerReglages(tableau(["Montant"], [["100,59 - configuration"], ["9,7"], ["abc"]]), [])["Montant"].type).not.toBe("nombre");
});
