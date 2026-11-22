// Modèle du jeu d'essai (suivi ATLAS 08, 09, 10 ; volume ; classeur complet) et écarts attendus, à graine fixe ; jeu-essai.ps1 le monte par Excel.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { alea, arrondi, entre, choix, serie, valeur, PERSONNES, KE } from "./jeu-essai.outils.mjs";
import { tableCat } from "./jeu-essai.cat.mjs";
import { tableRisques, tableProvisions, tableChronique } from "./jeu-essai.tableaux.mjs";

const [travail] = process.argv.slice(2);
if (!travail) throw new Error("Usage : node jeu-essai.donnees.mjs <dossier de travail>");

/* ───────── Volume ───────── */

const COLONNES_VOLUME = [
  ["ID", "identifiant", "General", 10], ["Libellé", "texte", "General", 28], ["Catégorie", "categorie", "General", 14], ["Région", "categorie", "General", 10], ["Responsable", "texte", "General", 16],
  ["Statut", "categorie", "General", 10], ["Date début", "date", "dd/mm/yyyy", 11], ["Date fin", "date", "dd/mm/yyyy", 11], ["Quantité", "nombre", "#,##0", 9], ["Prix unitaire", "nombre", "#,##0.00", 11],
  ["Montant", "nombre", KE, 12], ["Budget", "nombre", KE, 12], ["Engagé", "nombre", KE, 12], ["Dépensé", "nombre", KE, 12], ["Reste", "nombre", KE, 12],
  ["Taux d'avancement", "taux", "0.0%", 11], ["Priorité", "nombre", "0", 8], ["Code projet", "texte", "General", 10], ["Fournisseur", "texte", "General", 18], ["Pays", "categorie", "General", 11],
  ["Délai", "duree", "[h]:mm", 9], ["Actif", "booleen", "General", 7], ["Commentaire", "texteLong", "General", 40], ["Marge", "nombre", KE, 11], ["Indice qualité", "taux", "0.0%", 10],
].map(([nom, type, format, largeur]) => ({ nom, type, format, largeur }));
const FOURNISSEURS = ["Arvel Industrie", "Bricaud SA", "Cotral", "Delmont Process", "Eurofil", "Ferronor", "Gaudin Énergie", "Hydralp", "Isotec", "Joubert TP", "Kerval", "Lumen Contrôle"];
const MOTS = ["vanne", "câble", "pompe", "armoire", "capteur", "tuyauterie", "support", "automate", "licence", "étude", "essai", "montage"];

function ligneVolume(h, n) {
  const quantite = 1 + Math.floor(entre(h, 0, 200));
  const prix = arrondi(entre(h, 5, 900), 2);
  const montant = arrondi((quantite * prix) / 1000, 1);
  const budget = arrondi(montant * entre(h, 0.9, 1.3));
  const engage = arrondi(budget * entre(h, 0.2, 1));
  const depense = arrondi(engage * entre(h, 0.3, 1));
  const debut = serie(2025, 1, 1) + Math.floor(entre(h, 0, 600));
  const commentaire = h() < 0.4 ? `Suivi ${choix(h, MOTS)} : livraison partielle reçue, contrôle de réception en cours avec le fournisseur.` : null;
  return [`V-${String(n).padStart(5, "0")}`, `Article ${n} — ${choix(h, MOTS)}`, choix(h, ["Matériel", "Prestation", "Logiciel", "Sous-traitance", "Frais"]), choix(h, ["Nord", "Sud", "Est", "Ouest", "Centre"]), choix(h, PERSONNES), choix(h, ["Ouvert", "En cours", "Clos", "Annulé"]), debut, debut + Math.floor(entre(h, 10, 300)), quantite, prix, montant, budget, engage, depense, arrondi(budget - engage), arrondi(entre(h, 0, 1), 3), 1 + Math.floor(entre(h, 0, 5)), `PRJ-${100 + Math.floor(entre(h, 0, 40))}`, choix(h, FOURNISSEURS), choix(h, ["France", "Allemagne", "Espagne", "Italie", "Belgique"]), Math.round(entre(h, 0.5, 20) * 96) / 96, h() < 0.8, commentaire, arrondi(budget - montant), arrondi(entre(h, 0.85, 1), 3)];
}

