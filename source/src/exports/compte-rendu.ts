// Compte rendu de la revue en Markdown, à coller dans un compte rendu de réunion : par tableau et version comparée, les écarts puis les lignes ajoutées et supprimées.
import type { LigneRevue, Revue } from "../types";
import { lireDate, titre } from "./colonnes";

const CHAMPS: (keyof LigneRevue)[] = ["pivot", "colonne", "avant", "apres", "ecart", "lecture", "cause", "statut", "suivi", "commentaire", "auteur", "date"];
const LISTES: [LigneRevue["sorte"], string][] = [["ajoutee", "Lignes ajoutées"], ["supprimee", "Lignes supprimées"]];

/** Texte d'une cellule : barre oblique inverse doublée d'abord (sinon elle annulerait l'échappement de la barre verticale qui suit), barre verticale échappée, chevrons rendus visibles, toute fin de ligne (\r\n, \r, \n) en <br>. */
const echapper = (texte: string) => texte.replace(/\\/g, "\\\\").replace(/\|/g, "\\|").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\r\n|\r|\n/g, "<br>");
const jour = (iso: string) => (iso ? lireDate(iso).toLocaleDateString("fr-FR") : "");
const rangee = (cellules: string[]) => `| ${cellules.map(echapper).join(" | ")} |`;

function section(groupe: LigneRevue[]): string[] {
  const { tableau, principal, version } = groupe[0];
  const sortie = ["", `## ${tableau} — ${principal} comparée à ${version}`];
  const ecarts = groupe.filter((l) => l.sorte === "ecart");
  if (ecarts.length) sortie.push("", rangee(CHAMPS.map(titre)), rangee(CHAMPS.map(() => "---")), ...ecarts.map((l) => rangee(CHAMPS.map((c) => (c === "date" ? jour(l.date) : c === "suivi" ? (l.suivi ? "Oui" : "") : String(l[c]))))));
  for (const [sorte, intitule] of LISTES) {
    const liste = groupe.filter((l) => l.sorte === sorte);
    if (liste.length) sortie.push("", `**${intitule}**`, "", ...liste.map((l) => `- ${echapper(l.pivot)} — ${l.statut}${l.suivi ? ", à suivre" : ""}${l.commentaire && ` : ${echapper(l.commentaire)}`}`));
  }
  return sortie;
}

/** Markdown de la revue : titre, versions, date ; un tableau des écarts et la liste des lignes ajoutées et supprimées par tableau ; `justifiesSeuls` ne garde que le statut justifié. */
export function compteRendu(revue: Revue, lignes: LigneRevue[], justifiesSeuls: boolean): string {
  const retenues = lignes.filter((l) => l.sorte !== "commentaire" && l.sorte !== "anterieur" && (!justifiesSeuls || l.etat === "justifie"));
  const groupes = new Map<string, LigneRevue[]>();
  for (const l of retenues) {
    const cle = `${l.tableau}\n${l.version}`;
    groupes.set(cle, [...(groupes.get(cle) ?? []), l]);
  }
  const sortie = [`# ${revue.titre}`, "", `- ${titre("principal")} : ${revue.principal.libelle}`, `- Versions comparées : ${revue.versions.map((v) => v.libelle).join(", ")}`, `- ${titre("date")} : ${new Date().toLocaleDateString("fr-FR")}`];
  if (justifiesSeuls) sortie.push("- Écarts justifiés seulement");
  for (const groupe of groupes.values()) sortie.push(...section(groupe));
  if (!groupes.size) sortie.push("", justifiesSeuls ? "Aucun écart justifié." : "Aucun écart.");
  return sortie.join("\n") + "\n";
}
