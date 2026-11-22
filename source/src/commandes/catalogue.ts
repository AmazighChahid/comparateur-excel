// Catalogue de la palette : ce que les boutons de l'écran courant font (absent s'il est impossible ici ou en lecture seule), exports, annotations, tableaux, versions, écarts, colonnes, aide.
import { ouvrirAide, rejouerVisite } from "../aide";
import { nomDeLigne, STATUTS, SUIVI, useActions, useComparaison, useComparaisons, useParcours, useResultats, useSession, type AncreCommentaire, type Cible, type ComparaisonChargee } from "../etat";
import { useActionsExport } from "../exports";
import { cheminAbrege } from "../fichiers";
import { afficherCouleurs, afficherNiveau, annoter, celluleActive, choisirVueGrille, filtrerLignes, reglerColonne } from "../grille";
import { fil } from "../revue";
import { ajouterWidget } from "../synthese";
import { replierGroupes } from "../volet";
import { ajoutDisponible, ajouterDesClasseurs, essayerAvecLExemple, exempleDisponible } from "../ecrans/accueil/actions";
import type { Affichage, Commentaire, Lecture, SorteWidget, Tendance } from "../types";
import { basculerHabillage, useDire, useHabillage, usePreference, type NomIcone, type Ton } from "../ui";
import type { Commande } from "./resultats";

const ICONES_TENDANCE: Record<Tendance, NomIcone> = { hausse: "hausse", baisse: "baisse", egal: "egal", change: "modifier" };
const TONS: Record<Lecture, Ton> = { favorable: "favorable", defavorable: "defavorable", neutre: "neutre" };
const texteDe = (e: unknown) => (e instanceof Error ? e.message : String(e));
/** Paliers du zoom de la grille (ceux de son pied), pour que la palette ne pose jamais une valeur hors palier. */
const ZOOMS = [0.5, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 2];

/** Outils d'annotation : choisis par l'action `annoter` de la grille. */
const OUTILS: { sorte: "texte" | "rectangle" | "ellipse" | "fleche"; libelle: string; icone: NomIcone; touche: string }[] = [{ sorte: "texte", libelle: "Poser une zone de texte", icone: "zoneTexte", touche: "T" }, { sorte: "rectangle", libelle: "Poser un rectangle", icone: "rectangle", touche: "R" }, { sorte: "ellipse", libelle: "Poser une ellipse", icone: "ellipse", touche: "E" }, { sorte: "fleche", libelle: "Poser une flèche", icone: "fleche", touche: "F" }];
/** Filtres de lignes de la grille (action `filtrerLignes`), combinables ; touches de la grille. */
type FiltreLignes = NonNullable<Affichage["filtresLignes"]>[number];
const FILTRES: { filtre: FiltreLignes; nom: string; icone: NomIcone; touche: string }[] = [{ filtre: "modifiees", nom: "Lignes modifiées", icone: "modifier", touche: "Maj+M" }, { filtre: "ajoutees", nom: "Lignes ajoutées", icone: "ligneAjoutee", touche: "Maj+A" }, { filtre: "supprimees", nom: "Lignes supprimées", icone: "ligneSupprimee", touche: "Maj+S" }, { filtre: "nonRapprochees", nom: "Lignes non rapprochées", icone: "cle", touche: "Maj+N" }];
/** Widgets posés par l'action `ajouterWidget` de la synthèse, une commande par sorte (libellés de la carte « Ajouter »). */
const WIDGETS: { sorte: SorteWidget; libelle: string; icone: NomIcone }[] = [{ sorte: "indicateur", libelle: "Ajouter un indicateur", icone: "indicateur" }, { sorte: "barres", libelle: "Ajouter un graphique en barres", icone: "graphiqueBarres" }, { sorte: "pont", libelle: "Ajouter un pont", icone: "pont" }, { sorte: "tendance", libelle: "Ajouter une tendance", icone: "courbe" }, { sorte: "principaux", libelle: "Ajouter les principaux écarts", icone: "classement" }, { sorte: "jauge", libelle: "Ajouter une jauge", icone: "coche" }, { sorte: "tableau", libelle: "Ajouter un extrait du tableau", icone: "tableau" }, { sorte: "texte", libelle: "Ajouter un texte", icone: "zoneTexte" }, { sorte: "forme", libelle: "Ajouter une forme", icone: "rectangle" }, { sorte: "image", libelle: "Ajouter une image", icone: "image" }];
/** Ancre de l'écart visé dans la version affichée : cellule en écart, ou ligne ajoutée ou supprimée ; null pour une cellule sans écart. */
function ancreVisee(chargee: ComparaisonChargee, version: string, cible: Cible): AncreCommentaire | null {
  const ligne = chargee.versions.find((v) => v.ref.id === version)?.resultat.lignes.find((l) => l.cle === cible.cle);
  if (!ligne) return null;
  const base = { comparaison: chargee.comparaison.id, cle: cible.cle, colonne: cible.colonne, version };
  if (cible.colonne === null) return ligne.etat === "ajoutee" || ligne.etat === "supprimee" ? { ...base, avant: null, apres: null, ecart: ligne.etat === "ajoutee" ? "Ligne ajoutée" : "Ligne supprimée" } : null;
  const e = ligne.ecarts.find((x) => x?.colonne === cible.colonne);
  return e ? { ...base, avant: e.avant, apres: e.apres, ecart: e.libelle } : null;
}