/** Valeur modifiée d'une cellule du volume, toujours différente de l'ancienne. */
function modifierVolume(h, type, x) {
  if (type === "booleen") return !x;
  if (type === "date") return x + (h() < 0.5 ? -1 : 1) * (1 + Math.floor(entre(h, 0, 30)));
  if (type === "taux") return arrondi(x < 0.5 ? x + entre(h, 0.01, 0.2) : x - entre(h, 0.01, 0.2), 3);
  if (type === "duree") return x + 0.25;
  if (type === "nombre") return x === 0 ? 1 : arrondi(x * (h() < 0.5 ? 0.9 : 1.1), 2);
  if (x === null) return "Commentaire ajouté en revue.";
  return `${x} (révisé)`;
}

function volumes() {
  const h = alea(3205);
  const a = Array.from({ length: 5000 }, (_, i) => ligneVolume(h, i + 1));
  const retirees = new Set();
  while (retirees.size < 50) retirees.add(Math.floor(entre(h, 0, 5000)));
  const b = a.filter((_, i) => !retirees.has(i)).map((l) => [...l]);
  const cibles = new Set();
  const nbModifiees = Math.round(0.05 * b.length * 24);
  while (cibles.size < nbModifiees) cibles.add(`${Math.floor(entre(h, 0, b.length))}:${1 + Math.floor(entre(h, 0, 24))}`);
  for (const c of cibles) { const [l, k] = c.split(":").map(Number); b[l][k] = modifierVolume(h, COLONNES_VOLUME[k].type, b[l][k]); }
  for (let n = 5001; n <= 5050; n++) b.splice(Math.floor(entre(h, 0, b.length)), 0, ligneVolume(h, n));
  const enTable = (lignes, nom) => ({ feuille: "Volume", nom: "T_Volume", pivot: ["ID"], fichier: nom, ligne: 1, colonne: 1, style: "TableStyleMedium2", colonnes: COLONNES_VOLUME, rangees: lignes.map((l) => ({ cle: [l[0]], niveau: 1, formules: {}, valeurs: Object.fromEntries(COLONNES_VOLUME.map((c, k) => [c.nom, l[k]])) })), totaux: null, syntheseDessous: true, replies: [], groupesColonnes: [], figer: { lignes: 1, colonnes: 1 }, bandeau: [], directs: [], mfc: [], liens: [], notes: [] });
  return [enTable(a, "Volume A.xlsx"), enTable(b, "Volume B.xlsx")];
}

/* ───────── Classeur complet ───────── */

function complet() {
  const h = alea(3206);
  const lignes = [];
  for (let m = 1; m <= 12; m++) for (const region of ["Nord", "Sud", "Est", "Ouest"]) lignes.push([serie(2026, m, 1), region, choix(h, ["Pompes", "Vannes", "Capteurs"]), Math.round(entre(h, 5, 60)), arrondi(entre(h, 20, 240))]);
  const m = ["let", "    Source = Excel.CurrentWorkbook(){[Name=\"T_Ventes\"]}[Content],", "    Typee = Table.TransformColumnTypes(Source, {{\"Région\", type text}, {\"Quantité\", Int64.Type}, {\"Montant\", type number}}),", "    Groupee = Table.Group(Typee, {\"Région\"}, {{\"Quantité totale\", each List.Sum([Quantité]), Int64.Type}, {\"Montant total\", each List.Sum([Montant]), type number}})", "in", "    Groupee"].join("\r\n");
  const vba = ["Option Explicit", "", "' Total des ventes du tableau T_Ventes, pour vérifier que le module survit à l'ajout des onglets de revue.", "Public Function TotalVentes() As Double", "    TotalVentes = Application.WorksheetFunction.Sum(ThisWorkbook.Worksheets(\"Données\").ListObjects(\"T_Ventes\").ListColumns(\"Montant\").DataBodyRange)", "End Function"].join("\r\n");
  return { colonnes: ["Mois", "Région", "Produit", "Quantité", "Montant"], formats: ["mmm-yy", "General", "General", "0", KE], lignes, requete: "Synthese_Regions", m, vba, titreGraphique: "Montant total par région", feuilles: { donnees: "Données", tcd: "TCD", requete: "Requête", graphique: "Graphique" } };
}

/* ───────── Plan et attendu ───────── */

