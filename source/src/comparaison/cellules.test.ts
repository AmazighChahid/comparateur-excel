// Essais de l'écart entre deux cellules : un essai par cas et par type de la règle de comparaison.
import { expect, test } from "vitest";
import type { ReglageColonne, TypeDonnee } from "../types";
import { comparerCellules } from "./cellules";
import type { Saisie } from "./essai-tableau";
import { cellule } from "./essai-tableau";

const reglage = (type: TypeDonnee, autres: Partial<ReglageColonne> = {}): ReglageColonne => ({ type, relatif: type === "nombre", seuilValeur: null, seuilRelatif: null, tolerance: 1e-9, sens: "neutre", unite: "jour", ouvres: false, casse: false, videZero: false, ordre: [], ...autres });
/** Écart de la principale `p` avec la comparée `c`. */
const ecart = (p: Saisie, c: Saisie, r: ReglageColonne) => comparerCellules(cellule(p), cellule(c), r);
const euros = (v: number): Saisie => ({ v, f: "#,##0 €" });
const date = (v: number): Saisie => ({ v, f: "dd/mm/yyyy" });
const duree = (heures: number): Saisie => ({ v: heures / 24, f: "[h]:mm" });

test("vide des deux côtés : égales", () => {
  expect(ecart(null, null, reglage("nombre"))).toBeNull();
  expect(ecart(null, null, reglage("nombre", { videZero: true }))).toBeNull();
});

test("vide d'un côté : renseigné ou vidé ; avec videZero, un nombre est comparé à zéro", () => {
  expect(ecart("x", null, reglage("texte"))).toMatchObject({ cas: "renseigne", libelle: "Renseigné", tendance: "change", lecture: "neutre", delta: null, significatif: true, avant: "", apres: "x" });
  expect(ecart(null, 5, reglage("nombre"))).toMatchObject({ cas: "vide", libelle: "Vidé", delta: null });
  expect(ecart(euros(5), null, reglage("nombre", { videZero: true }))).toMatchObject({ cas: "modifie", delta: 5, relatif: null, tendance: "hausse", libelle: "+5\u00a0€", libelleRelatif: null });
  expect(ecart(null, euros(5), reglage("nombre", { videZero: true }))).toMatchObject({ cas: "modifie", delta: -5, relatif: -1 });
});

test("erreur d'un côté : apparue (défavorable) ou disparue (favorable)", () => {
  expect(ecart({ erreur: "#DIV/0!" }, 5, reglage("nombre", { sens: "hausseFavorable" }))).toMatchObject({ cas: "erreurApparue", libelle: "Erreur #DIV/0!", lecture: "defavorable", tendance: "change" });
  expect(ecart(5, { erreur: "#N/A" }, reglage("nombre"))).toMatchObject({ cas: "erreurDisparue", libelle: "Erreur levée", lecture: "favorable" });
  expect(ecart({ erreur: "#REF!" }, { erreur: "#N/A" }, reglage("nombre"))).toMatchObject({ cas: "erreurApparue", libelle: "Erreur #REF!" });
  expect(ecart({ erreur: "#N/A" }, { erreur: "#N/A" }, reglage("nombre"))).toBeNull();
});

test("natures incompatibles : typeChange", () => {
  expect(ecart(5, "n.c.", reglage("nombre"))).toMatchObject({ cas: "typeChange", libelle: "Texte → nombre", lecture: "neutre", delta: null });
  expect(ecart("oui", true, reglage("booleen"))).toMatchObject({ cas: "typeChange", libelle: "Booléen → texte" });
});

test("nombre : delta, tolérance, relatif, libellé au format de la cellule principale (moins U+2212)", () => {
  expect(ecart(euros(112400), euros(100000), reglage("nombre"))).toMatchObject({ cas: "modifie", delta: 12400, relatif: 0.124, tendance: "hausse", libelle: "+12\u00a0400\u00a0€", libelleRelatif: "+12,4\u00a0%", avant: "100\u00a0000\u00a0€", apres: "112\u00a0400\u00a0€" });
  expect(ecart({ v: 1000, f: "#,##0.00 €" }, { v: 4250.5, f: "#,##0.00 €" }, reglage("nombre"))).toMatchObject({ delta: -3250.5, tendance: "baisse", libelle: "\u22123\u00a0250,50\u00a0€" });
  expect(ecart(108.3, 100, reglage("nombre"))?.libelleRelatif).toBe("+8,3\u00a0%");
  expect(ecart(108.3, 100, reglage("nombre", { relatif: false }))).toMatchObject({ libelleRelatif: null });
  expect(ecart(5, 0, reglage("nombre"))).toMatchObject({ relatif: null, libelleRelatif: null });
  expect(ecart(1 + 1e-12, 1, reglage("nombre"))).toBeNull();
  expect(ecart(100.4, 100, reglage("nombre", { tolerance: 0.5 }))).toBeNull();
});

