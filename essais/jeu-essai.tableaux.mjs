// Tableaux T_Risques, T_Provisions et T_Chronique du suivi ATLAS, version par version, avec les écarts posés entre 09 et 10.
import { alea, arrondi, entre, choix, serie, iso, PERSONNES, KE, VERSIONS } from "./jeu-essai.outils.mjs";

/* ───────── T_Risques ───────── */

const RISQUES = [
  ["Retard de livraison des cuves inox", "Fournisseur"], ["Sol de fondation hétérogène", "Technique"], ["Indisponibilité de la grue mobile", "Planning"], ["Évolution de la réglementation ICPE", "Réglementaire"],
  ["Hausse du prix de l'acier", "Financier"], ["Départ d'un ingénieur procédé clé", "RH"], ["Non-conformité des soudures", "Technique"], ["Défaillance du sous-traitant électricité", "Fournisseur"],
  ["Retard du permis de construire modificatif", "Réglementaire"], ["Intempéries pendant le gros œuvre", "Planning"], ["Variation du taux de change USD", "Financier"], ["Interfaces automates mal spécifiées", "Technique"],
  ["Saturation du bureau d'études", "RH"], ["Pollution des terres excavées", "Réglementaire"], ["Retard des essais en usine", "Planning"], ["Obsolescence des cartes d'entrées-sorties", "Technique"],
  ["Litige sur le lot charpente", "Fournisseur"], ["Pénalités de retard client", "Financier"], ["Accident de chantier", "RH"], ["Coupure prolongée du réseau HTA", "Technique"],
  ["Découverte archéologique", "Réglementaire"], ["Dérive des quantités de câbles", "Financier"], ["Retard des plans d'exécution", "Planning"], ["Qualification tardive des soudeurs", "RH"],
  ["Rupture d'approvisionnement des vannes", "Fournisseur"], ["Écart de performance des pompes", "Technique"], ["Contrôle réglementaire défavorable", "Réglementaire"], ["Révision de prix des contrats", "Financier"],
  ["Conflit de coactivité sur site", "Planning"], ["Cybersécurité du système de supervision", "Technique"], ["Retard de raccordement au réseau d'eau", "Planning"], ["Capacité de stockage temporaire insuffisante", "Technique"],
  ["Grève des transporteurs", "Fournisseur"], ["Surcoût des essais à chaud", "Financier"],
];
const LIENS = { "R-004": "https://atlas.exemple.fr/risques/R-004", "R-008": "https://atlas.exemple.fr/risques/R-008", "R-012": "https://atlas.exemple.fr/risques/R-012", "R-020": "https://atlas.exemple.fr/risques/R-020" };

function risquesDeBase() {
  const h = alea(3202);
  return RISQUES.map(([libelle, categorie], i) => {
    const id = `R-${String(i + 1).padStart(3, "0")}`;
    const proba = choix(h, [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7]);
    const impact = Math.round(entre(h, 20, 400));
    const provision = arrondi(proba * impact * entre(h, 0.8, 1.2));
    const statut = h() < 0.5 ? "Ouvert" : h() < 0.6 ? "En traitement" : "Clos";
    return { id, libelle, categorie, proba, impact, provision, strategie: choix(h, ["Réduire", "Transférer", "Accepter", "Éviter"]), pilote: choix(h, PERSONNES), echeance: serie(2026, 11, 1) + Math.floor(entre(h, 0, 240)), statut, actif: statut === "Clos" ? "Non" : "Oui", lien: LIENS[id] ?? null };
  });
}