/** Plan d'un tableau pour Excel : saisies (valeurs, formules A1), valeurs attendues, mise en forme. */
function versPlan(t) {
  const saisies = t.rangees.map((r) => t.colonnes.map((c) => (c.calcul ? null : r.formules[c.nom] ?? r.valeurs[c.nom] ?? null)));
  const attendues = t.rangees.map((r) => t.colonnes.map((c) => valeur(r.valeurs[c.nom])));
  const { rangees, ...reste } = t;
  return { ...reste, saisies, attendues, niveaux: rangees.map((r) => r.niveau) };
}

const egales = (a, b) => a.t === b.t && (a.t === "nombre" ? Math.abs(a.v - b.v) <= 1e-9 : a.t === "vide" || a.v === b.v);

/** Écarts voulus entre deux versions d'un tableau, colonne par colonne de la principale ; `renommees` : nom dans la principale → nom dans la comparée. */
function ecarts(principale, comparee, renommees, detail = true) {
  const correspondance = principale.colonnes.map((c) => ({ principale: c.nom, comparee: renommees[c.nom] ?? (comparee.colonnes.some((x) => x.nom === c.nom) ? c.nom : null), type: c.type }));
  const liees = new Set(correspondance.map((c) => c.comparee));
  const pivot = principale.pivot;
  // Pivot vide : ligne non rapprochée, repérée par son rang dans le tableau (1 = première ligne de données).
  const sansCle = (r) => r.cle.some((x) => x === null || x === "");
  const indexer = (t) => { const vus = {}; return t.rangees.map((r, i) => { if (sansCle(r)) return { cle: r.cle, rang: i + 1, r, k: `∅${i + 1}` }; const k = r.cle.join("¦"); vus[k] = (vus[k] ?? 0) + 1; return { cle: r.cle, occurrence: vus[k], r, k: `${k}#${vus[k]}` }; }); };
  const p = indexer(principale);
  const c = indexer(comparee);
  const parCle = new Map(c.map((x) => [x.k, x]));
  const dansP = new Set(p.map((x) => x.k));
  const reference = (x) => ({ cle: x.cle, occurrence: x.occurrence });
  const cellules = [];
  for (const x of p) {
    const y = parCle.get(x.k);
    if (!y) continue;
    for (const col of correspondance) {
      if (!col.comparee || pivot.includes(col.principale)) continue;
      const apres = valeur(x.r.valeurs[col.principale]);
      const avant = valeur(y.r.valeurs[col.comparee]);
      if (!egales(avant, apres)) {
        const cas = avant.t === "vide" ? "renseigne" : apres.t === "vide" ? "vide" : apres.t === "erreur" && avant.t !== "erreur" ? "erreurApparue" : avant.t === "erreur" && apres.t !== "erreur" ? "erreurDisparue" : avant.t !== apres.t ? "typeChange" : "modifie";
        cellules.push({ cle: x.cle, occurrence: x.occurrence, colonne: col.principale, type: col.type, cas, avant, apres });
      } else if (col.principale === "Libellé" && (x.r.lien ?? null) !== (y.r.lien ?? null)) {
        cellules.push({ cle: x.cle, occurrence: x.occurrence, colonne: col.principale, type: col.type, cas: "lienModifie", avant: { t: "texte", v: y.r.lien }, apres: { t: "texte", v: x.r.lien } });
      }
    }
  }
  const compte = (t) => { const n = {}; for (const r of t.rangees.filter((x) => !sansCle(x))) { const k = r.cle.join("¦"); n[k] = (n[k] ?? 0) + 1; } return Object.entries(n).filter(([, k]) => k > 1).map(([k, occurrences]) => ({ cle: k.split("¦"), occurrences })); };
  const parCas = {};
  for (const e of cellules) parCas[e.cas] = (parCas[e.cas] ?? 0) + 1;
  return {
    principale: principale.nom, comparee: comparee.nom, feuille: principale.feuille, pivot,
    colonnes: { renommees: correspondance.filter((x) => x.comparee && x.comparee !== x.principale).map((x) => ({ comparee: x.comparee, principale: x.principale })), ajoutees: correspondance.filter((x) => !x.comparee).map((x) => x.principale), retirees: comparee.colonnes.map((x) => x.nom).filter((n) => !liees.has(n)) },
    lignes: { principale: p.length, comparee: c.length, ajoutees: p.filter((x) => !x.rang && !parCle.has(x.k)).map(reference), supprimees: c.filter((y) => !y.rang && !dansP.has(y.k)).map(reference), nonRapprocheesPrincipale: p.filter((x) => x.rang).map((x) => ({ rang: x.rang })), nonRapprocheesComparee: c.filter((y) => y.rang).map((y) => ({ rang: y.rang })), doublonsPrincipale: compte(principale), doublonsComparee: compte(comparee) },
    cellulesParCas: parCas, nombreCellules: cellules.length,
    ...(detail ? { cellules } : {}),
  };
}

