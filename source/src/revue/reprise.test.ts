// Essais de la reprise d'un onglet `Revue` modifié dans Excel : statut, drapeau, cause, commentaire repris ; lignes triées, chaînes partagées, valeurs illisibles et Réf. inconnues dites.
import ExcelJS from "exceljs";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { ecrireRevue, lignesDeRevue, reprendreRevueExcel } from "./index";
import { RESULTATS, revueEssai } from "./essai-revue";
import { TITRE_REF } from "./onglets";

async function classeurEssai(): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  wb.addWorksheet("Données").addTable({ name: "T_Donnees", ref: "A1", headerRow: true, columns: [{ name: "Code" }, { name: "Montant" }], rows: [["A", 1], ["B", 2]] });
  return new Uint8Array(await wb.xlsx.writeBuffer());
}

const FEUILLE = "xl/worksheets/sheet2.xml";
/** Colonnes de `T_Revue` par lettre (ligne d'en-tête 3) : Pivot B, Statut O, Commentaire P, Auteur Q, Date R, À suivre S, Réf. T ; Cause N. */
const COL = { pivot: "B", cause: "N", statut: "O", commentaire: "P", auteur: "Q", date: "R", suivi: "S", ref: "T" };

/** Remplace (ou pose) le texte d'une cellule de l'onglet lisible, comme une saisie dans Excel. */
function saisir(octets: Uint8Array, ref: string, texte: string): Uint8Array {
  const parties = unzipSync(octets);
  const xml = strFromU8(parties[FEUILLE]);
  const cellule = `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${texte}</t></is></c>`;
  const motif = new RegExp(`<c r="${ref}"[^>]*?(?:/>|>[\\s\\S]*?</c>)`);
  const ligne = ref.replace(/^[A-Z]+/, "");
  parties[FEUILLE] = strToU8(motif.test(xml) ? xml.replace(motif, () => cellule) : xml.replace(new RegExp(`(<row r="${ligne}"[^>]*>[\\s\\S]*?)(</row>)`), (_, debut: string, fin: string) => debut + cellule + fin));
  return zipSync(parties);
}

