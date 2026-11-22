// Revue de démonstration d'« Essayer avec l'exemple », fabriquée par les modules du produit : montage (plan du montage), commentaires (état), synthèse (création des widgets), écriture dans le classeur d'octobre (revue).
// Module construit et évalué dans la page par essais\demonstration.mjs ; copié dans l'atelier sous demo\entree.ts, d'où les chemins « ../src ».
import { proposerCorrespondance } from "../src/comparaison";
import { construire, type ComparaisonPlan, type Lien } from "../src/ecrans/montage/plan";
import { comparaisonsChargees, resultatsDe } from "../src/etat/calcul";
import { poserCommentaires } from "../src/etat/operations";
import { avancement } from "../src/etat/regles";
import { libelleDe, type SaisieCommentaire } from "../src/etat";
import { lireTableau, ouvrirClasseur } from "../src/lecture";
import { ecrireRevue, lignesDeRevue, lireRevue } from "../src/revue";
import { nouveauWidget } from "../src/synthese/creation";
import type { Cause, ClasseurOuvert, Revue, SorteWidget, VersionRef, Widget } from "../src/types";

const NOMS = { aout: "Suivi coûts projet ATLAS - 2026-08.xlsx", septembre: "Suivi coûts projet ATLAS - 2026-09.xlsx", octobre: "Suivi coûts projet ATLAS - 2026-10.xlsx" } as const;
const AUTEUR = "Sophie Laurent";

/** Commentaire voulu : tableau, clé, colonne (null = ligne), version comparée, texte, cause, geste (justifié par le texte, à suivre avec son texte, question ouverte : drapeau sans texte), auteur et date de saisie. */
interface Voulu { comparaison: "cat" | "risques"; cle: string; colonne: string | null; version: "septembre" | "aout"; texte: string; cause: Cause; statut: "justifie" | "aSuivre" | "aJustifier"; auteur: string; date: string }

/** Modèle de statut : un texte justifie ; « à suivre » est un drapeau ; une question ouverte est un drapeau sans texte, l'écart reste à justifier. */
const gesteDe = (statut: Voulu["statut"], texte: string, cause: Cause): Pick<SaisieCommentaire, "texte" | "cause" | "suivi" | "accepte"> => (statut === "aJustifier" ? { texte: "", cause: null, suivi: true } : { texte, cause, suivi: statut === "aSuivre" });