const NOMS = { 8: "Suivi coûts projet ATLAS - 2026-08.xlsx", 9: "Suivi coûts projet ATLAS - 2026-09.xlsx", 10: "Suivi coûts projet ATLAS - 2026-10.xlsx" };
/** Dates de modification posées sur les classeurs : août le plus ancien. */
const DATES = { 8: "2026-09-04T17:30:00", 9: "2026-10-05T17:30:00", 10: "2026-11-04T17:30:00" };
const tables = Object.fromEntries([8, 9, 10].map((v) => [v, [tableCat(v), tableRisques(v), tableProvisions(v), tableChronique(v)]]));
const [volA, volB] = volumes();
const RENOMMEES = { "Pilote du lot": "Responsable", "Reste à engager (k€)": "Reste à engager" };

const plan = {
  suivi: [8, 9, 10].map((v) => ({ fichier: NOMS[v], date: DATES[v], tableaux: tables[v].map(versPlan) })),
  volume: [volA, volB].map((t) => ({ fichier: t.fichier, tableaux: [versPlan(t)] })),
  complet: complet(),
};

const comparaison = (vc) => ({ principal: NOMS[10], compare: NOMS[vc], tableaux: tables[10].map((t, i) => ecarts(t, tables[vc][i], t.nom === "T_CAT" ? RENOMMEES : {})) });
const attendu = {
  conventions: {
    sens: "Principale = octobre (10) ; « avant » = version comparée, « après » = principale. Colonnes nommées comme dans la principale.",
    valeurs: "Valeur de types.ts : { t: vide | nombre | texte | erreur, v }. Dates, mois et durées en numéro de série d'Excel. Formules : leur résultat enregistré.",
    cles: "cle = valeurs du pivot, dates du pivot en ISO (AAAA-MM-JJ) ; occurrence = rang d'apparition de la clé (doublon : 2) ; pivot vide : ligne non rapprochée, désignée par son rang dans le tableau (1 = première ligne de données).",
    types: "type = type de donnée attendu de la colonne (TypeDonnee de types.ts) ; cas = CasEcart de types.ts.",
    lienModifie: "Texte de la cellule inchangé ; avant et après portent la cible du lien.",
    tolerance: "Résultats de formule comparés à 1e-9 près ; l'écart d'arrondi posé (CAT de ATL-1.1.1, +0,004) dépasse cette tolérance.",
    lignesSyntheses: "Les lignes de lot et de sous-lot de T_CAT portent des SOUS.TOTAL : leurs écarts découlent de ceux des lots de travail.",
  },
  comparaisons: [comparaison(9), comparaison(8)],
  volume: { principal: "Volume\\Volume B.xlsx", compare: "Volume\\Volume A.xlsx", tableaux: [ecarts(volB, volA, {}, false)] },
};

mkdirSync(travail, { recursive: true });
writeFileSync(join(travail, "plan.json"), JSON.stringify(plan));
writeFileSync(join(travail, "attendu.json"), JSON.stringify(attendu, null, 1));
const bilan = attendu.comparaisons.flatMap((c) => c.tableaux.map((t) => `${c.compare.slice(-12, -5)} ${t.principale} : +${t.lignes.ajoutees.length} −${t.lignes.supprimees.length} lignes, ${t.nombreCellules} cellules ${JSON.stringify(t.cellulesParCas)}`));
console.log([...bilan, `volume : +${attendu.volume.tableaux[0].lignes.ajoutees.length} −${attendu.volume.tableaux[0].lignes.supprimees.length} lignes, ${attendu.volume.tableaux[0].nombreCellules} cellules`].join("\n"));
