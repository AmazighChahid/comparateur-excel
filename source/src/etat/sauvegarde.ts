// Enregistrement de la revue et ses replis : écriture dans le classeur principal, classeur complété ou revue JSON fabriqués au clic depuis la revue courante.
import { autoriserEcriture, effacerBrouillon, telecharger } from "../fichiers";
import { lireTableau, ouvrirClasseur } from "../lecture";
import { ecrireRevue, lignesDeRevue, versJson } from "../revue";
import type { ClasseurOuvert, Dossier, Revue } from "../types";
import { comparaisonsChargees, resultatsDe } from "./calcul";
import { cleTableau } from "./contrat";
import { enregistrerRevue, nomJson } from "./enregistrement";
import type { Interne } from "./interne";
import { empreintesDe } from "./actualisation";
import type { Outils } from "./parcours";

const TYPES = { xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", xlsm: "application/vnd.ms-excel.sheet.macroEnabled.12" };
const texteDe = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Date d'enregistrement posée sur la revue et sur toute la pile d'annulation : Ctrl+Z après un enregistrement ne rend pas une revue datée d'avant. */
const dater = (e: Interne, date: string): Interne => ({ ...e, revue: e.revue && { ...e.revue, enregistree: date }, passe: e.passe.map((r) => ({ ...r, enregistree: date })), futur: e.futur.map((r) => ({ ...r, enregistree: date })) });

export interface Acces { classeurs: Map<string, Promise<ClasseurOuvert>>; dossierCourant(): Dossier }

export function creerSauvegarde({ lire, poser, dire, brouillon }: Outils, { classeurs, dossierCourant }: Acces) {
  /** Classeur ouvert remplacé par ses nouveaux octets : l'accueil et la réouverture lisent l'état écrit. */
  const remplacerClasseur = (nom: string, octets: Uint8Array) => {
    const promesse = ouvrirClasseur(nom, octets);
    classeurs.set(nom, promesse);
    promesse.catch(() => classeurs.delete(nom));
    return promesse;
  };

  /** Classeur principal modifié depuis sa lecture : tableaux de la revue relus dans ses nouveaux octets. */
  const relire = async (octets: Uint8Array) => {
    const { revue, tableaux } = lire();
    if (!revue) throw new Error("Aucune revue ouverte.");
    const nom = revue.principal.classeur;
    const classeur = await remplacerClasseur(nom, octets);
    const relus = { ...tableaux, ...Object.fromEntries(revue.comparaisons.map((c) => [cleTableau(nom, c.tableau), lireTableau(classeur, c.tableau)])) };
    poser((e) => ({ ...e, tableaux: relus, lus: octets }));
    dire(`«\u00a0${nom}\u00a0» a changé depuis sa lecture\u00a0: ses tableaux sont relus et les écarts recalculés.`, { ton: "info" });
    return resultatsDe(comparaisonsChargees(revue, relus));
  };

  const confirmer = (retouches: string[]) => new Promise<boolean>((repondre) => poser((e) => ({ ...e, question: { sorte: "retouches", retouches, repondre: (accord) => { poser((x) => ({ ...x, question: null })); repondre(accord); } } })));

  // Liste relue après une écriture : les classeurs de la revue écrits par l'outil reprennent leur empreinte (pas d'indice « à actualiser » pour notre propre écriture).
  const actualiserListe = (dossier: Dossier) => dossier.lister().then((entrees) => poser((e) => ({ ...e, entrees, empreintes: e.revue ? { ...e.empreintes, ...empreintesDe(e.revue, entrees) } : e.empreintes })), (raison: unknown) => dire(`Liste des classeurs non actualisée\u00a0: ${texteDe(raison)}`, { ton: "avertissement" }));

  const enregistrer = async () => {
    const { revue, dossier, lus, tableaux, lectureSeule, enregistrement } = lire();
    if (!revue) return;
    if (lectureSeule) return void dire("Page figée\u00a0: la revue se lit, elle ne s'enregistre pas.", { ton: "info" });
    if (!dossier || !lus) return void dire("Enregistrement impossible\u00a0: la revue n'est rattachée à aucun classeur lu dans le dossier.", { ton: "erreur" });
    if (enregistrement === "enCours") return void dire("Enregistrement déjà en cours.", { ton: "info" });
    if (enregistrement === "propre") return void dire("Rien à enregistrer\u00a0: la revue est déjà enregistrée.", { ton: "info" });
    poser((e) => ({ ...e, enregistrement: "enCours", incident: null }));
    const nom = revue.principal.classeur;
    try {
      const issue = await enregistrerRevue({ dossier, revue, lus, resultats: resultatsDe(comparaisonsChargees(revue, tableaux)), relire, confirmer });
      if (issue.statut === "ecrit" || issue.statut === "ecritJson") {
        const octets = issue.statut === "ecrit" ? issue.octets : null;
        const ou = issue.statut === "ecrit" ? nom : issue.fichier;
        if (octets) void remplacerClasseur(nom, octets);
        // Une modification faite pendant l'écriture n'est pas dans le fichier écrit : elle reste un brouillon.
        const inchangee = lire().revue === revue;
        poser((e) => ({ ...dater(e, issue.date), lus: octets ?? e.lus, refus: null, enregistrement: inchangee ? "propre" : "brouillon" }));
        if (inchangee) {
          brouillon("annuler");
          effacerBrouillon(nom).catch((raison: unknown) => dire(`Brouillon non effacé\u00a0: ${texteDe(raison)}`, { ton: "avertissement" }));
          dire(`Revue enregistrée dans «\u00a0${ou}\u00a0».`, { ton: "succes" });
        } else {
          brouillon("maintenant");
          dire(`Revue enregistrée dans «\u00a0${ou}\u00a0»\u00a0; les modifications faites pendant l'écriture restent à enregistrer.`, { ton: "avertissement" });
        }
        if (issue.statut === "ecritJson") dire(`«\u00a0${nom}\u00a0» ne peut pas recevoir la revue (${issue.motif}). Elle est enregistrée à côté, dans «\u00a0${issue.fichier}\u00a0», et se rouvre depuis la fiche du classeur.`, { ton: "info", duree: null });
        void actualiserListe(dossier);
      } else if (issue.statut === "sansDroit") {
        poser((e) => ({ ...dater(e, issue.date), enregistrement: "refuse", refus: "accès au dossier en lecture seule", incident: { ou: "enregistrement", titre: "Écriture non autorisée", message: `Accès au dossier en lecture seule\u00a0: l'outil ne peut pas écrire dans «\u00a0${nom}\u00a0». La revue reste en brouillon.`, replis: { octets: issue.octets, sansDroit: true } } }));
        brouillon("maintenant");
      } else if (issue.statut === "abandon") {
        poser((e) => ({ ...e, enregistrement: "brouillon" }));
        dire("Enregistrement abandonné\u00a0: la revue reste en brouillon.", { ton: "info" });
      } else {
        const { etape, message } = issue;
        const titres = { lecture: `Relecture de «\u00a0${nom}\u00a0» impossible`, preparation: `«\u00a0${nom}\u00a0» ne peut pas recevoir la revue`, ecriture: "Écriture refusée" };
        const messages = { lecture: "Le classeur principal ne se relit pas juste avant l'écriture. La revue reste en brouillon.", preparation: "La revue ne s'écrit pas dans ce classeur. Elle reste en brouillon\u00a0; enregistrez-la dans un fichier .revue.json.", ecriture: "Le classeur est sans doute ouvert dans Excel\u00a0: fermez-le, puis enregistrez de nouveau. La revue reste en brouillon." };
        poser((e) => ({ ...e, enregistrement: "refuse", refus: `${titres[etape]} (${message})`, incident: { ou: "enregistrement", titre: titres[etape], message: messages[etape], detail: message, replis: etape === "preparation" ? { octets: null, sansDroit: false } : undefined } }));
      }
    } catch (e) {
      poser((x) => ({ ...x, enregistrement: "refuse", refus: `enregistrement interrompu (${texteDe(e)})`, question: null, incident: { ou: "enregistrement", titre: "Enregistrement interrompu", message: "La revue reste en brouillon.", detail: texteDe(e) } }));
    }
  };

  /** Droit d'écriture accordé par le choix du dossier (clic de l'utilisateur), puis nouvel enregistrement. */
  const autoriser = async () => {
    try {
      const dossier = await autoriserEcriture(dossierCourant());
      poser((e) => ({ ...e, dossier, incident: null }));
      await enregistrer();
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
      poser((x) => ({ ...x, incident: { ou: "enregistrement", titre: "Écriture non autorisée", message: "Le dossier choisi ne convient pas.", detail: texteDe(e), replis: x.incident?.replis } }));
    }
  };

  /** Revue courante datée de maintenant, posée en mémoire et dans le brouillon : la revue remise à l'utilisateur et celle qu'il continue portent la même date. */
  const revueDatee = (): { revue: Revue; date: string } => {
    const revue = lire().revue;
    if (!revue) throw new Error("Aucune revue ouverte.");
    const date = new Date().toISOString();
    return { revue: { ...revue, enregistree: date }, date };
  };

  /** Classeur complété fabriqué au clic depuis la revue courante et le classeur relu dans le dossier. */
  const telechargerClasseur = async () => {
    try {
      const { revue, date } = revueDatee();
      const nom = revue.principal.classeur;
      const actuels = await dossierCourant().lire(nom);
      const octets = ecrireRevue(actuels, revue, lignesDeRevue(revue, resultatsDe(comparaisonsChargees(revue, lire().tableaux))));
      telecharger(nom, octets, nom.toLowerCase().endsWith(".xlsm") ? TYPES.xlsm : TYPES.xlsx);
      poser((e) => dater(e, date));
      brouillon("maintenant");
      dire(`Classeur complété téléchargé\u00a0: remplacez «\u00a0${nom}\u00a0» dans le dossier par ce fichier.`, { ton: "succes" });
    } catch (e) {
      dire(`Classeur complété non préparé\u00a0: ${texteDe(e)}`, { ton: "erreur" });
    }
  };

  /** Revue seule en JSON, fabriquée au clic depuis la revue courante. */
  const telechargerRevue = () => {
    try {
      const { revue, date } = revueDatee();
      telecharger(nomJson(revue.principal.classeur), versJson(revue), "application/json");
      poser((e) => dater(e, date));
      brouillon("maintenant");
      dire("Revue téléchargée en .revue.json\u00a0: posez-la dans le dossier des classeurs.", { ton: "succes" });
    } catch (e) {
      dire(`Revue non téléchargée\u00a0: ${texteDe(e)}`, { ton: "erreur" });
    }
  };

  return { enregistrer, autoriser, telechargerClasseur, telechargerRevue };
}
