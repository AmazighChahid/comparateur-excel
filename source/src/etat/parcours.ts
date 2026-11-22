// Parcours de la session, hors du contrat des lots d'écran : dossier, classeurs ouverts, ouverture d'une revue, montage, enregistrement, retraits avec « Annuler ».
import { ajoutsRetenus, dossierAvecAjouts, dossierRetenu, ecrireRecents, entreeRecente, epinglerRecent, garderCopie, lireRecents, marquerIntrouvable, noterRecent, noterRevueRecente, ordonner, retenirAjouts, retenirDossier, retirerRecent, rouvrirRecent, trierAjouts, type ClasseurAjoute, type DossierRecent, type TriAjouts } from "../fichiers";
import { ouvrirClasseur } from "../lecture";
import type { ClasseurOuvert, Dossier, Revue, TableauLu } from "../types";
import { transitionDeVue, type Dire } from "../ui";
import { bilanActualisation, classeursChanges, empreintesDe, relireTableaux, type BilanActualisation } from "./actualisation";
import { comparaisonsChargees } from "./calcul";
import { recaler, type DemandeMontage, type Interne } from "./interne";
import { retraitComparaison, retraitVersion } from "./operations";
import { lireTableauxDeRevue, retrouverVersions, type Suivi } from "./ouverture";
import { revueDuClasseur } from "./revues";
import { creerSauvegarde } from "./sauvegarde";
import { reprendreRevueExcel } from "../revue";

export interface Outils {
  lire(): Interne;
  poser(maj: (e: Interne) => Interne): void;
  dire: Dire;
  modifierRevue(maj: (revue: Revue) => Revue): void;
  /** Garde le brouillon tout de suite (ou dans 800 ms si `differe`) ; `annuler` retire celui qui attend. */
  brouillon(quand: "differe" | "maintenant" | "annuler"): void;
}

const texteDe = (e: unknown) => (e instanceof Error ? e.message : String(e));
// Laisse le navigateur peindre l'étape annoncée avant le calcul suivant, qui bloque la page.
const peindre = () => new Promise<void>((fin) => requestAnimationFrame(() => setTimeout(fin, 0)));