export function tableRisques(v) {
  const base = risquesDeBase();
  const prends = (id) => ({ ...base.find((r) => r.id === id) });
  const ids = base.map((r) => r.id).filter((id) => (v === 10 ? !["R-002", "R-011", "R-019"].includes(id) : id <= (v === 9 ? "R-030" : "R-028")));
  const risques = ids.map(prends);
  const modifie = (id, champs) => Object.assign(risques.find((r) => r.id === id) ?? {}, champs);
  modifie("R-003", v === 10 ? { statut: "Clos", actif: "Non" } : { statut: "Ouvert", actif: "Oui" });
  modifie("R-010", v === 10 ? { statut: "Clos", actif: "Non" } : { statut: "Ouvert", actif: "Oui" });
  modifie("R-015", { statut: v === 10 ? "En traitement" : "Ouvert", actif: "Oui" });
  modifie("R-021", v === 10 ? { statut: "Ouvert", actif: "Oui" } : { statut: "Clos", actif: "Non" });
  modifie("R-005", { proba: v === 10 ? 0.5 : 0.3 });
  modifie("R-007", { impact: v === 10 ? 180 : 120 });
  if (v === 10) modifie("R-009", { echeance: prends("R-009").echeance + 30 });
  if (v === 10) modifie("R-014", { pilote: "Léa Dumont" });
  if (v !== 10) modifie("R-006", { provision: null });
  if (v === 10) modifie("R-008", { lien: "https://atlas.exemple.fr/risques/R-008-rev2" });
  if (v === 8) { modifie("R-001", { statut: "Ouvert", actif: "Oui" }); modifie("R-013", { proba: 0.6 }); modifie("R-022", { impact: 95 }); modifie("R-026", { echeance: prends("R-026").echeance - 21 }); }
  if (v === 10) risques.splice(risques.findIndex((r) => r.id === "R-031"), 0, { id: null, libelle: "Dérive du coût de l'énergie sur site (à qualifier)", categorie: "Financier", proba: 0.2, impact: 45, provision: null, strategie: "Accepter", pilote: "Paul Vasseur", echeance: serie(2027, 3, 31), statut: "Ouvert", actif: "Oui", lien: null });
  if (v === 9) risques.splice(risques.findIndex((r) => r.id === "R-029"), 0, { ...prends("R-017"), libelle: "Réclamation du titulaire du lot charpente", categorie: "Financier", proba: 0.3, impact: 60, provision: 15, statut: "Ouvert", actif: "Oui" });
  const colonnes = [
    { nom: "ID risque", type: "identifiant", format: "General", largeur: 10 },
    { nom: "Libellé", type: "texte", format: "General", largeur: 42 },
    { nom: "Catégorie", type: "categorie", format: "General", largeur: 14 },
    { nom: "Probabilité", type: "taux", format: "0%", largeur: 11 },
    { nom: "Impact (k€)", type: "nombre", format: "#,##0.0", largeur: 11 },
    { nom: "Criticité", type: "nombre", format: "#,##0.0", largeur: 10, calcul: "=[@Probabilité]*[@[Impact (k€)]]" },
    { nom: "Provision (k€)", type: "nombre", format: "#,##0.0", largeur: 12 },
    { nom: "Stratégie", type: "categorie", format: "General", largeur: 12 },
    { nom: "Pilote", type: "texte", format: "General", largeur: 16 },
    { nom: "Échéance", type: "date", format: "dd/mm/yyyy", largeur: 12 },
    { nom: "Statut", type: "categorie", format: "General", largeur: 14 },
    { nom: "Actif", type: "booleen", format: "General", largeur: 8 },
  ];
  const rangees = risques.map((r) => ({ cle: [r.id], niveau: 1, formules: {}, lien: r.lien, valeurs: { "ID risque": r.id, "Libellé": r.libelle, "Catégorie": r.categorie, "Probabilité": r.proba, "Impact (k€)": r.impact, "Criticité": r.proba * r.impact, "Provision (k€)": r.provision, "Stratégie": r.strategie, "Pilote": r.pilote, "Échéance": r.echeance, "Statut": r.statut, "Actif": r.actif } }));
  const version = VERSIONS.find((x) => x.v === v);
  const nb = colonnes.length;
  return {
    feuille: "Risques", nom: v === 10 ? "T_Risques" : "TableauRisques", pivot: ["ID risque"], ligne: 3, colonne: 2, style: "TableStyleMedium9", colonnes, rangees, totaux: null,
    syntheseDessous: true, replies: [], groupesColonnes: [], figer: null,
    bandeau: [
      { ligne: 1, hauteur: 24, cellules: [{ debut: 1, fin: nb, texte: "Registre des risques — Projet ATLAS", gras: true, taille: 14, couleur: "#1F3864" }] },
      { ligne: 2, hauteur: 18, cellules: [{ debut: 1, fin: 4, texte: `Situation au ${version.au}`, italique: true, couleur: "#595959" }] },
    ],
    directs: [],
    mfc: [{ colonne: "Criticité", sorte: "echelle", couleurs: ["#63BE7B", "#FFEB84", "#F8696B"] }],
    liens: rangees.map((r, i) => ({ ligne: i, colonne: "Libellé", adresse: r.lien })).filter((x) => x.adresse),
    notes: [{ ligne: rangees.findIndex((r) => r.cle[0] === "R-018"), colonne: "Impact (k€)", texte: "Montant estimé sur six semaines de retard, clause 14.2 du contrat." }],
  };
}