const VOULUS: Voulu[] = [
  { comparaison: "cat", cle: "ATL-3.1.1", colonne: "CAT", version: "septembre", texte: "Extension du périmètre du lot 3.1 : deux bancs d'essai ajoutés par l'avenant n° 4, validé en comité de pilotage du 22 octobre.", cause: "perimetre", statut: "justifie", auteur: AUTEUR, date: "2026-11-05T09:12:00.000Z" },
  { comparaison: "cat", cle: "ATL-3.1.1", colonne: "CAT", version: "aout", texte: "Sur deux mois, la hausse du CAT reste dans l'enveloppe de l'avenant n° 4.", cause: "perimetre", statut: "justifie", auteur: AUTEUR, date: "2026-11-05T09:15:00.000Z" },
  { comparaison: "cat", cle: "ATL-4.2.1", colonne: "CAT", version: "septembre", texte: "Révision de prix du fournisseur de câblage (+6 % sur le cuivre), conforme à la clause d'indexation du marché.", cause: "prix", statut: "justifie", auteur: "Marc Delorme", date: "2026-11-05T14:30:00.000Z" },
  { comparaison: "cat", cle: "ATL-2.1.1", colonne: "CAT", version: "septembre", texte: "Double imputation de septembre corrigée par le contrôle de gestion : 12,3 k€ reclassés sur ATL-2.1.2.", cause: "correction", statut: "justifie", auteur: "Marc Delorme", date: "2026-11-05T14:41:00.000Z" },
  { comparaison: "cat", cle: "ATL-6.1.2", colonne: "CAT", version: "septembre", texte: "Achat des pièces de rechange reporté au premier trimestre 2027 : baisse à confirmer au prochain arrêté.", cause: "planning", statut: "aSuivre", auteur: AUTEUR, date: "2026-11-06T08:50:00.000Z" },
  { comparaison: "cat", cle: "ATL-2.2.1", colonne: "Date de fin prévue", version: "septembre", texte: "Livraison des coffrages en retard : trois semaines de glissement. Plan de rattrapage attendu du sous-traitant pour le 15 novembre.", cause: "planning", statut: "aSuivre", auteur: AUTEUR, date: "2026-11-06T09:05:00.000Z" },
  { comparaison: "cat", cle: "atl-3.2.2", colonne: "Date de fin prévue", version: "septembre", texte: "Glissement de 45 jours sans explication du pilote : à traiter en revue de lot.", cause: "planning", statut: "aJustifier", auteur: AUTEUR, date: "2026-11-06T09:20:00.000Z" },
  { comparaison: "cat", cle: "ATL-1.2.3", colonne: "Date de fin prévue", version: "septembre", texte: "Dossier de sûreté remis en avance : fin prévue avancée de dix jours.", cause: "planning", statut: "justifie", auteur: "Marc Delorme", date: "2026-11-06T11:02:00.000Z" },
  { comparaison: "cat", cle: "ATL-1.2.1", colonne: "Statut", version: "septembre", texte: "Lot terminé : réception prononcée le 30 octobre, sans réserve.", cause: "autre", statut: "justifie", auteur: AUTEUR, date: "2026-11-06T11:30:00.000Z" },
  { comparaison: "cat", cle: "ATL-3.2.3", colonne: null, version: "septembre", texte: "Lot de travail créé pour les essais de qualification, financé par la provision pour aléas.", cause: "perimetre", statut: "justifie", auteur: "Marc Delorme", date: "2026-11-07T10:10:00.000Z" },
  { comparaison: "risques", cle: "R-003", colonne: "Statut", version: "septembre", texte: "Risque clos : essais de tenue au feu concluants, rapport reçu le 28 octobre.", cause: "risque", statut: "justifie", auteur: AUTEUR, date: "2026-11-07T15:45:00.000Z" },
  { comparaison: "risques", cle: "R-015", colonne: "Statut", version: "septembre", texte: "Plan de traitement lancé ; son effet sera vérifié au prochain comité des risques.", cause: "risque", statut: "aSuivre", auteur: AUTEUR, date: "2026-11-07T15:52:00.000Z" },
  { comparaison: "risques", cle: "R-021", colonne: "Statut", version: "septembre", texte: "Risque rouvert sans fiche de réévaluation : analyse demandée au pilote.", cause: "risque", statut: "aJustifier", auteur: "Marc Delorme", date: "2026-11-08T08:30:00.000Z" },
  { comparaison: "risques", cle: "R-009", colonne: "Échéance", version: "septembre", texte: "Échéance repoussée de 30 jours avec l'accord du client, à confirmer par écrit.", cause: "planning", statut: "aSuivre", auteur: "Marc Delorme", date: "2026-11-08T08:41:00.000Z" },
];

/** Matérialité de comité, par comparaison et type de colonne : montants en k€ (projet de 7 M€ pour le CAT, risques chiffrés en dizaines de k€), points d'un taux, jours d'une date. */
const SEUILS: Record<string, { nombre: number; taux: number; date: number }> = { "c-cat": { nombre: 200, taux: 0.15, date: 15 }, "c-risques": { nombre: 20, taux: 0.05, date: 15 } };
/** Colonnes laissées hors de la revue : calculées à partir des autres, ou texte libre du pilote. */
const IGNOREES: Record<string, string[]> = { "c-cat": ["Reste à engager (k€)", "Écart CAT / Budget", "Commentaire"], "c-risques": [] };
const AUTEURS = ["Sophie Laurent", "Marc Delorme", "Thomas Girard"];