/** Écarts de cellule et lignes ajoutées ou supprimées de chaque comparaison, face à la version affichée (ou à sa première). */
function commandesEcarts(chargees: ComparaisonChargee[], version: string | null, commentaires: Commentaire[], viser: (comparaison: string, version: string, cle: string, colonne: string | null) => void): Commande[] {
  const textes = new Map<string, string>();
  for (const c of commentaires) {
    const cle = `${c.comparaison}\u0001${c.cle}\u0001${c.colonne ?? ""}`;
    textes.set(cle, `${textes.get(cle) ?? ""} ${c.texte}`);
  }
  return chargees.flatMap((chargee) => {
    const comparee = chargee.versions.find((v) => v.ref.id === version) ?? chargee.versions[0];
    if (!comparee) return [];
    const { comparaison } = chargee, plusieurs = chargees.length > 1;
    const enPlus = (cle: string, colonne: string | null) => `${comparaison.pivot.join(" ")} ${comparaison.tableau} ${textes.get(`${comparaison.id}\u0001${cle}\u0001${colonne ?? ""}`) ?? ""}`;
    return comparee.resultat.lignes.flatMap((ligne): Commande[] => {
      const nom = nomDeLigne(chargee, comparee.ref.id, ligne.cle);
      const lignes: Commande[] = ligne.etat === "ajoutee" || ligne.etat === "supprimee" ? [{ id: `ecart:${comparaison.id}:${ligne.cle}:`, section: "ecarts", libelle: `${nom} · Ligne ${ligne.etat === "ajoutee" ? "ajoutée" : "supprimée"}`, detail: `${ligne.etat === "ajoutee" ? `Nouvelle dans ${chargee.principale.classeur}` : `Retirée depuis ${comparee.ref.libelle}`}${plusieurs ? ` · ${comparaison.tableau}` : ""}`, cles: enPlus(ligne.cle, null), icone: ligne.etat === "ajoutee" ? "ligneAjoutee" : "ligneSupprimee", ton: ligne.etat === "ajoutee" ? "favorable" : "defavorable", executer: () => viser(comparaison.id, comparee.ref.id, ligne.cle, null) }] : [];
      const cellules = ligne.ecarts.flatMap((e): Commande[] => (e ? [{ id: `ecart:${comparaison.id}:${e.cle}:${e.colonne}`, section: "ecarts", libelle: `${nom} · ${e.colonne}`, detail: `${e.delta === null ? e.libelle : `${e.avant} → ${e.apres} (${e.libelle})`}${plusieurs ? ` · ${comparaison.tableau}` : ""}`, cles: enPlus(e.cle, e.colonne), icone: ICONES_TENDANCE[e.tendance], ton: TONS[e.lecture], poids: e.significatif ? 10 : 0, executer: () => viser(comparaison.id, comparee.ref.id, e.cle, e.colonne) }] : []));
      return [...lignes, ...cellules];
    });
  });
}