/* ───────── T_Provisions ───────── */

const POSTES = [["Aléas techniques", 40], ["Aléas planning", 25], ["Risque change", 12], ["Pénalités", 15], ["Garantie", 8]];

export function tableProvisions(v) {
  const h = alea(3203);
  const rangees = [];
  for (const [poste, base] of POSTES) {
    for (let m = 1; m <= 12; m++) {
      let provision = arrondi(base * entre(h, 0.8, 1.2));
      let consomme = arrondi(provision * entre(h, 0.2, 1.1));
      const revision = arrondi(entre(h, -3, 3));
      if (m > v) consomme = null;
      // Septembre 2026, version 09 : consommé « n.c. » (texte), Solde et Taux en #VALUE! ; nombre en 10 : changement de type, erreurs levées.
      const nonCommunique = v === 9 && poste === "Garantie" && m === 9;
      if (nonCommunique) consomme = "n.c.";
      if (v === 8 && m === 8 && consomme !== null) consomme = arrondi(consomme + revision);
      if (v === 10 && poste === "Aléas techniques" && m === 9) consomme = arrondi(consomme + 6.5);
      if (v === 10 && poste === "Pénalités" && m === 11) provision = 0;
      if (v === 10 && poste === "Risque change" && m === 12) provision = arrondi(provision + 10);
      const mois = serie(2026, m, 1);
      const taux = provision === 0 ? { erreur: "#DIV/0!" } : nonCommunique ? { erreur: "#VALUE!" } : (consomme ?? 0) / provision;
      rangees.push({ cle: [poste, iso(mois)], niveau: 1, formules: {}, valeurs: { "Poste": poste, "Mois": mois, "Provision": provision, "Consommé": consomme, "Solde": nonCommunique ? { erreur: "#VALUE!" } : provision - (consomme ?? 0), "Taux de consommation": taux } });
    }
  }
  const colonnes = [
    { nom: "Poste", type: "categorie", format: "General", largeur: 18 },
    { nom: "Mois", type: "date", format: "mmm-yy", largeur: 10 },
    { nom: "Provision", type: "nombre", format: KE, largeur: 12 },
    { nom: "Consommé", type: "nombre", format: KE, largeur: 12 },
    { nom: "Solde", type: "nombre", format: KE, largeur: 12, calcul: "=[@Provision]-[@Consommé]" },
    { nom: "Taux de consommation", type: "taux", format: "0.0%", largeur: 14, calcul: "=[@Consommé]/[@Provision]" },
  ];
  const version = VERSIONS.find((x) => x.v === v);
  return {
    feuille: "Provisions", nom: "T_Provisions", pivot: ["Poste", "Mois"], ligne: 4, colonne: 1, style: "TableStyleLight9", colonnes, rangees, totaux: null,
    syntheseDessous: true, replies: [], groupesColonnes: [], figer: null,
    bandeau: [
      { ligne: 1, hauteur: 24, cellules: [{ debut: 1, fin: colonnes.length, texte: "Provisions calendaires — Projet ATLAS", gras: true, taille: 14, couleur: "#1F3864" }] },
      { ligne: 2, hauteur: 18, cellules: [{ debut: 1, fin: 3, texte: `Situation au ${version.au}`, italique: true, couleur: "#595959" }] },
    ],
    directs: [], mfc: [], liens: [], notes: [],
  };
}