test("taux : delta en part, affiché en points", () => {
  const sept = ecart({ v: 0.57, f: "0%" }, { v: 0.5, f: "0%" }, reglage("taux"));
  expect(sept).toMatchObject({ libelle: "+7 pts", tendance: "hausse", libelleRelatif: null });
  expect(sept?.delta).toBeCloseTo(0.07, 12);
  expect(ecart({ v: 0.495, f: "0.0%" }, { v: 0.5, f: "0.0%" }, reglage("taux"))).toMatchObject({ libelle: "\u22120,5 pt", tendance: "baisse" });
});

test("date : glissement en jours calendaires ou ouvrés, converti en semaines ou en mois ; plus tard = hausse", () => {
  expect(ecart(date(45957), date(45945), reglage("date"))).toMatchObject({ delta: 12, relatif: null, libelle: "+12 j", tendance: "hausse" });
  // Lundi 20/10/2025 contre lundi 27/10/2025 : cinq jours ouvrés plus tôt.
  expect(ecart(date(45950), date(45957), reglage("date", { ouvres: true }))).toMatchObject({ delta: -5, libelle: "\u22125 j ouvrés", tendance: "baisse" });
  // Vendredi 17/10 contre lundi 20/10 : un jour ouvré.
  expect(ecart(date(45950), date(45947), reglage("date", { ouvres: true }))).toMatchObject({ delta: 1, libelle: "+1 j ouvré" });
  expect(ecart(date(45959), date(45945), reglage("date", { unite: "semaine" }))).toMatchObject({ delta: 14, libelle: "+2 sem." });
  expect(ecart(date(45976), date(45945), reglage("date", { unite: "mois" }))).toMatchObject({ delta: 31, libelle: "+1 mois" });
  // Même jour, heure différente : pas de glissement.
  expect(ecart(date(45945.75), date(45945.25), reglage("date"))).toBeNull();
});

test("durée : écart en jours, lu en jours, heures et minutes", () => {
  expect(ecart(duree(2.5), duree(1), reglage("duree"))).toMatchObject({ libelle: "+1 h 30", tendance: "hausse", relatif: null });
  expect(ecart(duree(1), duree(1.75), reglage("duree"))).toMatchObject({ libelle: "\u221245 min", tendance: "baisse" });
  expect(ecart(duree(51), duree(0), reglage("duree"))).toMatchObject({ libelle: "+2 j 3 h" });
});

test("texte et identifiant : égalité, casse et bords ignorés sauf réglage casse ; libellé avant → après", () => {
  expect(ecart("Lot A ", "lot a", reglage("texte"))).toBeNull();
  expect(ecart("Lot A ", "lot a", reglage("texte", { casse: true }))).toMatchObject({ cas: "modifie", libelle: "lot a → Lot A ", tendance: "change", lecture: "neutre", delta: null });
  expect(ecart("P-01", "P-02", reglage("identifiant"))).toMatchObject({ libelle: "P-02 → P-01", delta: null });
  // Un identifiant numérique ne donne jamais d'écart numérique.
  expect(ecart(1002, 1001, reglage("identifiant"))).toMatchObject({ libelle: "1001 → 1002", delta: null, tendance: "change" });
});

test("texte long : égalité, puis différence mot à mot", () => {
  expect(ecart("Le lot sera livré", "Le lot est livré", reglage("texteLong"))).toMatchObject({ libelle: "Texte modifié", diff: [{ texte: "Le lot ", sorte: "commun" }, { texte: "est", sorte: "retrait" }, { texte: "sera", sorte: "ajout" }, { texte: " livré", sorte: "commun" }] });
  expect(ecart("Même texte", "même texte ", reglage("texteLong"))).toBeNull();
});

test("catégorie : changement ; avec ordre, hausse si le rang monte, baisse s'il descend", () => {
  expect(ecart("Clos", "Ouvert", reglage("categorie", { sens: "hausseFavorable" }))).toMatchObject({ libelle: "Ouvert → Clos", tendance: "change", lecture: "neutre" });
  const ordre = ["Ouvert", "En cours", "Clos"];
  expect(ecart("Clos", "Ouvert", reglage("categorie", { ordre, sens: "hausseFavorable" }))).toMatchObject({ tendance: "hausse", lecture: "favorable" });
  expect(ecart("ouvert", "En cours", reglage("categorie", { ordre, sens: "hausseFavorable" }))).toMatchObject({ tendance: "baisse", lecture: "defavorable" });
  expect(ecart("Abandonné", "Ouvert", reglage("categorie", { ordre, sens: "hausseFavorable" }))).toMatchObject({ tendance: "change", lecture: "neutre" });
});

