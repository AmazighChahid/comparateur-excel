// Règles de lecture communes à tous les écrans : nom d'une ligne, repères des statuts, avancement de la justification, date et sens d'un écart.
import { LIBELLE_SUIVI, LIBELLES_STATUT } from "../revue";
import type { Commentaire, Ecart, LigneComparee, ResultatComparaison, Revue, Statut } from "../types";
import type { NomIcone, Sens, Ton } from "../ui";
import type { ComparaisonChargee } from "./contrat";

/** Justification dans son ordre d'affichage (à justifier, justifié) : seule source de l'ordre, des libellés, des icônes et des tons ; la coche est celle du clic « Accepter ». */
export const STATUTS: { statut: Statut; libelle: string; icone: NomIcone; ton: Ton }[] = [{ statut: "aJustifier", libelle: LIBELLES_STATUT.aJustifier, icone: "horloge", ton: "avertissement" }, { statut: "justifie", libelle: LIBELLES_STATUT.justifie, icone: "coche", ton: "favorable" }];

/** Drapeau « à suivre », indépendant de la justification : son icône, son libellé, son ton. */
export const SUIVI: { libelle: string; icone: NomIcone; ton: Ton } = { libelle: LIBELLE_SUIVI, icone: "drapeau", ton: "info" };

// Lignes d'un résultat par clé, construites une fois par résultat.
const parCle = new WeakMap<ResultatComparaison, Map<string, LigneComparee>>();

function ligneDe(resultat: ResultatComparaison, cle: string): LigneComparee | undefined {
  let index = parCle.get(resultat);
  if (!index) parCle.set(resultat, (index = new Map(resultat.lignes.map((l) => [l.cle, l]))));
  return index.get(cle);
}

/** Nom d'une ligne : texte de ses cellules de pivot (principale ; comparée pour une ligne supprimée ou non rapprochée), séparé par « · » ; pivot vide : « Ligne 12 », numéro de la feuille. Jamais la clé normalisée. */
export function nomDeLigne(chargee: ComparaisonChargee, version: string, cle: string): string {
  const versions = [...chargee.versions.filter((v) => v.ref.id === version), ...chargee.versions.filter((v) => v.ref.id !== version)];
  for (const v of versions) {
    const ligne = ligneDe(v.resultat, cle);
    if (!ligne) continue;
    const cellules = ligne.principale !== null ? chargee.principale.lignes[ligne.principale].cellules : ligne.avant;
    const indices = chargee.comparaison.pivot.map((nom) => chargee.principale.colonnes.findIndex((c) => c.nom === nom));
    const nom = indices.map((j) => cellules[j]?.texte.trim() ?? "").filter((t) => t !== "").join(" · ");
    if (nom) return nom;
    const numero = ligne.principale !== null ? chargee.principale.lignes[ligne.principale].numero : ligne.comparee !== null ? v.tableau.lignes[ligne.comparee].numero : null;
    return numero === null ? "Ligne sans identifiant" : `Ligne ${numero}`;
  }
  throw new Error(`Ligne «\u00a0${cle}\u00a0» absente de la comparaison de ${chargee.comparaison.tableau}.`);
}

/** `justifies` + `aJustifier` = `significatifs` ; `aSuivre` se compte à part, justifiés ou non. */
export interface Avancement { significatifs: number; justifies: number; aJustifier: number; aSuivre: number }

/** Commentaire courant de chaque ancre pour une version : le plus récent saisi sous le principal actuel (règle de `statutDe`), en une passe. */
function courants(revue: Revue, comparaison: string, version: string): Map<string, Commentaire> {
  const index = new Map<string, Commentaire>();
  for (const c of revue.commentaires) {
    if (c.comparaison !== comparaison || c.version !== version || c.periode !== revue.principal.id) continue;
    const ancre = JSON.stringify([c.cle, c.colonne]);
    const actuel = index.get(ancre);
    if (!actuel || Date.parse(c.date) > Date.parse(actuel.date)) index.set(ancre, c);
  }
  return index;
}

/** Justification d'une comparaison face à une version : cellules en écart significatif, lignes ajoutées et lignes supprimées, chacune à son statut, et celles marquées « à suivre ». Seule source de la jauge et des compteurs. */
export function avancement(revue: Revue, chargee: ComparaisonChargee, version: string): Avancement {
  const total: Avancement = { significatifs: 0, justifies: 0, aJustifier: 0, aSuivre: 0 };
  const v = chargee.versions.find((x) => x.ref.id === version);
  if (!v) return total;
  const index = courants(revue, chargee.comparaison.id, version);
  const compter = (cle: string, colonne: string | null) => {
    const commentaire = index.get(JSON.stringify([cle, colonne]));
    total.significatifs++;
    if (commentaire?.statut === "justifie") total.justifies++;
    else total.aJustifier++;
    if (commentaire?.suivi) total.aSuivre++;
  };
  for (const ligne of v.resultat.lignes) {
    if (ligne.etat === "ajoutee" || ligne.etat === "supprimee") compter(ligne.cle, null);
    else if (ligne.etat === "commune") for (const e of ligne.ecarts) if (e?.significatif) compter(e.cle, e.colonne);
  }
  return total;
}

/** Justification de toute la revue : chaque comparaison face à sa version la plus proche. */
export function avancementDeRevue(revue: Revue, chargees: ComparaisonChargee[]): Avancement {
  return chargees.reduce((t, c) => {
    const v = c.versions[0];
    if (!v) return t;
    const a = avancement(revue, c, v.ref.id);
    return { significatifs: t.significatifs + a.significatifs, justifies: t.justifies + a.justifies, aSuivre: t.aSuivre + a.aSuivre, aJustifier: t.aJustifier + a.aJustifier };
  }, { significatifs: 0, justifies: 0, aJustifier: 0, aSuivre: 0 });
}

const FORMAT_DATE = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** Quand demander le nom de l'auteur après un commentaire : jamais s'il est connu ou déjà demandé dans la session ; à la sortie d'une présentation, dont la fenêtre ne doit ni passer sous la scène ni prendre les touches ; sinon tout de suite. */
export function momentDeSignature(auteur: string, dejaDemande: boolean, presentation: boolean): "jamais" | "sortiePresentation" | "maintenant" {
  if (auteur.trim() || dejaDemande) return "jamais";
  return presentation ? "sortiePresentation" : "maintenant";
}

/** Date en clair (« 4 nov. 2026, 17:30 ») d'un commentaire, d'un fichier ou d'un enregistrement ; l'espace fine d'Intl devient l'insécable. */
export const dateLisible = (date: number | string): string => FORMAT_DATE.format(new Date(date)).replace(/\u202f/g, "\u00a0");

/** Sens de la flèche d'un écart : une date glisse plus tard ou plus tôt ; un changement sans ordre n'a pas de flèche. */
export const sensDe = (e: Ecart): Sens | null => (e.tendance === "change" ? null : e.type === "date" ? (e.tendance === "hausse" ? "plusTard" : e.tendance === "baisse" ? "plusTot" : "egal") : e.tendance);
