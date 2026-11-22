// Tableau T_CAT du suivi ATLAS, version par version : arbre des lots, écarts posés entre 09 et 10, mise en forme.
import { alea, arrondi, entre, choix, serie, lettre, PERSONNES, KE, VERSIONS } from "./jeu-essai.outils.mjs";

/* ───────── T_CAT ───────── */

const ARBRE = [
  ["ATL-1", "Études et conception", "Claire Montet", [0.85, 1], [["ATL-1.1", "Études de base", [["ATL-1.1.1", "Note de dimensionnement"], ["ATL-1.1.2", "Plans de principe"]]], ["ATL-1.2", "Études de détail", [["ATL-1.2.1", "Plans d'exécution génie civil"], ["ATL-1.2.2", "Plans d'exécution procédé"], ["ATL-1.2.3", "Dossier de sûreté"]]]]],
  ["ATL-2", "Génie civil", "Hugo Lassalle", [0.5, 0.9], [["ATL-2.1", "Terrassements", [["ATL-2.1.1", "Décapage et fouilles"], ["ATL-2.1.2", "Remblais"]]], ["ATL-2.2", "Bâtiment procédé", [["ATL-2.2.1", "Fondations"], ["ATL-2.2.2", "Superstructure"], ["ATL-2.2.3", "Charpente métallique"]]]]],
  ["ATL-3", "Équipements procédé", "Inès Barral", [0.3, 0.7], [["ATL-3.1", "Cuves et réservoirs", [["ATL-3.1.1", "Cuves de stockage"], ["ATL-3.1.2", "Réservoir tampon"]]], ["ATL-3.2", "Pompes et tuyauteries", [["ATL-3.2.1", "Pompes de transfert"], ["ATL-3.2.2", "Tuyauteries inox"], ["ATL-3.2.3", "Robinetterie"]]]]],
  ["ATL-4", "Électricité et contrôle-commande", "Marc Tessier", [0.2, 0.5], [["ATL-4.1", "Distribution électrique", [["ATL-4.1.1", "Postes HTA/BT"], ["ATL-4.1.2", "Câblage"], ["ATL-4.1.3", "Éclairage de sécurité"]]], ["ATL-4.2", "Contrôle-commande", [["ATL-4.2.1", "Automates"], ["ATL-4.2.2", "Supervision"]]]]],
  ["ATL-5", "Essais et mise en service", "Sophie Garnier", [0, 0.15], [["ATL-5.1", "Essais en usine", [["ATL-5.1.1", "Essais des équipements"]]], ["ATL-5.2", "Mise en service", [["ATL-5.2.1", "Essais à froid"], ["ATL-5.2.2", "Essais à chaud"]]], ["ATL-5.3", "Réception", [["ATL-5.3.1", "Réception provisoire"]]]]],
  ["ATL-6", "Management de projet", "Yann Le Corre", [0.5, 0.7], [["ATL-6.1", "Pilotage", [["ATL-6.1.1", "Direction de projet"], ["ATL-6.1.2", "Contrôle de projet"], ["ATL-6.1.3", "Qualité"]]], ["ATL-6.2", "Achats", [["ATL-6.2.1", "Gestion des achats"]]]]],
];
/** Lots de travail présents en octobre seulement, et présents jusqu'en septembre seulement. */
const AJOUTES_10 = ["ATL-3.2.3", "ATL-4.1.3", "ATL-5.2.2"];
const RETIRES_10 = ["ATL-2.2.3", "ATL-6.1.3"];
/** Écarts posés à la main entre 09 et 10 : CAT, coût validé, dates (jours), pilote, avancement d'octobre. */
const CAT_09_10 = { "ATL-3.1.1": 38, "ATL-4.2.1": 25.5, "ATL-2.1.1": -12.3, "ATL-6.1.2": -8, "ATL-1.1.1": 0.004 };
const FIN_09_10 = { "ATL-2.2.1": 21, "ATL-3.2.2": 45, "ATL-4.2.2": 14, "ATL-1.2.3": -10 };
const COMMENTAIRES = {
  "ATL-2.2.1": ["Fondations coulées sur les files A à D. Reprise des fouilles en file E suite à la présence d'eau ; pompage en cours, reprise du bétonnage prévue sous deux semaines.", "Fondations coulées sur les files A à D. Reprise des fouilles en file E suite à la présence d'eau ; pompage en cours, reprise du bétonnage prévue sous deux semaines.", "Fondations coulées sur les files A à E. Reprise des fouilles en file F suite à la présence d'eau ; rabattement de nappe validé, reprise du bétonnage prévue sous trois semaines."],
  "ATL-4.1.2": ["Câblage des armoires du bâtiment procédé engagé ; attente des plans de cheminement révisés pour le local électrique nord.", "Câblage des armoires du bâtiment procédé engagé ; attente des plans de cheminement révisés pour le local électrique nord.", null],
  "ATL-5.2.1": [null, null, "Procédure d'essais à froid validée par le client ; première séquence planifiée sur les pompes de transfert dès la fin du raccordement."],
  "ATL-3.1.1": ["Besoin d'un réservoir supplémentaire de 50 m³ identifié en revue de conception.", "Demande d'avenant en cours d'instruction pour l'ajout d'un réservoir de 50 m³.", "Avenant n°2 signé pour l'ajout d'un réservoir de 50 m³ ; impact de 38 k€ intégré au coût validé."],
  "ATL-1.2.3": ["Dossier de sûreté en cours de rédaction ; relecture interne prévue fin octobre.", "Dossier de sûreté en cours de rédaction ; relecture interne prévue fin octobre.", "Dossier de sûreté remis en avance grâce à la réutilisation des études du projet ORION."],
  "ATL-3.2.2": ["Approvisionnement des tubes inox lancé ; contrôle dimensionnel des premières livraisons conforme.", "Retard de livraison des tubes inox de 6 semaines ; plan de rattrapage demandé au fournisseur.", "Retard de livraison des tubes inox de 6 semaines ; plan de rattrapage demandé au fournisseur."],
};
const OBSERVATIONS = { "ATL-1.1.2": "À clôturer", "ATL-2.1.2": "Vérifier la facture", "ATL-6.2.1": "Revue achats" };

