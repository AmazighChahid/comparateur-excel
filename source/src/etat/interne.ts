// État interne de la session : ce que le contrat montre, plus la pile d'annulation, les tableaux lus, le chargement, les questions et incidents du parcours.
import type { ClasseurAjoute, DossierRecent } from "../fichiers";
import type { Dossier, Revue, TableauLu, VersionRef } from "../types";
import type { Empreintes } from "./actualisation";
import type { Session } from "./contrat";
import { instantaneDeLaPage } from "./instantane";

/** Question posée à l'utilisateur au milieu d'un traitement, qui attend sa réponse. */
export type Question = { sorte: "introuvable"; version: VersionRef; repondre(nom: string | null): void } | { sorte: "retouches"; retouches: string[]; repondre(accord: boolean): void };

/** Erreur montrée à l'écran où elle se produit ; elle y reste jusqu'à ce qu'on la ferme. `sansDroit` : écriture impossible, replis proposés. */
export interface Incident {
  ou: "accueil" | "ouverture" | "enregistrement";
  titre: string;
  message: string;
  detail?: string;
  /** Replis proposés, fabriqués au clic depuis la revue courante : classeur complété (`octets` : celui préparé à l'échec, null si le classeur ne peut pas recevoir la revue) et revue en JSON. */
  replis?: { octets: Uint8Array | null; sansDroit: boolean };
}

/** Montage demandé : nouvelle revue, tableau ajouté, version ajoutée ou version suivante (`ancienne` = revue reprise). */
export interface DemandeMontage { mode: "nouvelle" | "tableau" | "version" | "suivante"; principal: string; ancienne: Revue | null }

export interface Chargement { titre: string; etape: string; part: number }

export interface Interne extends Omit<Session, "auteur" | "peutAnnuler" | "peutRetablir"> {
  passe: Revue[];
  futur: Revue[];
  tableaux: Record<string, TableauLu>;
  /** Octets du classeur principal lus pour calculer les résultats. */
  lus: Uint8Array | null;
  chargement: Chargement | null;
  question: Question | null;
  incident: Incident | null;
  montage: DemandeMontage | null;
  /** Dossier quitté par « Changer de dossier » : proposé en un clic à l'accueil. */
  precedent?: Dossier | null;
  /** Motif du dernier refus d'enregistrement : il reste lisible sur le bouton tant qu'aucune écriture n'a réussi. */
  refus?: string | null;
  /** Dossier ouvert avant fusion avec les classeurs ajoutés ; `dossier` est la fusion des deux. */
  base?: Dossier | null;
  /** Classeurs ajoutés à la liste de l'accueil (glisser-déposer, choix de fichiers). */
  ajoutes?: ClasseurAjoute[];
  /** Taille et date des classeurs de la revue à leur lecture ; classeurs changés depuis (indice du bouton Actualiser) ; relecture en cours. */
  empreintes?: Empreintes;
  aActualiser?: string[];
  actualisation?: boolean;
  /** Dossiers récents de l'accueil, dans leur ordre d'affichage ; `recent` : identifiant de celui qui est ouvert (sa dernière revue y est notée). */
  recents?: DossierRecent[];
  recent?: string | null;
  /** Premier commentaire de la session sans auteur connu : le nom est demandé une fois. */
  auteurDemande?: boolean;
}

const VIDE: Interne = { dossier: null, entrees: [], revue: null, ecran: "accueil", vue: "tableau", presentation: false, comparaison: null, version: null, cible: null, enregistrement: "propre", lectureSeule: false, palette: false, passe: [], futur: [], tableaux: {}, lus: null, chargement: null, question: null, incident: null, montage: null };

/** Comparaison et version affichées gardées si elles existent encore, sinon les premières. */
export function recaler(e: Interne): Interne {
  const revue = e.revue;
  if (!revue) return { ...e, comparaison: null, version: null };
  const comparaison = revue.comparaisons.find((c) => c.id === e.comparaison) ?? revue.comparaisons[0];
  const versions = comparaison ? revue.versions.filter((v) => comparaison.parVersion[v.id]) : [];
  const version = versions.find((v) => v.id === e.version) ?? versions[0];
  return { ...e, comparaison: comparaison?.id ?? null, version: version?.id ?? null };
}

/** État de départ : page figée ouverte en lecture seule si la page porte un instantané, sinon l'accueil. */
export function etatDeDepart(): Interne {
  try {
    const figee = instantaneDeLaPage();
    if (!figee) return VIDE;
    return recaler({ ...VIDE, revue: figee.revue, tableaux: figee.tableaux, ecran: "revue", lectureSeule: true });
  } catch (e) {
    return { ...VIDE, incident: { ou: "accueil", titre: "Page figée illisible", message: "La revue embarquée dans cette page ne se lit pas.", detail: e instanceof Error ? e.message : String(e) } };
  }
}
