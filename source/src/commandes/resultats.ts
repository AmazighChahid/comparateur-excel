// Résultats de la palette : commandes cherchées, classées, groupées par section (50 au plus par section), la meilleure en tête ; sans saisie, récentes puis commandes de l'écran.
import type { NomIcone, Ton } from "../ui";
import { evaluer, motsDe, preparer, type Passage, type Prepare } from "./recherche";

export type Section = "recentes" | "actions" | "tableaux" | "versions" | "ecarts" | "colonnes" | "aide";

export interface Commande {
  /** Identifiant stable d'une session à l'autre : il retient les commandes récentes. */
  id: string;
  section: Exclude<Section, "recentes">;
  libelle: string;
  detail?: string;
  /** Mots cherchés en plus du libellé (clé, colonne, commentaire), moins pesants. */
  cles?: string;
  icone: NomIcone;
  /** Ton de l'icône : lecture d'un écart. */
  ton?: Ton;
  raccourci?: string;
  /** Rang dans l'écran courant : les plus utiles d'abord quand rien n'est saisi, et à score égal. */
  poids?: number;
  executer(): void;
}

export interface CommandePrete extends Commande { prete: { libelle: Prepare; cles: Prepare | null } }
export interface Trouvee { commande: CommandePrete; passages: Passage[] }
export interface Groupe { section: Section; elements: Trouvee[]; total: number }

export const TITRES: Record<Section, string> = { recentes: "Récentes", actions: "Actions", tableaux: "Tableaux", versions: "Versions", ecarts: "Écarts", colonnes: "Colonnes", aide: "Aide" };
const ORDRE: Section[] = ["actions", "tableaux", "versions", "ecarts", "colonnes", "aide"];
/** Sections trop longues pour être listées sans saisie. */
const SUR_SAISIE: Section[] = ["ecarts", "colonnes"];
export const MAXIMUM_PAR_SECTION = 50;
const RECENTES = 5;

export const preparerTout = (commandes: Commande[]): CommandePrete[] => commandes.map((c) => ({ ...c, prete: { libelle: preparer(c.libelle), cles: c.cles || c.detail ? preparer(`${c.detail ?? ""} ${c.cles ?? ""}`) : null } }));

export function classer(commandes: CommandePrete[], saisie: string, recentes: string[]): Groupe[] {
  const mots = motsDe(saisie);
  if (!mots.length) {
    const parId = new Map(commandes.map((c) => [c.id, c]));
    const dernieres = recentes.flatMap((id) => parId.get(id) ?? []).slice(0, RECENTES).map((commande) => ({ commande, passages: [] }));
    const groupes = ORDRE.filter((s) => !SUR_SAISIE.includes(s)).map((section): Groupe => {
      const elements = commandes.filter((c) => c.section === section).sort((a, b) => (b.poids ?? 0) - (a.poids ?? 0)).slice(0, MAXIMUM_PAR_SECTION).map((commande) => ({ commande, passages: [] }));
      return { section, elements, total: elements.length };
    });
    return [{ section: "recentes" as const, elements: dernieres, total: dernieres.length }, ...groupes].filter((g) => g.elements.length);
  }
  const parSection = new Map<Section, { trouvee: Trouvee; score: number }[]>();
  for (const commande of commandes) {
    const correspondance = evaluer(mots, commande.prete.libelle, commande.prete.cles);
    if (!correspondance) continue;
    const liste = parSection.get(commande.section) ?? [];
    liste.push({ trouvee: { commande, passages: correspondance.passages }, score: correspondance.score + (commande.poids ?? 0) / 10 });
    parSection.set(commande.section, liste);
  }
  const groupes = [...parSection].map(([section, liste]) => {
    liste.sort((a, b) => b.score - a.score);
    return { groupe: { section, elements: liste.slice(0, MAXIMUM_PAR_SECTION).map((x) => x.trouvee), total: liste.length }, meilleur: liste[0].score };
  });
  return groupes.sort((a, b) => b.meilleur - a.meilleur || ORDRE.indexOf(a.groupe.section) - ORDRE.indexOf(b.groupe.section)).map((g) => g.groupe);
}