function statutDe(av) { return av <= 0 ? "Non démarré" : av >= 1 ? "Terminé" : "En cours"; }

/** Lots de travail des trois versions, tirés une fois pour toutes dans l'ordre de l'arbre. */
function feuillesCat() {
  const h = alea(3201);
  const feuilles = {};
  ARBRE.forEach(([, , , [avMin, avMax]], iLot) => {
    for (const [, , enfants] of ARBRE[iLot][4]) {
      for (const [code, libelle] of enfants) {
        const budget = arrondi(entre(h, 60, 480));
        const cv = arrondi(budget * (1 + entre(h, 0, 0.12)));
        const av10 = code === "ATL-1.2.1" ? 1 : arrondi(Math.min(1, entre(h, avMin, avMax)), 3);
        const engage10 = arrondi(cv * Math.min(1, av10 + entre(h, 0.05, 0.3)));
        const depense10 = Math.min(engage10, arrondi(cv * av10 * entre(h, 0.9, 1.05)));
        const cat = arrondi(cv * (1 + entre(h, -0.06, 0.06)));
        const fin = serie(2026, 6, 1) + iLot * 60 + Math.floor(entre(h, 0, 90));
        const responsable = choix(h, PERSONNES);
        const recul9 = av10 >= 1 && h() < 0.5 ? 0 : entre(h, 0.02, 0.09);
        const recul8 = entre(h, 0.02, 0.08);
        const av9 = av10 <= 0 ? 0 : code === "ATL-1.2.1" ? 0.94 : Math.max(0, arrondi(av10 - recul9, 3));
        const av8 = av9 <= 0 ? 0 : Math.max(0, arrondi(av9 - recul8, 3));
        const engage9 = Math.max(0, arrondi(engage10 - cv * entre(h, 0, 0.06)));
        const engage8 = Math.max(0, arrondi(engage9 - cv * entre(h, 0, 0.05)));
        const depense9 = Math.min(engage9, Math.max(0, arrondi(depense10 - cv * (av10 - av9))));
        const depense8 = Math.min(engage8, Math.max(0, arrondi(depense9 - cv * (av9 - av8))));
        const cat8 = h() < 0.4 ? arrondi(cat * (1 + entre(h, -0.03, 0.03))) : cat;
        const fin8 = h() < 0.3 ? fin - 7 * Math.floor(entre(h, 1, 4)) : fin;
        const v10 = { budget, cv: code === "ATL-3.1.1" ? arrondi(cv + 38) : cv, engage: engage10, depense: depense10, cat: arrondi(cat + (CAT_09_10[code] ?? 0), 3), av: av10, fin: fin + (FIN_09_10[code] ?? 0), responsable: code === "ATL-3.2.1" ? "Nadia Ferhat" : responsable };
        const v9 = { budget, cv, engage: engage9, depense: depense9, cat, av: av9, fin, responsable };
        const v8 = { budget, cv, engage: engage8, depense: depense8, cat: cat8, av: av8, fin: fin8, responsable };
        [v8, v9, v10].forEach((x, i) => { x.statut = ["ATL-2.2.1", "ATL-3.2.2"].includes(code) && i === 2 ? "En retard" : statutDe(x.av); x.commentaire = COMMENTAIRES[code]?.[i] ?? null; x.observations = OBSERVATIONS[code] ?? null; });
        feuilles[code] = { libelle, 8: v8, 9: v9, 10: v10 };
      }
    }
  });
  return feuilles;
}
const FEUILLES_CAT = feuillesCat();