/** Toutes les commandes de l'écran courant ; calculé à l'ouverture de la palette seulement. */
export function useCommandes(): Commande[] {
  const session = useSession();
  const actions = useActions();
  const parcours = useParcours();
  const chargees = useComparaisons();
  const chargee = useComparaison();
  const resultats = useResultats();
  const dire = useDire();
  const habillage = useHabillage();
  const exports = useActionsExport();
  const [annotationsVisibles, setAnnotationsVisibles] = usePreference("grille.annotations", true);
  const [voletOuvert, setVoletOuvert] = usePreference("revue.volet.ouvert", false);
  const [voletAncre, setVoletAncre] = usePreference("volet.ancre", false);
  const [reperes, setReperes] = usePreference("grille.reperes", false);
  const [epure, setEpure] = usePreference("revue.epure", false);
  const { revue, lectureSeule, vue } = session;
  const modifiable = !!revue && !lectureSeule;
  const erreur = (quoi: string) => (e: unknown) => dire(`${quoi}\u00a0: ${texteDe(e)}`, { ton: "erreur" });
  const action = (id: string, libelle: string, icone: NomIcone, executer: () => void, autres: Partial<Commande> = {}): Commande => ({ id: `action:${id}`, section: "actions", libelle, icone, executer, ...autres });
  const affichage = (patch: Partial<Affichage>) => chargee && actions.modifierComparaison(chargee.comparaison.id, (c) => ({ ...c, affichage: { ...c.affichage, ...patch } }));

  const commandes: Commande[] = [
    action("habillage", habillage === "sombre" ? "Passer en habillage clair" : "Passer en habillage sombre", habillage === "sombre" ? "soleil" : "lune", () => void basculerHabillage({ x: innerWidth / 2, y: 120 }).catch(erreur("Habillage non changé")), { cles: "thème couleurs sombre clair" }),
    { id: "aide:raccourcis", section: "aide", libelle: "Afficher les raccourcis clavier", icone: "clavier", raccourci: "?", poids: 30, executer: () => ouvrirAide("raccourcis") },
    { id: "aide:mode", section: "aide", libelle: "Ouvrir le mode d'emploi", icone: "aide", raccourci: "F1", poids: 20, cles: "aide documentation", executer: () => ouvrirAide("aide") },
    { id: "aide:visite", section: "aide", libelle: "Rejouer la visite guidée", icone: "presenter", poids: 10, cles: "tour découverte", executer: () => { rejouerVisite(); if (session.ecran !== "revue") dire("La visite partira à l'ouverture d'une revue.", { ton: "info" }); } },
    { id: "aide:preferences", section: "aide", libelle: "Ouvrir les préférences", icone: "reglages", raccourci: "Ctrl+,", poids: 25, cles: "réglages auteur mouvement animations repères", executer: () => ouvrirAide("preferences") },
    { id: "aide:apropos", section: "aide", libelle: "À propos du Comparateur Excel", icone: "info", poids: 5, cles: "version licence mentions légales journal des versions auteur composants", executer: () => ouvrirAide("apropos") },
  ];
  // Dossiers récents de l'accueil : rouverts tels qu'ils ont été ouverts ; un dossier introuvable n'est pas proposé.
  if (session.ecran === "accueil") for (const r of (parcours.recents ?? []).filter((x) => !x.introuvable)) commandes.push(action(`recent-${r.id}`, `Ouvrir le dossier récent «\u00a0${r.libelle}\u00a0»`, "dossierOuvert", () => void parcours.rouvrirDossierRecent(r.id).catch(erreur("Dossier non rouvert")), { detail: r.chemin ? cheminAbrege(r.chemin) : r.revue ?? undefined, poids: r.epingle ? 58 : 55, cles: "dossiers récents historique rouvrir" }));
  // Accueil : les gestes de ses boutons « Ajouter des classeurs… » et « Essayer avec l'exemple », quand ils sont à l'écran.
  const tenter = (quoi: string, faire: () => void) => () => { try { faire(); } catch (e) { erreur(quoi)(e); } };
  if (session.ecran === "accueil" && ajoutDisponible()) commandes.push(action("ajouter-classeurs", "Ajouter des classeurs…", "televerser", tenter("Classeurs non ajoutés", ajouterDesClasseurs), { poids: 60, cles: "glisser déposer fichiers excel ajouter" }));
  if (session.ecran === "accueil" && exempleDisponible()) commandes.push(action("exemple", "Essayer avec l'exemple", "tableau", tenter("Exemple non ouvert", essayerAvecLExemple), { poids: 55, cles: "démonstration revue d'exemple découvrir" }));
  if (session.ecran === "accueil" && session.dossier) {
    commandes.push(action("actualiser", "Actualiser la liste des classeurs", "actualiser", () => parcours.actualiser().then(() => dire("Liste des classeurs actualisée.", { ton: "succes" }), erreur("Liste non actualisée")), { raccourci: "F5", poids: 80 }));
    commandes.push(action("dossier", "Changer de dossier", "dossier", () => void parcours.oublierDossier(), { poids: 70 }));
  }
  if (session.ecran === "montage") commandes.push(action("quitter-montage", "Annuler le montage", "fermer", () => void parcours.quitterMontage(), { poids: 50 }));
  if (session.ecran !== "revue" || !revue) return commandes;

  if (modifiable && session.enregistrement !== "propre") commandes.push(action("enregistrer", "Enregistrer la revue", "enregistrer", () => void actions.enregistrer(), { raccourci: "Ctrl+S", poids: 100, cles: "sauvegarder classeur" }));
  if (modifiable) commandes.push(action("actualiser-revue", "Actualiser la revue", "actualiser", () => void parcours.actualiserRevue().catch(erreur("Revue non actualisée")), { raccourci: "F5", poids: 70, cles: "relire classeurs onglet revue excel" }));
  commandes.push(action("presenter", "Présenter la revue", "presenter", () => actions.presenter(true), { poids: 90, cles: "présentation plein écran séance" }));
  if (modifiable && session.peutAnnuler) commandes.push(action("annuler", "Annuler la dernière modification", "annuler", actions.annuler, { raccourci: "Ctrl+Z", poids: 60 }));
  if (modifiable && session.peutRetablir) commandes.push(action("retablir", "Rétablir la modification annulée", "retablir", actions.retablir, { raccourci: "Ctrl+Y", poids: 55 }));
  commandes.push(vue === "tableau" ? action("synthese", "Afficher la synthèse", "tableauDeBord", () => actions.choisirVue("synthese"), { poids: 75, cles: "vue widgets page" }) : action("tableau", "Afficher le tableau", "tableau", () => actions.choisirVue("tableau"), { poids: 75, cles: "vue grille" }));
  commandes.push(action("epure", epure ? "Quitter le mode épuré" : "Passer en mode épuré", epure ? "quitterPleinEcran" : "pleinEcran", () => setEpure(!epure), { raccourci: "Ctrl+Maj+E", poids: 45, cles: "données seules plein écran masquer barre" }));
  if (vue === "tableau" && chargee) {
    const a = chargee.comparaison.affichage;
    const rang = ZOOMS.indexOf(a.zoom), ici = rang < 0 ? ZOOMS.indexOf(1) : rang;
    // Volet : ouvert par-dessus le tableau, ou ancré à côté (préférences lues par le volet).
    if (!voletAncre) commandes.push(action("volet", voletOuvert ? "Fermer le volet des écarts" : "Ouvrir le volet des écarts", "panneauGauche", () => setVoletOuvert(!voletOuvert), { raccourci: "V", poids: 45, cles: "liste des écarts rail" }));
    // Groupes du volet : seulement quand le volet est affiché.
    if (!epure && (voletAncre || voletOuvert)) for (const replier of [true, false]) commandes.push(action(replier ? "volet-replier" : "volet-deplier", replier ? "Tout replier les groupes du volet" : "Tout déplier les groupes du volet", replier ? "chevronHaut" : "chevronBas", () => { try { replierGroupes(replier); } catch (e) { erreur("Groupes du volet")(e); } }, { poids: 30, cles: "volet des écarts groupes replier déplier" }));
    commandes.push(action("volet-ancre", voletAncre ? "Détacher le volet du tableau" : "Ancrer le volet à côté du tableau", "epingle", () => { setVoletAncre(!voletAncre); if (!voletAncre) setVoletOuvert(true); }, { poids: 35, cles: "punaise volet des écarts" }));
    // Plan des lignes : un niveau par bouton 1, 2, 3 de la carte « Affichage » (1 : synthèse seule, le dernier : tout le détail).
    const niveaux = chargee.principale.lignes.reduce((m, l) => Math.max(m, l.niveau), 0);
    if (niveaux > 0) for (let n = 1; n <= niveaux + 1; n++) commandes.push(action(`niveau-${n}`, `Niveau de plan ${n}`, "lignes", () => afficherNiveau(n), { detail: n === 1 ? "Synthèse seule" : n === niveaux + 1 ? "Tout le détail" : undefined, poids: 25, cles: "plan groupes lignes replier déplier" }));
    commandes.push(action("reperes", reperes ? "Masquer les repères d'Excel" : "Afficher les repères d'Excel", "colonnes", () => setReperes(!reperes), { poids: 30, cles: "lettres colonnes numéros lignes affichage" }));
    if (modifiable && ici < ZOOMS.length - 1) commandes.push(action("zoom-plus", "Agrandir le zoom", "zoomPlus", () => affichage({ zoom: ZOOMS[ici + 1] }), { detail: `${Math.round(a.zoom * 100)} %`, poids: 25 }));
    if (modifiable && ici > 0) commandes.push(action("zoom-moins", "Réduire le zoom", "zoomMoins", () => affichage({ zoom: ZOOMS[ici - 1] }), { detail: `${Math.round(a.zoom * 100)} %`, poids: 25 }));
    if (modifiable && a.zoom !== 1) commandes.push(action("zoom-100", "Revenir au zoom de 100 %", "zoomPlus", () => affichage({ zoom: 1 }), { detail: `${Math.round(a.zoom * 100)} %`, poids: 25 }));
    if (modifiable) {
      const poses = a.filtresLignes ?? [];
      for (const f of FILTRES) commandes.push(action(`filtre-${f.filtre}`, poses.includes(f.filtre) ? `Retirer le filtre «\u00a0${f.nom}\u00a0»` : `Filtrer les ${f.nom.toLowerCase()}`, f.icone, () => filtrerLignes(poses.includes(f.filtre) ? poses.filter((x) => x !== f.filtre) : [...poses, f.filtre]), { raccourci: f.touche, poids: 50, cles: "filtres de lignes affichage écarts seulement" }));
      if (poses.length) commandes.push(action("filtre-aucun", "Toutes les lignes (retirer les filtres)", "filtre", () => filtrerLignes([]), { raccourci: "Maj+X", poids: 50, cles: "filtres de lignes effacer" }));
      const couleurs = a.couleursEcarts !== false;
      commandes.push(action("couleurs", couleurs ? "Masquer les couleurs des écarts" : "Afficher les couleurs des écarts", couleurs ? "oeilBarre" : "oeil", () => afficherCouleurs(!couleurs), { raccourci: "Maj+C", poids: 40, cles: "légende fonds vert rouge ambre affichage" }));
      commandes.push(action("vue-grille", a.fidele ? "Passer en vue lisible" : "Passer en vue fidèle à Excel", a.fidele ? "tableau" : "classeur", () => choisirVueGrille(a.fidele ? "lisible" : "fidele"), { raccourci: "Maj+V", poids: 40, cles: "fidèle lisible excel affichage" }));
      if (a.tri || Object.keys(a.filtres ?? {}).length || Object.keys(a.regles ?? {}).length) commandes.push(action("vue-tableur", "Effacer tri et filtres", "filtre", () => affichage({ tri: null, filtres: {}, regles: {} }), { poids: 30, cles: "trier filtrer affichage" }));
      if (a.groupes !== null) commandes.push(action("groupes", "Replier les groupes comme dans le classeur", "lignes", () => affichage({ groupes: null }), { poids: 25, cles: "plan niveaux groupes affichage" }));
      // Segments : un ajout par colonne qui n'en a pas, repli du bandeau quand il en porte.
      const segments = a.segments ?? [];
      for (const c of chargee.principale.colonnes.filter((x) => !x.masquee && !segments.some((s) => s.colonne === x.nom))) commandes.push(action(`segment-${c.nom}`, `Ajouter un segment pour « ${c.nom} »`, "tableauDeBord", () => affichage({ segments: [...segments, { colonne: c.nom }], segmentsReplies: false }), { poids: 20, cles: "segment segments filtre bandeau" }));
      if (segments.length) commandes.push(action("segments-repli", a.segmentsReplies ? "Déplier les segments" : "Replier les segments", a.segmentsReplies ? "chevronBas" : "chevronHaut", () => affichage({ segmentsReplies: !a.segmentsReplies }), { poids: 30, cles: "segments bandeau segment" }));
    }
  }
  // Statut de l'écart visé : coche « Accepter » et drapeau « à suivre », les mêmes gestes que la carte et le volet.
  // Cellule active de la grille d'abord (cellule en écart), à défaut l'écart visé.
  const active = modifiable && vue === "tableau" ? celluleActive() : null;
  const ancreActive = active && chargee && active.comparaison === chargee.comparaison.id ? ancreVisee(chargee, active.version, { cle: active.cle, colonne: active.colonne }) : null;
  const ancre = ancreActive ?? (modifiable && vue === "tableau" && chargee && session.cible && session.version ? ancreVisee(chargee, session.version, session.cible) : null);
  if (ancre) {
    const courant = fil(revue, ancre.comparaison, ancre.cle, ancre.colonne).find((c) => c.periode === revue.principal.id && c.version === ancre.version);
    const quoi = ancreActive ? "l'écart de la cellule active" : "l'écart visé", de = ancreActive ? "de la cellule active" : "de l'écart visé";
    commandes.push(action("accepter", courant?.accepte ? `Lever l'acceptation ${de}` : `Accepter ${quoi} dans l'état`, STATUTS[1].icone, () => actions.accepter(ancre), { poids: 65, cles: "statut justifier justifié coche" }));
    commandes.push(action("suivre", courant?.suivi ? `Retirer le drapeau «\u00a0à suivre\u00a0» ${de}` : `Marquer ${quoi} à suivre`, SUIVI.icone, () => actions.marquerSuivi(ancre), { poids: 65, cles: "statut drapeau important surveiller" }));
  }
  // Un widget de chaque sorte, posé au centre de la page affichée ; depuis le tableau, la vue Synthèse s'ouvre d'abord.
  if (modifiable && revue.pages.length) for (const w of WIDGETS) commandes.push(action(`widget-${w.sorte}`, w.libelle, w.icone, () => { actions.choisirVue("synthese"); ajouterWidget(w.sorte); }, { poids: 35, cles: "widget synthèse page poser" }));
  if (modifiable) {
    commandes.push(action("ajouter-version", "Ajouter une version comparée", "versions", () => void parcours.commencerMontage({ mode: "version", principal: revue.principal.classeur, ancienne: null }), { poids: 40 }));
    commandes.push(action("ajouter-tableau", "Ajouter un tableau à la revue", "plus", () => void parcours.commencerMontage({ mode: "tableau", principal: revue.principal.classeur, ancienne: null }), { poids: 40, cles: "comparaison onglet" }));
  }
  for (const a of exports.filter((x) => x.disponible(session))) commandes.push({ id: `export:${a.id}`, section: "actions", libelle: a.libelle, detail: "Exporter", cles: "exporter export télécharger", icone: a.icone, poids: 40, executer: () => void a.executer() });
  if (vue === "tableau" && chargee) {
    if (modifiable) for (const o of OUTILS) commandes.push(action(`annotation-${o.sorte}`, o.libelle, o.icone, () => { actions.choisirVue("tableau"); annoter(o.sorte); }, { raccourci: o.touche, poids: 30, cles: "annotation annoter dessiner" }));
    commandes.push(action("annotations", annotationsVisibles ? "Masquer les annotations" : "Afficher les annotations", annotationsVisibles ? "oeilBarre" : "oeil", () => setAnnotationsVisibles(!annotationsVisibles), { poids: 25 }));
  }
  commandes.push(action("accueil", "Revenir à l'accueil", "accueil", actions.fermerRevue, { poids: 20, cles: "fermer la revue" }));

  for (const c of revue.comparaisons) {
    const version = session.version && c.parVersion[session.version] ? session.version : revue.versions.find((v) => c.parVersion[v.id])?.id;
    const bilan = version ? resultats[c.id]?.[version]?.bilan : undefined;
    commandes.push({ id: `tableau:${c.id}`, section: "tableaux", libelle: c.tableau, detail: c.id === session.comparaison ? "Affiché" : bilan ? `${bilan.significatifs} écarts significatifs` : undefined, icone: "tableau", executer: () => actions.afficher(c.id) });
  }
  if (chargee) {
    for (const v of chargee.versions) commandes.push({ id: `version:${v.ref.id}`, section: "versions", libelle: `Face à ${v.ref.libelle}`, detail: v.ref.id === session.version ? "Affichée" : v.ref.classeur, icone: "versions", executer: () => actions.choisirVersion(v.ref.id) });
    for (const c of chargee.principale.colonnes.filter((c) => !c.masquee)) commandes.push({ id: `colonne:${c.nom}`, section: "colonnes", libelle: `Réglages de «\u00a0${c.nom}\u00a0»`, detail: `Colonne ${c.lettre} · ${chargee.comparaison.tableau}`, cles: c.nom, icone: "colonnes", executer: () => { actions.choisirVue("tableau"); reglerColonne(c.nom); } });
  }
  commandes.push(...commandesEcarts(chargees, session.version, revue.commentaires, (comparaison, version, cle, colonne) => {
    actions.afficher(comparaison, version);
    actions.viser({ cle, colonne });
  }));
  return commandes;
}