test("oui / non : bascule", () => {
  expect(ecart("Oui", "Non", reglage("booleen"))).toMatchObject({ libelle: "Non → Oui", tendance: "change" });
  expect(ecart(true, false, reglage("booleen"))).toMatchObject({ libelle: "FAUX → VRAI" });
});

test("lien : même texte, cible différente", () => {
  expect(ecart({ v: "Fiche", lien: "https://a/2" }, { v: "Fiche", lien: "https://a/1" }, reglage("texte"))).toMatchObject({ cas: "lienModifie", libelle: "Lien modifié" });
  expect(ecart({ v: "Fiche", lien: "https://a/1" }, { v: "Fiche", lien: "https://a/1" }, reglage("texte"))).toBeNull();
});

test("sens favorable : un CAT qui baisse est favorable, un indicateur de qualité qui baisse est défavorable, une colonne neutre reste neutre", () => {
  expect(ecart(90, 100, reglage("nombre", { sens: "baisseFavorable" }))).toMatchObject({ tendance: "baisse", lecture: "favorable" });
  expect(ecart(110, 100, reglage("nombre", { sens: "baisseFavorable" }))).toMatchObject({ tendance: "hausse", lecture: "defavorable" });
  expect(ecart(90, 100, reglage("nombre", { sens: "hausseFavorable" }))).toMatchObject({ tendance: "baisse", lecture: "defavorable" });
  expect(ecart(90, 100, reglage("nombre"))).toMatchObject({ tendance: "baisse", lecture: "neutre" });
  // Échéance qui glisse plus tard : défavorable.
  expect(ecart(date(45957), date(45945), reglage("date", { sens: "baisseFavorable" }))).toMatchObject({ tendance: "hausse", lecture: "defavorable" });
});

test("seuils : significatif sans seuil, ou si l'un des seuils posés est atteint ; toujours vrai hors nombre, taux, date, durée", () => {
  expect(ecart(105, 100, reglage("nombre"))?.significatif).toBe(true);
  expect(ecart(105, 100, reglage("nombre", { seuilValeur: 10 }))?.significatif).toBe(false);
  expect(ecart(115, 100, reglage("nombre", { seuilValeur: 10 }))?.significatif).toBe(true);
  expect(ecart(85, 100, reglage("nombre", { seuilValeur: 10 }))?.significatif).toBe(true);
  expect(ecart(103, 100, reglage("nombre", { seuilRelatif: 0.05 }))?.significatif).toBe(false);
  expect(ecart(106, 100, reglage("nombre", { seuilRelatif: 0.05 }))?.significatif).toBe(true);
  expect(ecart(1006, 1000, reglage("nombre", { seuilValeur: 100, seuilRelatif: 0.005 }))?.significatif).toBe(true);
  // Un écart parti de zéro atteint toujours le seuil relatif ; le seuil relatif ne vaut pas pour une date.
  expect(ecart(5, 0, reglage("nombre", { seuilRelatif: 0.05 }))?.significatif).toBe(true);
  expect(ecart(5, 0, reglage("nombre", { seuilValeur: 10, seuilRelatif: 0.05 }))?.significatif).toBe(true);
  expect(ecart(date(45947), date(45945), reglage("date", { seuilRelatif: 0.05 }))?.significatif).toBe(true);
  expect(ecart(date(45947), date(45945), reglage("date", { seuilValeur: 5, seuilRelatif: 0.05 }))?.significatif).toBe(false);
  expect(ecart({ v: 0.51, f: "0%" }, { v: 0.5, f: "0%" }, reglage("taux", { seuilValeur: 0.02 }))?.significatif).toBe(false);
  expect(ecart(date(45947), date(45945), reglage("date", { seuilValeur: 5 }))?.significatif).toBe(false);
  expect(ecart("B", "A", reglage("texte", { seuilValeur: 5 }))?.significatif).toBe(true);
});