export function creerParcours(outils: Outils) {
  const { lire, poser, dire, modifierRevue, brouillon } = outils;
  const classeurs = new Map<string, Promise<ClasseurOuvert>>();

  const dossierCourant = (): Dossier => {
    const dossier = lire().dossier;
    if (!dossier) throw new Error("Aucun dossier ouvert\u00a0: choisissez d'abord le dossier des classeurs.");
    return dossier;
  };

  /** Classeur du dossier, ouvert une fois par session ; un échec n'est pas gardé. */
  const lireClasseur = (nom: string): Promise<ClasseurOuvert> => {
    let promesse = classeurs.get(nom);
    if (!promesse) {
      const dossier = dossierCourant();
      promesse = dossier.lire(nom).then((octets) => ouvrirClasseur(nom, octets));
      classeurs.set(nom, promesse);
      promesse.catch(() => classeurs.delete(nom));
    }
    return promesse;
  };

  const suivi = (titre: string): Suivi => ({
    etape: async (etape, part) => {
      poser((e) => ({ ...e, chargement: { titre, etape, part } }));
      await peindre();
    },
    introuvable: (version) => new Promise((repondre) => poser((e) => ({ ...e, question: { sorte: "introuvable", version, repondre: (nom) => { poser((x) => ({ ...x, question: null })); repondre(nom); } } }))),
  });

  /** Dossiers récents posés dans l'état et retenus dans le navigateur. */
  const garderRecents = (liste: DossierRecent[]) => {
    poser((e) => ({ ...e, recents: liste }));
    ecrireRecents(liste).catch((raison: unknown) => dire(`Dossiers récents non retenus\u00a0: ${texteDe(raison)}`, { ton: "avertissement" }));
  };
  lireRecents().then((liste) => poser((e) => ({ ...e, recents: ordonner(liste) })), (raison: unknown) => dire(`Dossiers récents illisibles\u00a0: ${texteDe(raison)}`, { ton: "avertissement" }));

  /** Dossier affiché : le dossier ouvert et les classeurs ajoutés, fusionnés ; liste relue ; noté en tête des dossiers récents, sauf `recent` faux (démonstration). */
  const afficherDossier = async (base: Dossier | null, ajoutes: ClasseurAjoute[], recent = true) => {
    const dossier = ajoutes.length ? dossierAvecAjouts(base, ajoutes, garderCopie) : base;
    const entrees = dossier ? await dossier.lister() : [];
    classeurs.clear();
    const entree = recent ? entreeRecente(base, ajoutes) : null;
    poser((e) => ({ ...e, base, ajoutes, dossier, entrees, incident: null, recent: entree?.id ?? null }));
    if (entree) garderRecents(noterRecent(lire().recents ?? [], entree, new Date().toISOString()));
  };

  /** Titre de la revue ouverte, noté sur le dossier récent courant. */
  const noterRevue = (titre: string) => {
    const id = lire().recent;
    if (id) garderRecents(noterRevueRecente(lire().recents ?? [], id, titre));
  };

  /** Rouvre un dossier récent tel qu'il a été ouvert ; des classeurs ajoutés sans poignée sont à rajouter ; un dossier qui ne se lit plus est marqué introuvable, sans quitter la liste. */
  const rouvrirDossierRecent = async (id: string) => {
    const r = (lire().recents ?? []).find((x) => x.id === id);
    if (!r) return;
    const aRajouter = (manquants: { nom: string; raison: string }[]) => dire(`Classeurs à rajouter\u00a0: ${manquants.map((m) => `«\u00a0${m.nom}\u00a0» (${m.raison})`).join(", ")}. Déposez-les de nouveau sur la page, ou passez par «\u00a0Ajouter des classeurs…\u00a0».`, { ton: "avertissement", duree: null });
    try {
      const { base, ajoutes, manquants } = await rouvrirRecent(r);
      if (!base && !ajoutes.length) return void aRajouter(manquants);
      await afficherDossier(base, ajoutes);
      if (base) retenirDossier(base).catch((raison: unknown) => dire(`Dossier non retenu pour la prochaine fois\u00a0: ${texteDe(raison)}`, { ton: "avertissement" }));
      if (manquants.length) aRajouter(manquants);
    } catch (e) {
      garderRecents(marquerIntrouvable(lire().recents ?? [], id, true));
      dire(`Dossier «\u00a0${r.libelle}\u00a0» introuvable\u00a0: ${texteDe(e)}`, { ton: "erreur" });
    }
  };

  const epinglerDossierRecent = (id: string, epingle: boolean) => garderRecents(epinglerRecent(lire().recents ?? [], id, epingle));

  /** Dossier retiré de la liste des récents (rien n'est touché sur le disque), avec « Annuler » dans le message. */
  const retirerDossierRecent = (id: string) => {
    const libelle = (lire().recents ?? []).find((r) => r.id === id)?.libelle;
    const { liste, remise } = retirerRecent(lire().recents ?? [], id);
    garderRecents(liste);
    dire(`«\u00a0${libelle}\u00a0» retiré des dossiers récents.`, { action: { libelle: "Annuler", executer: () => garderRecents(remise(lire().recents ?? [])) } });
  };

  /** Dossier ouvert : liste lue, dossier retenu pour la session suivante (sauf fichiers déposés). Les classeurs ajoutés au dossier quitté restent avec lui dans les dossiers récents. */
  const definirDossier = async (dossier: Dossier) => {
    await afficherDossier(dossier, []);
    retenirDossier(dossier).catch((raison: unknown) => dire(`Dossier non retenu pour la prochaine fois\u00a0: ${texteDe(raison)}`, { ton: "avertissement" }));
  };

  /** Classeurs ajoutés à la liste affichée : les autres fichiers sont refusés, un doublon n'est pas repris ; ceux qui ont une poignée sont retenus pour la session suivante. */
  const ajouterClasseurs = async (recus: ClasseurAjoute[]): Promise<TriAjouts> => {
    const { base, ajoutes = [], entrees } = lire();
    const tri = trierAjouts(recus, entrees);
    if (tri.pris.length) {
      const tous = [...ajoutes, ...tri.pris];
      await afficherDossier(base ?? null, tous);
      retenirAjouts(tous).catch((raison: unknown) => dire(`Classeurs ajoutés non retenus pour la prochaine fois\u00a0: ${texteDe(raison)}`, { ton: "avertissement" }));
    }
    return tri;
  };

  /** Classeur ajouté retiré de la liste, avec « Annuler » dans le message. */
  const retirerAjout = async (nom: string) => {
    const { base, ajoutes = [] } = lire();
    const retire = ajoutes.find((a) => a.nom === nom);
    if (!retire) return;
    const reste = ajoutes.filter((a) => a !== retire);
    await afficherDossier(base ?? null, reste);
    retenirAjouts(reste).catch(() => undefined);
    dire(`«\u00a0${nom}\u00a0» retiré de la liste.`, { action: { libelle: "Annuler", executer: () => void ajouterClasseurs([retire]) } });
  };

  /** Classeurs ajoutés à la session précédente, repris d'un clic (le navigateur redemande l'accès à chacun). */
  const reprendreAjouts = async (): Promise<TriAjouts | null> => {
    const poignees = await ajoutsRetenus();
    if (!poignees.length) return null;
    const recus: ClasseurAjoute[] = [];
    for (const poignee of poignees) {
      if (poignee.requestPermission && (await poignee.requestPermission({ mode: "read" })) !== "granted") continue;
      const fichier = await poignee.getFile();
      recus.push({ nom: fichier.name, taille: fichier.size, modifie: fichier.lastModified, origine: null, fichier: null, poignee });
    }
    return ajouterClasseurs(recus);
  };

  /** « Changer de dossier » : retour à la saisie d'un dossier ; celui qu'on quitte (avec ses classeurs ajoutés) reste proposé en un clic et dans les dossiers récents. */
  const oublierDossier = () => {
    classeurs.clear();
    poser((e) => ({ ...e, dossier: null, base: null, ajoutes: [], recent: null, entrees: [], incident: null, precedent: e.base ?? e.dossier }));
  };

  // Le dossier retenu ne se rouvre tout seul qu'au lancement de l'application, pas à chaque retour sur la saisie d'un dossier.
  let lance = false;
  const dossierDeLancement = async (): Promise<Dossier | null> => {
    if (lance) return null;
    lance = true;
    return dossierRetenu();
  };

  const actualiser = async () => {
    const entrees = await dossierCourant().lister();
    classeurs.clear();
    poser((e) => ({ ...e, entrees }));
  };

  /** Ouvre une revue : versions retrouvées dans le dossier, tableaux lus, comparaisons calculées, puis l'écran de revue. `depuisBrouillon` : la revue reste à enregistrer. */
  const ouvrirRevue = async (revue: Revue, depuisBrouillon: boolean) => {
    await transitionDeVue(() => poser((e) => ({ ...e, ecran: "revue", revue: null, tableaux: {}, montage: null, incident: null, question: null, chargement: { titre: revue.titre, etape: "Lecture du dossier…", part: 0 } })));
    const s = suivi(revue.titre);
    try {
      const entrees = await dossierCourant().lister();
      poser((e) => ({ ...e, entrees }));
      const retrouvee = await retrouverVersions(revue, entrees, s);
      const tableaux = await lireTableauxDeRevue(retrouvee, lireClasseur, s);
      const lus = (await lireClasseur(retrouvee.principal.classeur)).octets;
      // Saisies faites dans l'onglet Revue d'Excel depuis la dernière écriture de l'outil : reprises à l'ouverture, la revue reste à enregistrer.
      const reprise = reprendreExcel(lus, retrouvee);
      const ouverte = reprise.changements.length ? reprise.revue : retrouvee;
      const aEnregistrer = depuisBrouillon || ouverte !== revue;
      poser((e) => recaler({ ...e, revue: ouverte, tableaux, lus, chargement: null, passe: [], futur: [], vue: "tableau", cible: null, presentation: false, lectureSeule: false, refus: null, enregistrement: aEnregistrer ? "brouillon" : "propre" }));
      if (aEnregistrer) brouillon("maintenant");
      poser((e) => ({ ...e, empreintes: empreintesDe(ouverte, entrees), aActualiser: [] }));
      if (reprise.changements.length) dire(`Onglet Revue d'Excel relu\u00a0: ${reprise.changements.join(" ")}${ouverte !== retrouvee ? " La revue reprise est à enregistrer." : ""}`, { ton: "info", duree: null });
      noterRevue(ouverte.titre);
    } catch (e) {
      poser((x) => ({ ...x, chargement: null, question: null, incident: { ou: "ouverture", titre: `Revue «\u00a0${revue.titre}\u00a0» non ouverte`, message: "Un classeur ou un tableau de la revue ne se lit pas.", detail: texteDe(e) } }));
    }
  };

  /** « Essayer avec l'exemple » : dossier de démonstration ouvert sans être retenu, puis la revue du plus récent de ses classeurs qui en porte une. */
  const ouvrirDemonstration = async (dossier: Dossier) => {
    await afficherDossier(dossier, [], false);
    const { entrees } = lire();
    const noms = entrees.map((e) => e.nom).filter((nom) => /\.(xlsx|xlsm)$/i.test(nom)).sort((a, b) => b.localeCompare(a));
    for (const nom of noms) {
      const trouvee = await revueDuClasseur(nom, (await lireClasseur(nom)).octets, entrees, dossier.lire);
      if (trouvee) return ouvrirRevue(trouvee.revue, false);
    }
    throw new Error(`Aucun classeur de «\u00a0${dossier.libelle}\u00a0» ne porte de revue.`);
  };

  /** Saisies de l'onglet Revue d'Excel reprises dans la revue ; une lecture impossible est dite et la revue reste telle quelle. */
  const reprendreExcel = (octets: Uint8Array, revue: Revue): { revue: Revue; changements: string[] } => {
    try {
      return reprendreRevueExcel(octets, revue);
    } catch (e) {
      dire(`Onglet Revue d'Excel non relu\u00a0: ${texteDe(e)}`, { ton: "avertissement" });
      return { revue, changements: [] };
    }
  };

  const libelleDuClasseur = (revue: Revue, nom: string) => (revue.principal.classeur === nom ? revue.principal.libelle : revue.versions.find((v) => v.classeur === nom)?.libelle ?? nom);
  const compte = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;

  /** Classeurs de la revue changés sur le disque depuis leur lecture (retour dans l'application) : rien n'est relu, l'indice du bouton Actualiser est posé. */
  const verifierClasseurs = async () => {
    const { revue, dossier, empreintes, ecran, lectureSeule, actualisation } = lire();
    if (!revue || !dossier || !empreintes || ecran !== "revue" || lectureSeule || actualisation) return;
    try {
      const { changes } = classeursChanges(revue, empreintes, await dossier.lister());
      poser((e) => ({ ...e, aActualiser: changes }));
    } catch (e) {
      dire(`Classeurs de la revue non vérifiés\u00a0: ${texteDe(e)}`, { ton: "avertissement" });
    }
  };

  /** Actualiser : relit les classeurs de la revue changés sur le disque (taille ou date), relit leurs tableaux, recalcule les comparaisons ; la revue elle-même est gardée. Rend les cellules dont l'écart a changé. */
  const actualiserRevue = async (): Promise<BilanActualisation["cellules"]> => {
    const { revue, dossier, empreintes = {}, tableaux, actualisation } = lire();
    if (!revue || !dossier || actualisation) return [];
    poser((e) => ({ ...e, actualisation: true }));
    try {
      const entrees = await dossier.lister();
      const { changes, absents } = classeursChanges(revue, empreintes, entrees);
      for (const nom of absents) dire(`«\u00a0${nom}\u00a0» n'est plus dans le dossier\u00a0: sa dernière lecture est gardée.`, { ton: "avertissement", duree: null });
      const ouverts: Record<string, ClasseurOuvert> = {};
      for (const nom of changes) {
        classeurs.delete(nom);
        try {
          ouverts[nom] = await lireClasseur(nom);
        } catch (e) {
          dire(`«\u00a0${nom}\u00a0» non relu (${texteDe(e)})\u00a0: sa dernière lecture est gardée.`, { ton: "erreur", duree: null });
        }
      }
      const relus = Object.keys(ouverts);
      if (!relus.length) {
        poser((e) => ({ ...e, entrees, aActualiser: [] }));
        if (!changes.length && !absents.length) dire("Aucun changement\u00a0: les classeurs de la revue n'ont pas bougé sur le disque.", { ton: "info" });
        return [];
      }
      const nouveaux = relireTableaux(revue, tableaux, ouverts);
      // Saisies faites dans l'onglet Revue d'Excel : reprises dans la revue par une modification annulable (Ctrl+Z les défait).
      const principalRelu = ouverts[revue.principal.classeur];
      const enCours = lire().revue ?? revue;
      const reprise = principalRelu ? reprendreExcel(principalRelu.octets, enCours) : undefined;
      if (reprise?.changements.length) modifierRevue(() => reprise.revue);
      const bilan = bilanActualisation(revue, comparaisonsChargees(revue, tableaux), comparaisonsChargees(revue, nouveaux));
      const principal = ouverts[revue.principal.classeur];
      const neuves = empreintesDe(revue, entrees);
      poser((e) => ({ ...e, entrees, tableaux: nouveaux, lus: principal ? principal.octets : e.lus, empreintes: { ...e.empreintes, ...Object.fromEntries(relus.flatMap((nom) => (neuves[nom] ? [[nom, neuves[nom]]] : []))) }, aActualiser: [] }));
      const parts = [bilan.cellules.length ? `${compte(bilan.cellules.length, "cellule")} en écart changée${bilan.cellules.length > 1 ? "s" : ""}` : "", bilan.lignes ? `${compte(bilan.lignes, "ligne")} ajoutée${bilan.lignes > 1 ? "s" : ""} ou supprimée${bilan.lignes > 1 ? "s" : ""}` : ""].filter(Boolean);
      dire(`${relus.map((nom) => libelleDuClasseur(revue, nom)).join(", ")} relu\u00a0: ${parts.length ? parts.join(", ") : "aucun changement dans les écarts"}.`, { ton: parts.length ? "succes" : "info" });
      if (reprise?.changements.length) dire(`Onglet Revue d'Excel relu\u00a0: ${reprise.changements.join(" ")}${reprise.revue !== enCours ? " Ctrl+Z défait la reprise." : ""}`, { ton: "info", duree: null });
      if (bilan.sansEcart) dire(`${compte(bilan.sansEcart, "commentaire")} sans écart désormais\u00a0: ${bilan.sansEcart > 1 ? "ils restent" : "il reste"} dans la revue.`, { ton: "info", duree: null });
      return bilan.cellules;
    } catch (e) {
      dire(`Actualisation impossible\u00a0: ${texteDe(e)}`, { ton: "erreur", duree: null });
      return [];
    } finally {
      poser((e) => ({ ...e, actualisation: false }));
    }
  };

  const commencerMontage = (demande: DemandeMontage) => transitionDeVue(() => poser((e) => ({ ...e, ecran: "montage", montage: demande, incident: null, presentation: false, palette: false })));

  /** Montage confirmé : nouvelle revue (pile d'annulation neuve) ou revue complétée (modification annulable), puis la comparaison voulue à l'écran. */
  const terminerMontage = (revue: Revue, tableaux: Record<string, TableauLu>, lus: Uint8Array | null, comparaison: string, version: string | null) => {
    const neuve = lire().montage?.mode === "nouvelle" || lire().montage?.mode === "suivante";
    void transitionDeVue(() => {
      if (neuve) {
        poser((e) => ({ ...e, revue, tableaux, lus, passe: [], futur: [], enregistrement: "brouillon", refus: null, lectureSeule: false }));
        brouillon("maintenant");
      } else {
        poser((e) => ({ ...e, tableaux: { ...e.tableaux, ...tableaux } }));
        modifierRevue(() => revue);
      }
      poser((e) => recaler({ ...e, ecran: "revue", montage: null, vue: "tableau", cible: null, comparaison, version, empreintes: { ...e.empreintes, ...empreintesDe(revue, e.entrees) }, aActualiser: [] }));
    });
    noterRevue(revue.titre);
  };

  const quitterMontage = () => transitionDeVue(() => poser((e) => ({ ...e, ecran: e.revue ? "revue" : "accueil", montage: null })), "arriere");

  const retirerVersion = (id: string) => {
    const revue = lire().revue;
    if (!revue) return;
    const { revue: sans, remise } = retraitVersion(revue, id);
    const libelle = revue.versions.find((v) => v.id === id)?.libelle;
    modifierRevue(() => sans);
    dire(`Version «\u00a0${libelle}\u00a0» retirée de la revue.`, { action: { libelle: "Annuler", executer: () => modifierRevue(remise) } });
  };

  const retirerComparaison = (id: string) => {
    const revue = lire().revue;
    if (!revue) return;
    const { revue: sans, remise } = retraitComparaison(revue, id);
    const tableau = revue.comparaisons.find((c) => c.id === id)?.tableau;
    modifierRevue(() => sans);
    dire(`Comparaison de «\u00a0${tableau}\u00a0» retirée.`, { action: { libelle: "Annuler", executer: () => modifierRevue(remise) } });
  };

  /** Retour à l'accueil : la revue quitte la mémoire de la page, son brouillon reste dans le navigateur. */
  const quitterRevue = () => transitionDeVue(() => poser((e) => ({ ...e, ecran: "accueil", revue: null, tableaux: {}, lus: null, passe: [], futur: [], presentation: false, palette: false, cible: null, incident: null, enregistrement: "propre", refus: null })), "arriere");

  // Le refus reste sur le bouton Enregistrer, motif compris, une fois l'encart fermé.
  const fermerIncident = () => poser((e) => ({ ...e, incident: null }));

  /** Garde le brouillon sur-le-champ (limite d'erreur, fermeture de la page). */
  const garderBrouillon = () => brouillon("maintenant");

  return { lireClasseur, actualiserRevue, verifierClasseurs, definirDossier, rouvrirDossierRecent, epinglerDossierRecent, retirerDossierRecent, ajouterClasseurs, retirerAjout, reprendreAjouts, ouvrirDemonstration, oublierDossier, dossierDeLancement, actualiser, ouvrirRevue, commencerMontage, terminerMontage, quitterMontage, retirerVersion, retirerComparaison, quitterRevue, fermerIncident, garderBrouillon, ...creerSauvegarde(outils, { classeurs, dossierCourant }) };
}

export type FonctionsParcours = ReturnType<typeof creerParcours>;
