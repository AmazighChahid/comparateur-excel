// Modifications de la revue, pures : commentaire, retrait et remise d'une version ou d'une comparaison, ordre des versions, libellé proposé.
import type { Commentaire, Comparaison, Revue, Statut, VersionRef } from "../types";
import type { AncreCommentaire, SaisieCommentaire } from "./contrat";

export const nouvelId = (prefixe: string): string => `${prefixe}-${crypto.randomUUID().slice(0, 8)}`;

const MOIS = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];

/** Libellé proposé d'après le nom du fichier : « … 2026-09.xlsx » → « Septembre 2026 », « … V3.xlsx » → « V3 », sinon le nom sans extension. */
export function libelleDe(nom: string): string {
  const base = nom.replace(/\.(xlsx|xlsm|revue\.json)$/i, "");
  const mois = /(20\d\d)[-_ .](0[1-9]|1[0-2])(?!\d)/.exec(base);
  if (mois) return `${MOIS[Number(mois[2]) - 1]} ${mois[1]}`;
  const version = /\bv(\d+)\b/i.exec(base);
  return version ? `V${version[1]}` : base;
}

/** Commentaire courant de l'ancre pour sa version : le plus récent saisi sous le principal actuel. */
const actuelDe = (revue: Revue, commentaires: Commentaire[], a: AncreCommentaire): Commentaire | undefined => commentaires.filter((c) => c.comparaison === a.comparaison && c.cle === a.cle && c.colonne === a.colonne && c.version === a.version && c.periode === revue.principal.id).sort((x, y) => Date.parse(y.date) - Date.parse(x.date))[0];

/** Commentaire courant de chaque ancre pour sa version, créé ou remplacé (il garde son identifiant) ; toutes les saisies portent la même date. Justification automatique : justifié si le texte n'est pas vide ou si l'écart est accepté. `suivi` et `accepte` absents : ceux déjà posés. */
export function poserCommentaires(revue: Revue, saisies: SaisieCommentaire[], auteur: string, date: string): Revue {
  let commentaires = revue.commentaires;
  for (const saisie of saisies) {
    const version = saisie.version === null ? null : revue.versions.find((v) => v.id === saisie.version);
    if (version === undefined) throw new Error(`Commentaire : version « ${saisie.version} » absente de la revue « ${revue.titre} ».`);
    const actuel = actuelDe(revue, commentaires, saisie);
    const suivi = saisie.suivi ?? actuel?.suivi ?? false;
    const accepte = saisie.accepte ?? actuel?.accepte ?? false;
    const statut: Statut = accepte || saisie.texte.trim() ? "justifie" : "aJustifier";
    const commentaire: Commentaire = { ...saisie, statut, suivi, accepte, id: actuel?.id ?? nouvelId("m"), periode: revue.principal.id, libellePrincipal: revue.principal.libelle, libelleVersion: version?.libelle ?? null, auteur, date };
    commentaires = actuel ? commentaires.map((c) => (c === actuel ? commentaire : c)) : [...commentaires, commentaire];
  }
  return saisies.length ? { ...revue, commentaires } : revue;
}

/** Saisie qui bascule la coche « Accepter » ou le drapeau « à suivre » de l'ancre, texte et cause gardés. */
export function bascule(revue: Revue, ancre: AncreCommentaire, champ: "accepte" | "suivi"): SaisieCommentaire {
  const actuel = actuelDe(revue, revue.commentaires, ancre);
  const saisie = { ...ancre, texte: actuel?.texte ?? "", cause: actuel?.cause ?? null };
  return champ === "accepte" ? { ...saisie, accepte: !(actuel?.accepte ?? false) } : { ...saisie, suivi: !(actuel?.suivi ?? false) };
}

/** Remet un élément à son rang d'origine, s'il n'y est pas déjà. */
const remettre = <T extends { id: string }>(liste: T[], element: T, rang: number): T[] => (liste.some((e) => e.id === element.id) ? liste : [...liste.slice(0, rang), element, ...liste.slice(rang)]);

export function retraitCommentaire(revue: Revue, id: string): { revue: Revue; remise: (r: Revue) => Revue } {
  const rang = revue.commentaires.findIndex((c) => c.id === id);
  if (rang < 0) throw new Error(`Commentaire «\u00a0${id}\u00a0» absent de la revue «\u00a0${revue.titre}\u00a0».`);
  const commentaire = revue.commentaires[rang];
  return { revue: { ...revue, commentaires: revue.commentaires.filter((c) => c.id !== id) }, remise: (r) => ({ ...r, commentaires: remettre(r.commentaires, commentaire, rang) }) };
}

/** Retire une version comparée et ses tableaux dans chaque comparaison ; ses commentaires restent (historique). */
export function retraitVersion(revue: Revue, id: string): { revue: Revue; remise: (r: Revue) => Revue } {
  const rang = revue.versions.findIndex((v) => v.id === id);
  if (rang < 0) throw new Error(`Version «\u00a0${id}\u00a0» absente de la revue «\u00a0${revue.titre}\u00a0».`);
  const version = revue.versions[rang];
  const liens = Object.fromEntries(revue.comparaisons.map((c) => [c.id, c.parVersion[id]]));
  const sans = (c: Comparaison): Comparaison => ({ ...c, parVersion: Object.fromEntries(Object.entries(c.parVersion).filter(([v]) => v !== id)) });
  const avec = (c: Comparaison): Comparaison => (liens[c.id] ? { ...c, parVersion: { ...c.parVersion, [id]: liens[c.id] } } : c);
  return { revue: { ...revue, versions: revue.versions.filter((v) => v.id !== id), comparaisons: revue.comparaisons.map(sans) }, remise: (r) => ({ ...r, versions: remettre(r.versions, version, rang), comparaisons: r.comparaisons.map(avec) }) };
}

export function retraitComparaison(revue: Revue, id: string): { revue: Revue; remise: (r: Revue) => Revue } {
  const rang = revue.comparaisons.findIndex((c) => c.id === id);
  if (rang < 0) throw new Error(`Comparaison «\u00a0${id}\u00a0» absente de la revue «\u00a0${revue.titre}\u00a0».`);
  const comparaison = revue.comparaisons[rang];
  return { revue: { ...revue, comparaisons: revue.comparaisons.filter((c) => c.id !== id) }, remise: (r) => ({ ...r, comparaisons: remettre(r.comparaisons, comparaison, rang) }) };
}

/** Avance (−1) ou recule (+1) une version comparée dans l'ordre de la revue. */
export function deplacerVersion(revue: Revue, id: string, sens: -1 | 1): Revue {
  const rang = revue.versions.findIndex((v) => v.id === id);
  const cible = rang + sens;
  if (rang < 0 || cible < 0 || cible >= revue.versions.length) return revue;
  const versions = [...revue.versions];
  [versions[rang], versions[cible]] = [versions[cible], versions[rang]];
  return { ...revue, versions };
}

/** Relibelle la version principale ou une version comparée ; le titre resté au libellé du principal le suit. */
export function relibeller(revue: Revue, id: string, libelle: string): Revue {
  const renommer = (v: VersionRef) => (v.id === id ? { ...v, libelle } : v);
  const titre = id === revue.principal.id && revue.titre === revue.principal.libelle ? libelle : revue.titre;
  return { ...revue, titre, principal: renommer(revue.principal), versions: revue.versions.map(renommer) };
}