test("nombre : relatif rapporté à la valeur absolue de la comparée ; égalité à l'arrondi des flottants près", () => {
  expect(ecart(-90, -100, reglage("nombre"))).toMatchObject({ delta: 10, relatif: 0.1, tendance: "hausse" });
  expect(ecart(-110, -100, reglage("nombre"))).toMatchObject({ delta: -10, relatif: -0.1, tendance: "baisse" });
  expect(ecart(123456789.1 + 1e-8, 123456789.1, reglage("nombre"))).toBeNull();
  expect(ecart(1e-6, 0, reglage("nombre"))).not.toBeNull();
});

test("jours ouvrés : un déplacement dans le week-end reste un écart, « 0 j ouvré », tendance selon le calendrier", () => {
  // Samedi 18/10/2025 (45948) et dimanche 19/10/2025 (45949).
  expect(ecart(date(45949), date(45948), reglage("date", { ouvres: true }))).toMatchObject({ delta: 0, libelle: "0 j ouvré", tendance: "hausse" });
  expect(ecart(date(45948), date(45949), reglage("date", { ouvres: true }))).toMatchObject({ delta: 0, tendance: "baisse" });
});

test("taux : l'accord pt / pts se fait sur la valeur affichée", () => {
  expect(ecart({ v: 0.12, f: "0%" }, { v: 0.1, f: "0%" }, reglage("taux"))?.libelle).toBe("+2 pts");
  expect(ecart({ v: 0.1199, f: "0%" }, { v: 0.1, f: "0%" }, reglage("taux"))?.libelle).toBe("+1,99 pt");
});

test("texte : espaces multiples ignorés quand la casse ne compte pas, comme la clé de pivot", () => {
  expect(ecart("Lot  A", "lot a", reglage("texte"))).toBeNull();
  expect(ecart("Lot  A", "Lot A", reglage("texte", { casse: true }))).toMatchObject({ cas: "modifie" });
});

test("sous la précision affichée : nombre, « < » et la plus petite unité du format, sans signe, jamais significatif", () => {
  const kEuros = (v: number): Saisie => ({ v, f: '#,##0.0 "k€"' });
  const ecartKEuros = ecart(kEuros(1740.804), kEuros(1740.8), reglage("nombre", { seuilValeur: 0 }));
  expect(ecartKEuros).toMatchObject({ cas: "modifie", tendance: "hausse", significatif: false });
  expect(ecartKEuros?.libelle).toMatch(/^< 0,1\sk€$/);
  // Un format qui divise par mille : la plus petite unité affichée vaut 100.
  const milliers = (v: number): Saisie => ({ v, f: '#,##0.0, "k€"' });
  expect(ecart(milliers(1740840), milliers(1740800), reglage("nombre"))?.libelle).toMatch(/^< 0,1\sk€$/);
  expect(ecart(milliers(1740900), milliers(1740800), reglage("nombre"))).toMatchObject({ significatif: true });
  expect(ecart(milliers(1740900), milliers(1740800), reglage("nombre"))?.libelle).toMatch(/^\+0,1\sk€$/);
});

test("sous la précision affichée : taux en « < 0,1 pt », durée en « < 1 min », relatif en « < 0,1 % »", () => {
  expect(ecart({ v: 0.5004, f: "0.0%" }, { v: 0.5, f: "0.0%" }, reglage("taux"))).toMatchObject({ libelle: "< 0,1 pt", tendance: "hausse", significatif: false });
  expect(ecart({ v: 0.504, f: "0%" }, { v: 0.5, f: "0%" }, reglage("taux"))).toMatchObject({ libelle: "< 1 pt", significatif: false });
  expect(ecart(duree(1 + 0.2 / 60), duree(1), reglage("duree"))).toMatchObject({ libelle: "< 1 min", tendance: "hausse", significatif: false });
  const relatif = ecart(100.04, 100, reglage("nombre"));
  expect(relatif).toMatchObject({ libelle: "+0,04", significatif: true });
  expect(relatif?.libelleRelatif).toMatch(/^< 0,1\s%$/);
});

test("nombre écrit en texte dans une colonne de nombres : comparé comme un nombre ; un texte qui n'en est pas un reste un changement de type", () => {
  expect(ecart("228,75", "190,91", reglage("nombre"))).toMatchObject({ cas: "modifie", tendance: "hausse", libelle: "+37,84" });
  expect(ecart("1 200", 1000, reglage("nombre"))).toMatchObject({ cas: "modifie", delta: 200, relatif: 0.2 });
  expect(ecart("228,75", "228,75", reglage("nombre"))).toBeNull();
  expect(ecart("NA", 9.7, reglage("nombre"))).toMatchObject({ cas: "typeChange" });
  expect(ecart("12", "10", reglage("texte"))).toMatchObject({ libelle: "10 → 12", delta: null });
});