/** Explications plausibles par colonne (motif sur son nom), chacune avec sa cause ; la dernière vaut pour toute colonne. */
const BANQUE: { motif: RegExp; textes: [string, Cause][] }[] = [
  { motif: /^Engagé/, textes: [["Commande complémentaire passée en octobre, couverte par le budget du lot.", "perimetre"], ["Engagement anticipé du marché de travaux pour tenir le planning.", "planning"], ["Avenant de révision de prix signé avec le fournisseur.", "prix"], ["Bon de commande régularisé après la réception partielle.", "correction"]] },
  { motif: /^Dépensé/, textes: [["Factures d'octobre reçues et rapprochées des réceptions.", "planning"], ["Rattrapage de facturation du sous-traitant sur septembre.", "correction"], ["Acompte versé à la commande, prévu au contrat.", "prix"]] },
  { motif: /^Reste à engager/, textes: [["Suit les engagements du mois, sans autre effet.", "autre"], ["Reste recalé après la clôture des commandes du lot.", "correction"]] },
  { motif: /^(CAT|Coût validé|Budget initial)/, textes: [["Réestimation validée en comité de lot du 28 octobre.", "perimetre"], ["Révision de prix appliquée selon l'indice contractuel.", "prix"], ["Transfert de budget entre lots, sans effet sur le total du projet.", "correction"], ["Aléa consommé, approuvé par la direction de projet.", "risque"]] },
  { motif: /^Écart CAT/, textes: [["Conséquence de la réestimation du CAT du lot.", "autre"]] },
  { motif: /^Avancement/, textes: [["Avancement déclaré par le pilote, vérifié sur site.", "planning"], ["Jalon de réception atteint ce mois-ci.", "planning"]] },
  { motif: /^(Date|Échéance)/, textes: [["Nouveau planning du sous-traitant, accepté en réunion de chantier.", "planning"], ["Glissement lié à la livraison tardive des équipements.", "risque"]] },
  { motif: /^(Statut|Actif)/, textes: [["Changement d'état confirmé par le pilote.", "autre"], ["État mis à jour après la revue des risques d'octobre.", "risque"]] },
  { motif: /^(Pilote|Responsable)/, textes: [["Changement de pilote après la réorganisation de l'équipe.", "autre"]] },
  { motif: /^(Probabilité|Impact|Criticité|Provision)/, textes: [["Réévaluation du risque en comité des risques d'octobre.", "risque"], ["Provision ajustée à la nouvelle estimation de l'impact.", "risque"]] },
  { motif: /^(Commentaire|Libellé|Lot)/, textes: [["Texte mis à jour par le pilote, sans incidence financière.", "autre"]] },
  { motif: /./, textes: [["Écart expliqué par le pilote en revue de lot.", "autre"]] },
];
const LIGNES: Record<"ajoutee" | "supprimee", [string, Cause][]> = {
  ajoutee: [["Ligne créée ce mois-ci, validée en comité de pilotage.", "perimetre"], ["Nouvel élément identifié en revue mensuelle.", "risque"]],
  supprimee: [["Ligne close et reprise dans le lot parent.", "perimetre"], ["Élément retiré du registre après traitement.", "risque"]],
};
const A_SUIVRE = ["À confirmer au prochain arrêté mensuel.", "Chiffrage définitif attendu du fournisseur.", "À revoir au comité des risques de novembre.", "Hypothèse à valider avec le contrôle de gestion."];

/** Ordre stable et mêlé des ancres (hachage du texte) : les commentaires se répartissent sur tout le tableau. */
const melange = (texte: string) => [...texte].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);
const choisir = (colonne: string, rang: number): [string, Cause] => {
  const textes = (BANQUE.find((b) => b.motif.test(colonne)) ?? BANQUE[BANQUE.length - 1]).textes;
  return textes[rang % textes.length];
};

const octetsDe = (base64: string) => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
const base64De = (octets: Uint8Array) => {
  let texte = "";
  for (let i = 0; i < octets.length; i += 0x8000) texte += String.fromCharCode(...octets.subarray(i, i + 0x8000));
  return btoa(texte);
};