describe("reprendreRevueExcel", async () => {
  const revue = revueEssai();
  const lignes = lignesDeRevue(revue, RESULTATS);
  const ecrit = ecrireRevue(await classeurEssai(), revue, lignes);

  it("colonne Réf. en dernière position, ancre JSON de chaque ligne, en gris", () => {
    const xml = strFromU8(unzipSync(ecrit)[FEUILLE]);
    expect(xml).toContain(`<c r="T3" t="inlineStr"><is><t xml:space="preserve">${TITRE_REF}</t></is></c>`);
    expect(xml).toContain("<t xml:space=\"preserve\">[&quot;c1&quot;,&quot;v09&quot;,&quot;1.1&quot;,&quot;CAT&quot;]</t>");
    expect(lignes.at(-1)?.ref).toBe("[\"c1\",\"v08\",\"1.1\",\"CAT\",\"k5\"]");
  });

  it("onglet inchangé : rien à reprendre", () => {
    expect(reprendreRevueExcel(ecrit, revue)).toEqual({ revue, changements: [] });
  });

  it("statut, drapeau, cause et commentaire changés dans Excel : repris ; « Justifié » sans commentaire = accepté", () => {
    // Ligne 6 : 1.3 supprimée, à justifier, sans commentaire ; ligne 7 : 1.2 Statut ; ligne 4 : 1.1 CAT, justifiée par texte, à suivre.
    let classeur = saisir(ecrit, `${COL.statut}6`, "justifie");
    classeur = saisir(classeur, `${COL.statut}7`, "Justifié");
    classeur = saisir(classeur, `${COL.commentaire}7`, "Erreur de saisie corrigée");
    classeur = saisir(classeur, `${COL.cause}7`, "correction");
    classeur = saisir(classeur, `${COL.suivi}4`, "");
    classeur = saisir(classeur, `${COL.suivi}6`, "x");
    const { revue: reprise, changements } = reprendreRevueExcel(classeur, revue);
    expect(changements).toEqual(["2 écarts passés à justifié, 1 commentaire modifié, 1 ligne marquée à suivre, 1 drapeau « à suivre » retiré, 1 cause modifiée."]);
    // Commentaire courant de l'ancre : le plus récent.
    const de = (cle: string, colonne: string | null) => reprise.commentaires.filter((c) => c.cle === cle && c.colonne === colonne && c.version === "v09").sort((a, b) => Date.parse(b.date) - Date.parse(a.date))[0];
    expect([de("1.3", null)?.statut, de("1.3", null)?.accepte, de("1.3", null)?.suivi, de("1.3", null)?.texte]).toEqual(["justifie", true, true, ""]);
    expect([de("1.2", "Statut")?.statut, de("1.2", "Statut")?.accepte, de("1.2", "Statut")?.texte, de("1.2", "Statut")?.cause]).toEqual(["justifie", false, "Erreur de saisie corrigée", "correction"]);
    expect([de("1.1", "CAT")?.suivi, de("1.1", "CAT")?.texte, de("1.1", "CAT")?.id]).toEqual([false, "Hausse confirmée, à suivre", "k2"]);
    expect(de("1.3", null)?.auteur).toBe(revue.auteur);
    // Réécrite, la revue reprise ne laisse plus rien à reprendre.
    const reecrit = ecrireRevue(classeur, reprise, lignesDeRevue(reprise, RESULTATS));
    expect(reprendreRevueExcel(reecrit, reprise).changements).toEqual([]);
  });

  it("lignes triées dans Excel et chaînes partagées : chaque ligne retrouvée par sa Réf.", async () => {
    const classeur = saisir(ecrit, `${COL.statut}6`, "Justifié");
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(new Uint8Array(classeur).buffer);
    const feuille = wb.getWorksheet("Revue");
    if (!feuille) throw new Error("onglet Revue absent");
    // Tri à la main, comme Excel : les lignes 4 à 10 en ordre inverse.
    const valeurs = [4, 5, 6, 7, 8, 9, 10].map((n) => feuille.getRow(n).values);
    valeurs.reverse().forEach((v, i) => { feuille.getRow(4 + i).values = v; });
    const resauve = new Uint8Array(await wb.xlsx.writeBuffer());
    expect(strFromU8(unzipSync(resauve)["xl/sharedStrings.xml"])).toContain("&quot;c1&quot;");
    const { revue: reprise, changements } = reprendreRevueExcel(resauve, revue);
    expect(changements).toEqual(["1 écart passé à justifié."]);
    expect(reprise.commentaires.find((c) => c.cle === "1.3")?.accepte).toBe(true);
  });

  it("valeur illisible, Réf. inconnue, commentaire antérieur modifié, « À justifier » sur une ligne commentée : ignorés et dits", () => {
    let classeur = saisir(ecrit, `${COL.statut}6`, "peut-être");
    classeur = saisir(classeur, `${COL.ref}8`, "[\"c9\",\"v09\",\"1.1\",\"CAT\"]");
    classeur = saisir(classeur, `${COL.commentaire}10`, "Réécrit");
    classeur = saisir(classeur, `${COL.statut}4`, "À justifier");
    const { revue: reprise, changements } = reprendreRevueExcel(classeur, revue);
    expect(reprise).toBe(revue);
    expect(changements).toEqual(["1 statut « À justifier » non repris : la ligne porte un commentaire, qui justifie l'écart.", "1 commentaire antérieur modifié dans Excel : l'historique ne se modifie pas, ignoré.", "1 ligne sans Réf. reconnue ignorée.", "1 valeur illisible ignorée : Statut « peut-être » (ligne 6)."]);
  });

  it("auteur et date changés dans la ligne : repris ; sinon auteur de la revue", () => {
    let classeur = saisir(ecrit, `${COL.commentaire}6`, "Lot retiré du périmètre");
    classeur = saisir(classeur, `${COL.auteur}6`, "C. Martin");
    classeur = saisir(classeur, `${COL.date}6`, "2026-11-19 08:15");
    const c = reprendreRevueExcel(classeur, revue).revue.commentaires.find((x) => x.cle === "1.3");
    expect([c?.auteur, c?.date, c?.statut, c?.accepte]).toEqual(["C. Martin", new Date(2026, 10, 19, 8, 15).toISOString(), "justifie", false]);
  });

  it("onglet écrit avant la Réf. et « À suivre » : lignes rapprochées par tableau, pivot, colonne, versions et nature ; colonnes récentes non reprises sans bloquer", () => {
    // Onglet à l'ancienne, monté à la main : 18 colonnes, sans « À suivre » ni « Réf. ».
    const parties = unzipSync(ecrit);
    const table = strFromU8(parties["xl/tables/table2.xml"]).replace(/A3:T10/g, "A3:R10").replace('count="20"', 'count="18"').replace(/<tableColumn id="19"[^>]*\/><tableColumn id="20"[^>]*\/>/, "");
    parties["xl/tables/table2.xml"] = strToU8(table);
    parties[FEUILLE] = strToU8(strFromU8(parties[FEUILLE]).replace(/<c r="[ST]\d+"[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g, ""));
    let ancien: Uint8Array = zipSync(parties);
    expect(table).not.toContain("Réf.");
    ancien = saisir(ancien, `${COL.statut}6`, "Justifié");
    ancien = saisir(ancien, `${COL.statut}8`, " justifié ");
    ancien = saisir(ancien, `${COL.commentaire}7`, "Erreur corrigée");
    ancien = saisir(ancien, "A9", "T_Inconnu");
    const { revue: reprise, changements } = reprendreRevueExcel(ancien, revue);
    expect(changements).toEqual(["3 écarts passés à justifié, 1 commentaire modifié.", "1 ligne rapprochée d'aucune ancre ou de plusieurs, ignorée (tableau, pivot, colonne, versions, nature)."]);
    const de = (cle: string, colonne: string | null, version: string) => reprise.commentaires.find((c) => c.cle === cle && c.colonne === colonne && c.version === version);
    expect([de("1.3", null, "v09")?.accepte, de("1.2", "Statut", "v09")?.texte, de("1.1", "CAT", "v08")?.statut]).toEqual([true, "Erreur corrigée", "justifie"]);
    // Réécrit, l'onglet reprend ses 20 colonnes et la reprise suivante passe par la Réf.
    const reecrit = ecrireRevue(ancien, reprise, lignesDeRevue(reprise, RESULTATS));
    expect(strFromU8(unzipSync(reecrit)["xl/tables/table2.xml"])).toContain(`name="${TITRE_REF}"`);
    expect(reprendreRevueExcel(reecrit, reprise).changements).toEqual([]);
  });
});