export function tableCat(v) {
  const dix = v === 10;
  const colonnes = [
    { nom: "Code WBS", type: "identifiant", format: "General", largeur: 12 },
    { nom: "Lot", type: "texte", format: "General", largeur: 30 },
    { nom: dix ? "Pilote du lot" : "Responsable", type: "texte", format: "General", largeur: 16 },
    { nom: "Budget initial", type: "nombre", format: KE, largeur: 13 },
    { nom: "Coût validé", type: "nombre", format: KE, largeur: 13 },
    { nom: "Engagé", type: "nombre", format: KE, largeur: 12 },
    { nom: "Dépensé", type: "nombre", format: KE, largeur: 12 },
    { nom: dix ? "Reste à engager (k€)" : "Reste à engager", type: "nombre", format: KE, largeur: 14, calcul: "=[@[Coût validé]]-[@Engagé]" },
    { nom: "CAT", type: "nombre", format: KE, largeur: 12 },
    { nom: "Écart CAT / Budget", type: "taux", format: "0.0%", largeur: 12, calcul: "=[@CAT]/[@[Budget initial]]-1" },
    ...(dix ? [{ nom: "Marge", type: "nombre", format: KE, largeur: 12, calcul: "=[@[Coût validé]]-[@CAT]" }] : []),
    { nom: "Avancement physique", type: "taux", format: "0.0%", largeur: 13 },
    { nom: "Date de fin prévue", type: "date", format: "dd/mm/yyyy", largeur: 12 },
    { nom: "Statut", type: "categorie", format: "General", largeur: 12 },
    { nom: "Commentaire", type: "texteLong", format: "General", largeur: 48, renvoi: true },
    ...(dix ? [] : [{ nom: "Observations", type: "texte", format: "General", largeur: 18 }]),
  ];
  const ligneEntete = 4;
  const rang = (nom) => colonnes.findIndex((c) => c.nom === nom);
  const lignes = [];
  for (const [codeLot, libLot, personne, , sousLots] of ARBRE) {
    lignes.push({ code: codeLot, libelle: libLot, niveau: 1, personne });
    for (const [codeSous, libSous, enfants] of sousLots) {
      lignes.push({ code: codeSous, libelle: libSous, niveau: 2, personne });
      for (const [code] of enfants) {
        if (dix ? RETIRES_10.includes(code) : AJOUTES_10.includes(code)) continue;
        lignes.push({ code, libelle: FEUILLES_CAT[code].libelle, niveau: 3, donnees: FEUILLES_CAT[code][v] });
      }
    }
  }
  const sommes = ["budget", "cv", "engage", "depense", "cat"];
  const nomsSommes = ["Budget initial", "Coût validé", "Engagé", "Dépensé", "CAT"];
  const rangees = lignes.map((l, i) => {
    const numero = ligneEntete + 1 + i;
    let d = l.donnees;
    const formules = {};
    if (!d) {
      let fin = i + 1;
      while (fin < lignes.length && lignes[fin].niveau > l.niveau) fin++;
      const detail = lignes.slice(i + 1, fin).filter((x) => x.donnees).map((x) => x.donnees);
      d = { responsable: l.personne, commentaire: null, observations: null };
      sommes.forEach((s) => { d[s] = detail.reduce((t, x) => t + x[s], 0); });
      d.av = arrondi(detail.reduce((t, x) => t + x.av * x.cv, 0) / d.cv, 3);
      d.fin = Math.max(...detail.map((x) => x.fin));
      d.statut = detail.every((x) => x.statut === "Terminé") ? "Terminé" : detail.every((x) => x.statut === "Non démarré") ? "Non démarré" : detail.some((x) => x.statut === "En retard") ? "En retard" : "En cours";
      nomsSommes.forEach((nom) => { const c = lettre(1 + rang(nom)); formules[nom] = `=SUBTOTAL(9,${c}${numero + 1}:${c}${ligneEntete + fin})`; });
    }
    const valeurs = { "Code WBS": l.code, "Lot": l.libelle, [colonnes[2].nom]: d.responsable, "Budget initial": d.budget, "Coût validé": d.cv, "Engagé": d.engage, "Dépensé": d.depense, [colonnes[7].nom]: d.cv - d.engage, "CAT": d.cat, "Écart CAT / Budget": d.cat / d.budget - 1, "Avancement physique": d.av, "Date de fin prévue": d.fin, "Statut": d.statut, "Commentaire": d.commentaire };
    if (dix) valeurs["Marge"] = d.cv - d.cat; else valeurs["Observations"] = d.observations;
    return { cle: [l.code], niveau: l.niveau, valeurs, formules };
  });
  const indices = (pred) => rangees.map((r, i) => (pred(r) ? i : -1)).filter((i) => i >= 0);
  const nb = colonnes.length;
  const fam = (premiere, derniere) => ({ debut: rang(premiere) + 1, fin: rang(derniere) + 1 });
  const totaux = { "Code WBS": "Total" };
  nomsSommes.forEach((nom) => { totaux[nom] = `=SUBTOTAL(9,T_CAT[${nom}])`; });
  totaux[colonnes[7].nom] = "=T_CAT[[#Totals],[Coût validé]]-T_CAT[[#Totals],[Engagé]]";
  totaux["Écart CAT / Budget"] = "=T_CAT[[#Totals],[CAT]]/T_CAT[[#Totals],[Budget initial]]-1";
  if (dix) totaux["Marge"] = "=T_CAT[[#Totals],[Coût validé]]-T_CAT[[#Totals],[CAT]]";
  const version = VERSIONS.find((x) => x.v === v);
  return {
    feuille: "CAT", nom: "T_CAT", pivot: ["Code WBS"], ligne: ligneEntete, colonne: 1, style: "TableStyleMedium2", colonnes, rangees, totaux,
    syntheseDessous: false, replies: [rangees.findIndex((r) => r.cle[0] === "ATL-1.1")], groupesColonnes: [[rang("Engagé") + 1, rang("Dépensé") + 1]], figer: { lignes: ligneEntete, colonnes: 2 },
    bandeau: [
      { ligne: 1, hauteur: 26, cellules: [{ debut: 1, fin: nb, texte: "Suivi des coûts — Projet ATLAS", gras: true, taille: 16, couleur: "#1F3864" }] },
      { ligne: 2, hauteur: 18, cellules: [{ debut: 1, fin: 1, texte: `Période : ${version.mois} · situation au ${version.au} · montants en k€`, italique: true, couleur: "#595959" }] },
      { ligne: 3, hauteur: 18, cellules: [{ ...fam("Budget initial", "Coût validé"), texte: "Budget", gras: true, fond: "#D9E1F2", centre: true }, { ...fam("Engagé", colonnes[7].nom), texte: "Réalisé", gras: true, fond: "#E2EFDA", centre: true }, { ...fam("CAT", "Date de fin prévue"), texte: "Prévision", gras: true, fond: "#FCE4D6", centre: true }] },
    ],
    directs: [
      { lignes: "entete", fond: "#1F3864", couleur: "#FFFFFF", gras: true },
      { lignes: indices((r) => r.niveau === 1), theme: [5, 0.6], gras: true },
      { lignes: indices((r) => r.niveau === 2), fond: "#F2F2F2", gras: true },
      { lignes: "donnees", colonnes: ["Commentaire"], couleur: "#595959", italique: true },
      // Mise en forme seule changée en 10 (police du libellé de ATL-6.2.1) : aucun écart attendu.
      ...(dix ? [{ lignes: indices((r) => r.cle[0] === "ATL-6.2.1"), colonnes: ["Lot"], couleur: "#C00000", gras: true }] : []),
    ],
    mfc: [
      { colonne: "Avancement physique", sorte: "barre", couleur: "#5B9BD5" },
      { colonne: "Écart CAT / Budget", sorte: "icones", seuils: [0.05, 0.12] },
      { colonne: "Statut", sorte: "valeur", egal: "En retard", fond: "#FFC7CE", couleur: "#9C0006" },
      { colonne: "Statut", sorte: "valeur", egal: "Terminé", fond: "#C6EFCE", couleur: "#006100" },
      { colonne: "CAT", sorte: "echelle", couleurs: ["#63BE7B", "#FFEB84", "#F8696B"] },
    ],
    liens: [], notes: [],
  };
}