/** Classeur d'octobre complété de la revue de démonstration, en base 64 ; `classeurs` : les trois suivis, en base 64, par nom de fichier. */
export async function fabriquer(classeurs: Record<string, string>): Promise<{ octobre: string; bilan: string }> {
  const ouverts: Record<string, ClasseurOuvert> = {};
  for (const nom of Object.values(NOMS)) {
    if (!classeurs[nom]) throw new Error(`Classeur « ${nom} » non fourni.`);
    ouverts[nom] = await ouvrirClasseur(nom, octetsDe(classeurs[nom]));
  }
  const tableau = (classeur: string, nom: string) => lireTableau(ouverts[classeur], nom);
  const principal: VersionRef = { id: "v-octobre", classeur: NOMS.octobre, libelle: libelleDe(NOMS.octobre), regle: null };
  const versions: VersionRef[] = [
    { id: "v-septembre", classeur: NOMS.septembre, libelle: libelleDe(NOMS.septembre), regle: null },
    { id: "v-aout", classeur: NOMS.aout, libelle: libelleDe(NOMS.aout), regle: null },
  ];
  const plan: (ComparaisonPlan & { comparees: string })[] = [
    { id: "c-cat", tableau: "T_CAT", pivot: ["Code WBS"], reprise: null, comparees: "T_CAT" },
    { id: "c-risques", tableau: "T_Risques", pivot: ["ID risque"], reprise: null, comparees: "TableauRisques" },
  ];
  const liens: Record<string, Lien> = {};
  for (const c of plan) for (const v of versions) liens[`${c.id}|${v.id}`] = { tableau: c.comparees, correspondance: proposerCorrespondance(tableau(principal.classeur, c.tableau), tableau(v.classeur, c.comparees)) };
  const monte = construire({ mode: "nouvelle", principal: NOMS.octobre, ancienne: null }, null, principal, AUTEUR, versions, plan.map(({ comparees: _, ...c }) => c), liens, tableau);
  let revue: Revue = { ...monte.revue, titre: "Revue de projet ATLAS, octobre 2026" };
  // Réglages d'une revue de comité : seuils de matérialité par type (un changement de texte reste toujours significatif), colonnes calculées ou libres ignorées.
  revue = {
    ...revue,
    comparaisons: revue.comparaisons.map((c) => ({
      ...c,
      reglages: Object.fromEntries(Object.entries(c.reglages).map(([nom, r]) => [nom, r.type === "nombre" || r.type === "taux" || r.type === "date" ? { ...r, seuilValeur: SEUILS[c.id][r.type], seuilRelatif: null } : r])),
      parVersion: Object.fromEntries(Object.entries(c.parVersion).map(([v, p]) => [v, { ...p, correspondance: { ...p.correspondance, liens: p.correspondance.liens.map((l) => (IGNOREES[c.id].includes(l.principale) ? { ...l, ignoree: true } : l)) } }])),
    })),
  };
  const chargees = comparaisonsChargees(revue, monte.tableaux);
  const ecartes: string[] = [];

  // Commentaires écrits à la main : chaque ancre est un écart (ou une ligne ajoutée) réel du jeu d'essai ; un écart passé sous le seuil est laissé de côté, un écart absent arrête la fabrication.
  for (const voulu of VOULUS) {
    const chargee = chargees.find((c) => c.comparaison.id === `c-${voulu.comparaison}`);
    const version = chargee?.versions.find((v) => v.ref.id === `v-${voulu.version}`);
    if (!chargee || !version) throw new Error(`Comparaison ${voulu.comparaison} face à ${voulu.version} absente.`);
    // Clés de pivot telles que la comparaison les range (casse ignorée).
    const cle = voulu.cle.toLowerCase();
    const ecart = voulu.colonne === null ? null : version.resultat.ecarts.find((e) => e.cle === cle && e.colonne === voulu.colonne);
    const ligne = version.resultat.lignes.find((l) => l.cle === cle);
    if (voulu.colonne !== null && !ecart) throw new Error(`Écart ${voulu.cle} · ${voulu.colonne} absent face à ${voulu.version}.`);
    if (voulu.colonne === null && ligne?.etat !== "ajoutee") throw new Error(`Ligne ${voulu.cle} non ajoutée face à ${voulu.version}.`);
    if (ecart && !ecart.significatif) {
      ecartes.push(`${voulu.cle} · ${voulu.colonne}`);
      continue;
    }
    const saisie: SaisieCommentaire = { comparaison: chargee.comparaison.id, cle, colonne: voulu.colonne, version: version.ref.id, avant: ecart?.avant ?? null, apres: ecart?.apres ?? null, ecart: ecart?.libelle ?? "Ligne ajoutée", ...gesteDe(voulu.statut, voulu.texte, voulu.cause) };
    revue = poserCommentaires(revue, [saisie], voulu.auteur, voulu.date);
  }

  // Le reste des écarts significatifs face à septembre, comme la veille d'un comité : deux tiers justifiés, quatre à suivre, deux questions ouvertes, le reste à justifier sans commentaire.
  let rang = 0;
  for (const chargee of chargees) {
    const version = chargee.versions.find((v) => v.ref.id === "v-septembre");
    if (!version) continue;
    const commentees = new Set(revue.commentaires.filter((c) => c.comparaison === chargee.comparaison.id && c.version === version.ref.id).map((c) => JSON.stringify([c.cle, c.colonne])));
    const ancres = version.resultat.lignes.flatMap((l) => (l.etat === "ajoutee" || l.etat === "supprimee" ? [{ cle: l.cle, colonne: null, ecart: null, etat: l.etat }] : l.etat === "commune" ? l.ecarts.flatMap((e) => (e?.significatif ? [{ cle: e.cle, colonne: e.colonne as string | null, ecart: e, etat: l.etat }] : [])) : []));
    const avant = avancement(revue, chargee, version.ref.id);
    const restantes = ancres.filter((a) => !commentees.has(JSON.stringify([a.cle, a.colonne]))).sort((a, b) => melange(`${a.cle}|${a.colonne}`) - melange(`${b.cle}|${b.colonne}`));
    // Deux tiers justifiés : par un texte le plus souvent, quelques-uns acceptés tels quels (coche, sans commentaire), trois justifiés et marqués « à suivre » ; puis deux questions ouvertes (drapeau sans texte) ; le reste à justifier, sans commentaire.
    let justifies = avant.justifies, suivis = avant.aSuivre, ouverts = 0, n = 0;
    for (const a of restantes) {
      const geste = justifies < Math.round((ancres.length * 2) / 3) ? (n % 9 === 2 && suivis < 3 ? "suivi" : n % 5 === 4 ? "acceptation" : "texte") : ouverts < 2 ? "ouvert" : null;
      if (!geste) break;
      n++;
      if (geste === "ouvert") ouverts++;
      else justifies++;
      if (geste === "suivi" || geste === "ouvert") suivis++;
      const [explication, cause] = a.colonne === null ? LIGNES[a.etat === "ajoutee" ? "ajoutee" : "supprimee"][rang % 2] : choisir(a.colonne, rang);
      const pose: Pick<SaisieCommentaire, "texte" | "cause" | "suivi" | "accepte"> = geste === "texte" ? { texte: explication, cause } : geste === "acceptation" ? { texte: "", cause: null, accepte: true } : geste === "suivi" ? { texte: `${explication} ${A_SUIVRE[suivis % A_SUIVRE.length]}`, cause, suivi: true } : { texte: "", cause: null, suivi: true };
      const saisie: SaisieCommentaire = { comparaison: chargee.comparaison.id, cle: a.cle, colonne: a.colonne, version: version.ref.id, avant: a.ecart?.avant ?? null, apres: a.ecart?.apres ?? null, ecart: a.ecart?.libelle ?? (a.etat === "ajoutee" ? "Ligne ajoutée" : "Ligne supprimée"), ...pose };
      revue = poserCommentaires(revue, [saisie], AUTEURS[rang % AUTEURS.length], new Date(Date.parse("2026-11-05T08:00:00.000Z") + rang * 47 * 60000).toISOString());
      rang++;
    }
  }
  const jauges = chargees.map((c) => {
    const a = avancement(revue, c, "v-septembre");
    return `${c.comparaison.tableau} : ${a.justifies}/${a.significatifs} justifiés, ${a.aSuivre} à suivre, ${a.aJustifier} à justifier`;
  });

  // Annotation : zone de texte posée à côté du glissement à expliquer.
  revue = { ...revue, comparaisons: revue.comparaisons.map((c) => (c.id === "c-cat" ? { ...c, annotations: [{ id: "a-demo", sorte: "texte", cle: "atl-3.2.2", colonne: "Date de fin prévue", dx: 120, dy: -8, largeur: 230, hauteur: 46, texte: "45 jours de glissement : à expliquer en revue de lot", couleur: "marque" }] } : c)) };

  // Page de synthèse : titre, indicateur, jauge, pont et principaux écarts du CAT face à septembre.
  const ctx = { revue, comparaisons: chargees };
  const depart = { comparaison: "c-cat", version: "v-septembre" };
  const place = (sorte: SorteWidget, x: number, y: number, largeur: number, hauteur: number, reglages: Record<string, string | number | boolean | null> = {}): Widget => ({ ...nouveauWidget(sorte, x, y, ctx, depart, reglages), x, y, largeur, hauteur });
  const widgets = [
    place("texte", 48, 32, 1184, 56, { texte: "Revue de projet ATLAS : octobre face à septembre", taille: 30, graisse: "forte" }),
    place("indicateur", 48, 120, 320, 176, { colonne: "CAT" }),
    place("jauge", 48, 312, 320, 248),
    place("pont", 384, 120, 456, 440, { colonne: "CAT" }),
    place("principaux", 856, 120, 376, 440, { colonne: "CAT" }),
  ];
  revue = { ...revue, pages: [{ id: "p-demo", nom: "Synthèse d'octobre", widgets }], enregistree: "2026-11-09T16:40:00.000Z" };

  const octets = ecrireRevue(octetsDe(classeurs[NOMS.octobre]), revue, lignesDeRevue(revue, resultatsDe(chargees)));
  const relue = lireRevue(octets);
  if (!relue) throw new Error("Revue de démonstration non relue dans le classeur écrit.");
  const bilan = `${relue.comparaisons.map((c) => c.tableau).join(", ")} face à ${relue.versions.map((v) => v.libelle).join(" et ")} ; ${relue.commentaires.length} commentaires ; ${relue.pages[0]?.widgets.length ?? 0} widgets ; ${relue.comparaisons.reduce((n, c) => n + c.annotations.length, 0)} annotation ; face à septembre : ${jauges.join(" ; ")}${ecartes.length ? ` ; sous le seuil, non commentés : ${ecartes.join(", ")}` : ""}`;
  return { octobre: base64De(octets), bilan };
}