/* ───────── T_Chronique ───────── */

export function tableChronique(v) {
  const h = alea(3204);
  const ligneEntete = 3;
  const rangees = [];
  let cumulPrevu = 0;
  let cumulRealise = 0;
  for (let i = 0; i < 24; i++) {
    const annee = 2025 + Math.floor(i / 12);
    const m = (i % 12) + 1;
    const prevu = arrondi(40 + 110 * Math.sin((Math.PI * (i + 0.5)) / 24) + entre(h, -8, 8));
    let realise = arrondi(prevu * entre(h, 0.85, 1.1));
    let qualite = arrondi(entre(h, 0.88, 0.98), 3);
    let delai = Math.round(entre(h, 1.1, 3.2) * 96) / 96;
    const passe = annee === 2025 || m <= v;
    if (annee === 2026 && m === 8 && v === 8) { realise = arrondi(realise - 5); qualite = arrondi(qualite + 0.01, 3); }
    if (annee === 2026 && m === 8 && v === 10) realise = arrondi(realise + 3.2);
    if (annee === 2026 && m === 9 && v === 10) { qualite = arrondi(qualite - 0.03, 3); delai += 0.25; }
    cumulPrevu += prevu;
    const numero = ligneEntete + 1 + i;
    const valeurs = { "Mois": serie(annee, m, 1), "Prévu": prevu, "Réalisé": null, "Cumul prévu": cumulPrevu, "Cumul réalisé": null, "Écart": null, "Indice de qualité": null, "Délai moyen de validation": null };
    const formules = {};
    if (passe) {
      cumulRealise += realise;
      Object.assign(valeurs, { "Réalisé": realise, "Cumul réalisé": cumulRealise, "Écart": cumulRealise - cumulPrevu, "Indice de qualité": qualite, "Délai moyen de validation": delai });
      formules["Cumul réalisé"] = `=SUM(C$${ligneEntete + 1}:C${numero})`;
      formules["Écart"] = `=E${numero}-D${numero}`;
    }
    rangees.push({ cle: [iso(valeurs["Mois"])], niveau: 1, formules, valeurs });
  }
  const colonnes = [
    { nom: "Mois", type: "date", format: "mmm-yy", largeur: 10 },
    { nom: "Prévu", type: "nombre", format: KE, largeur: 12 },
    { nom: "Réalisé", type: "nombre", format: KE, largeur: 12 },
    { nom: "Cumul prévu", type: "nombre", format: KE, largeur: 13, calcul: "=SUM(INDEX([Prévu],1):[@Prévu])" },
    { nom: "Cumul réalisé", type: "nombre", format: KE, largeur: 13 },
    { nom: "Écart", type: "nombre", format: KE, largeur: 12 },
    { nom: "Indice de qualité", type: "taux", format: "0.0%", largeur: 12 },
    { nom: "Délai moyen de validation", type: "duree", format: "[h]:mm", largeur: 14 },
  ];
  const version = VERSIONS.find((x) => x.v === v);
  return {
    feuille: "Chronique", nom: "T_Chronique", pivot: ["Mois"], ligne: ligneEntete, colonne: 1, style: "TableStyleMedium4", colonnes, rangees, totaux: null,
    syntheseDessous: true, replies: [], groupesColonnes: [], figer: null,
    bandeau: [
      { ligne: 1, hauteur: 24, cellules: [{ debut: 1, fin: colonnes.length, texte: "Chronique de dépense — Projet ATLAS", gras: true, taille: 14, couleur: "#1F3864" }] },
      { ligne: 2, hauteur: 18, cellules: [{ debut: 1, fin: 4, texte: `Réalisé connu jusqu'au ${version.au}`, italique: true, couleur: "#595959" }] },
    ],
    directs: [], mfc: [], liens: [], notes: [],
  };
}
