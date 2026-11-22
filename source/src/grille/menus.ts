// Menus du clic droit de la grille de revue : cellule (commenter, statut, copier, historique), en-tête (réglages, segment, ignorer, figer), ligne ; les entrées du tableur suivent.
import type { ElementMenu } from "../ui";
import type { CibleMenu, EntreeTableur } from "./tableau";

export interface ActionsMenu {
  lectureSeule: boolean;
  /** Écart de la cellule visée dans la version affichée, ou null. */
  ecart(cle: string, colonne: string): { libelle: string } | null;
  ignoree(colonne: string): boolean;
  pivot(colonne: string): boolean;
  /** Pivot actuel de la comparaison et changement de pivot (commentaires rattachés à leur nouvelle clé). */
  colonnesPivot: string[];
  changerPivot(colonnes: string[]): void;
  figees: boolean;
  commenter(cle: string, colonne: string | null): void;
  /** Coche « Accepter » et drapeau « À suivre » d'une ancre (cellule, ou ligne pour colonne null) : bascules de l'état ; `etat` dit leur position actuelle. */
  accepter(cle: string, colonne: string | null): void;
  suivre(cle: string, colonne: string | null): void;
  etat(cle: string, colonne: string | null): { acceptee: boolean; suivie: boolean };
  copier(texte: string, message: string): void;
  historique(cle: string, colonne: string): void;
  reglages(colonne: string): void;
  ignorer(colonne: string, ignorer: boolean): void;
  figer(colonne: string | null): void;
  carteLigne(cle: string): void;
  ligneMarquee(cle: string): boolean;
  /** Colonne qui a déjà son segment au bandeau, et l'ajout d'un segment (lecture seule comprise : c'est un filtre). */
  segmentPose(colonne: string): boolean;
  ajouterSegment(colonne: string): void;
}

/** « Accepter » (coche, justifie sans texte) et « À suivre » (drapeau), cochées selon l'ancre. */
function etats(a: ActionsMenu, cle: string, colonne: string | null): { libelle: string; icone: "coche" | "drapeau"; coche: boolean; action(): void }[] {
  const { acceptee, suivie } = a.etat(cle, colonne);
  return [{ libelle: "Accepter", icone: "coche", coche: acceptee, action: () => a.accepter(cle, colonne) }, { libelle: "À suivre", icone: "drapeau", coche: suivie, action: () => a.suivre(cle, colonne) }];
}

/** Entrées de la revue, puis celles du tableur (copier, trier, filtrer, masquer, largeur), séparées par un titre ; une seule copie de la cellule (celle du tableur, Ctrl+C), une icône par entrée. */
export function elementsMenu(cible: CibleMenu, a: ActionsMenu, entrees: EntreeTableur[]): ElementMenu[] {
  const revue: ElementMenu[] = [];
  if (cible.sorte === "cellule") {
    const { cle, colonne } = cible.position, e = a.ecart(cle, colonne);
    if (!a.lectureSeule) revue.push({ libelle: e ? "Commenter l'écart" : "Ajouter un commentaire", icone: "commentaireAjout", raccourci: "C", action: () => a.commenter(cle, colonne) });
    if (e && !a.lectureSeule) revue.push(...etats(a, cle, colonne));
    if (e) revue.push({ libelle: "Copier l'écart", icone: "copier", action: () => a.copier(e.libelle, "Écart copié") });
    revue.push({ libelle: "Voir l'historique", icone: "historique", action: () => a.historique(cle, colonne) });
    // Commentaire de la ligne entière (justifier une ligne ajoutée ou supprimée) : depuis toute cellule, comme depuis la marge.
    if (a.ligneMarquee(cle)) revue.push({ libelle: "Carte de la ligne", icone: "cellule", action: () => a.carteLigne(cle) });
    if (!a.lectureSeule) revue.push({ libelle: "Commenter la ligne", icone: "commentaireAjout", action: () => a.commenter(cle, null) });
  } else if (cible.sorte === "entete") {
    const { colonne } = cible, ignoree = a.ignoree(colonne);
    revue.push({ libelle: "Réglages de la colonne…", icone: "reglages", action: () => a.reglages(colonne) });
    if (!a.segmentPose(colonne)) revue.push({ libelle: "Ajouter un segment", icone: "tableauDeBord", action: () => a.ajouterSegment(colonne) });
    revue.push({ type: "separateur" });
    if (!a.lectureSeule && !a.pivot(colonne)) revue.push({ libelle: ignoree ? "Comparer de nouveau la colonne" : "Ignorer la colonne", icone: ignoree ? "oeil" : "oeilBarre", action: () => a.ignorer(colonne, !ignoree) });
    if (!a.lectureSeule) {
      const dans = a.colonnesPivot.includes(colonne);
      const pivot: ElementMenu[] = [{ libelle: dans && a.colonnesPivot.length === 1 ? `« ${colonne} » est le pivot` : `Pivot : « ${colonne} » seule`, icone: "cle", coche: dans && a.colonnesPivot.length === 1, action: () => a.changerPivot([colonne]) }];
      if (!dans && a.colonnesPivot.length === 1) pivot.push({ libelle: `Pivot : « ${a.colonnesPivot[0]} » + « ${colonne} »`, icone: "cle", action: () => a.changerPivot([a.colonnesPivot[0], colonne]) });
      if (dans && a.colonnesPivot.length > 1) pivot.push({ libelle: `Retirer « ${colonne} » du pivot`, icone: "cle", action: () => a.changerPivot(a.colonnesPivot.filter((c) => c !== colonne)) });
      revue.push({ type: "sousMenu", libelle: `Pivot (${a.colonnesPivot.join(" + ")})`, icone: "cle", elements: pivot });
    }
    revue.push({ libelle: "Figer jusqu'ici", icone: "epingle", action: () => a.figer(colonne) });
    if (a.figees) revue.push({ libelle: "Libérer les colonnes figées", icone: "colonnes", action: () => a.figer(null) });
  } else {
    if (a.ligneMarquee(cible.cle)) revue.push({ libelle: "Carte de la ligne", icone: "cellule", action: () => a.carteLigne(cible.cle) });
    if (!a.lectureSeule) revue.push({ libelle: "Commenter la ligne", icone: "commentaireAjout", action: () => a.commenter(cible.cle, null) }, ...etats(a, cible.cle, null).filter((x) => a.ligneMarquee(cible.cle) || x.libelle === "À suivre"));
  }
  return [...revue, { type: "titre", libelle: "Tableur" }, ...entrees.map((e): ElementMenu => ({ libelle: e.libelle, icone: e.icone, raccourci: e.raccourci, coche: e.coche, action: e.action }))];
}
