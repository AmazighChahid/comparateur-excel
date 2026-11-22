// Lignes lisibles de la revue (tableau `T_Revue`, exports) : écarts et lignes ajoutées ou supprimées avec leur commentaire courant, commentaires sans écart, commentaires antérieurs.
import type { Cause, Commentaire, Lecture, LigneRevue, Resultats, Revue, Statut } from "../types";
import { courant } from "./etat";

export const LIBELLES_CAUSE: Record<Cause, string> = { perimetre: "Périmètre", prix: "Prix", planning: "Planning", risque: "Risque", correction: "Correction", autre: "Autre" };
export const LIBELLES_STATUT: Record<Statut, string> = { aJustifier: "À justifier", justifie: "Justifié" };
/** Libellé d'une justification venue du clic « Accepter ». */
export const LIBELLE_ACCEPTE = "Justifié (accepté)";
export const LIBELLE_SUIVI = "À suivre";

/** Libellé du statut d'un commentaire : « Justifié (accepté) » quand la justification vient du clic. */
export const libelleStatut = (c: Pick<Commentaire, "statut" | "accepte">): string => (c.statut === "justifie" && c.accepte ? LIBELLE_ACCEPTE : LIBELLES_STATUT[c.statut]);
const LIBELLES_LECTURE: Record<Lecture, string> = { favorable: "Favorable", defavorable: "Défavorable", neutre: "Neutre" };
const NATURES: Record<LigneRevue["sorte"], string> = { ecart: "Écart", ajoutee: "Ligne ajoutée", supprimee: "Ligne supprimée", commentaire: "Commentaire", anterieur: "Commentaire antérieur" };

/** Champs tirés du commentaire ; sans commentaire, statut « À justifier », pas de drapeau. */
function suite(c: Commentaire | undefined) {
  const etat: Statut = c?.statut ?? "aJustifier";
  return { etat, cause: c?.cause ? LIBELLES_CAUSE[c.cause] : "", statut: c ? libelleStatut(c) : LIBELLES_STATUT.aJustifier, commentaire: c?.texte ?? "", auteur: c?.auteur ?? "", suivi: c?.suivi ?? false, date: c?.date ?? "" };
}

/** Ligne d'un commentaire sans écart : valeurs et libellés de versions tels qu'à la saisie ; un commentaire antérieur n'a pas de statut. */
function ligneCommentaire(tableau: string, c: Commentaire, sorte: "commentaire" | "anterieur"): LigneRevue {
  const ref = sorte === "anterieur" ? refDe(c.comparaison, c.version, c.cle, c.colonne, c.id) : refDe(c.comparaison, c.version, c.cle, c.colonne);
  const ligne: LigneRevue = { tableau, pivot: c.cle, colonne: c.colonne ?? "", principal: c.libellePrincipal, version: c.libelleVersion ?? "", sorte, nature: NATURES[sorte], avant: c.avant ?? "", apres: c.apres ?? "", ecart: c.ecart ?? "", delta: null, relatif: null, lecture: "", significatif: false, ...suite(c), ref };
  return sorte === "anterieur" ? { ...ligne, etat: null } : ligne;
}

const ancre = (version: string | null, cle: string, colonne: string | null) => JSON.stringify([version, cle, colonne]);

/** Réf. d'une ligne de `T_Revue` : comparaison, version comparée, clé, colonne ; un commentaire antérieur ajoute son identifiant. JSON : sans ambiguïté quel que soit le texte de la clé ou de la colonne. */
export const refDe = (comparaison: string, version: string | null, cle: string, colonne: string | null, anterieur?: string): string => JSON.stringify(anterieur === undefined ? [comparaison, version, cle, colonne] : [comparaison, version, cle, colonne, anterieur]);

/** Par comparaison : les écarts de chaque version ; puis les commentaires courants dont l'ancre n'a pas d'écart ; puis les commentaires antérieurs. Sur une ancre, seul le commentaire courant le plus récent fait une ligne. */
export function lignesDeRevue(revue: Revue, resultats: Resultats): LigneRevue[] {
  return revue.comparaisons.flatMap((comparaison) => {
    const ecrites = new Set<string>();
    const ecarts = revue.versions.flatMap((version) => {
      const resultat = resultats[comparaison.id]?.[version.id];
      if (!resultat) return [];
      const base = { tableau: comparaison.tableau, principal: revue.principal.libelle, version: version.libelle };
      const commentee = (cle: string, colonne: string | null) => {
        ecrites.add(ancre(version.id, cle, colonne));
        return { ...suite(courant(revue, comparaison.id, version.id, cle, colonne)), ref: refDe(comparaison.id, version.id, cle, colonne) };
      };
      return resultat.lignes.flatMap((ligne): LigneRevue[] => {
        if (ligne.etat === "ajoutee" || ligne.etat === "supprimee") return [{ ...base, pivot: ligne.cle, colonne: "", sorte: ligne.etat, nature: NATURES[ligne.etat], avant: "", apres: "", ecart: "", delta: null, relatif: null, lecture: "", significatif: true, ...commentee(ligne.cle, null) }];
        if (ligne.etat !== "commune") return [];
        return ligne.ecarts.flatMap((e): LigneRevue[] => (e ? [{ ...base, pivot: e.cle, colonne: e.colonne, sorte: "ecart", nature: NATURES.ecart, avant: e.avant, apres: e.apres, ecart: e.libelle, delta: e.delta, relatif: e.relatif, lecture: LIBELLES_LECTURE[e.lecture], significatif: e.significatif, ...commentee(e.cle, e.colonne) }] : []));
      });
    });
    const siens = revue.commentaires.filter((c) => c.comparaison === comparaison.id);
    const sansEcart = siens.filter((c) => c.periode === revue.principal.id && !ecrites.has(ancre(c.version, c.cle, c.colonne)) && courant(revue, comparaison.id, c.version, c.cle, c.colonne) === c).map((c) => ligneCommentaire(comparaison.tableau, c, "commentaire"));
    const anterieurs = siens.filter((c) => c.periode !== revue.principal.id).map((c) => ligneCommentaire(comparaison.tableau, c, "anterieur"));
    return [...ecarts, ...sansEcart, ...anterieurs];
  });
}
