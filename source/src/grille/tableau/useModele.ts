// Chaîne de calcul du tableau affiché : groupes et replis, lignes visibles, filtre, tri, disposition, positions ; rien ne s'y recalcule au survol.
import { useMemo } from "react";
import type { RegleFiltre, TableauLu } from "../../types";
import type { LigneAffichee } from "./contrat";
import { disposer } from "./disposition";
import { caches, cumuls, figeesDe, filtrer, groupesDe, lignesDePlage, marquesPlan, repliesDuClasseur, trier, type Tri } from "./modele";
import { testeur, type Testeur } from "./regles";
import type { Rangs } from "./selection";
import { PAR_REGLE } from "./vue";

export interface Session { tri: Tri | null; filtres: Map<string, Set<string>>; regles: Map<string, RegleFiltre>; largeurs: Record<string, number>; masquees: Set<string>; reperes: boolean }

/** Vue lisible, en px à 100 % : hauteur constante d'une ligne, d'un en-tête sur deux lignes, de la rangée des familles de colonnes. */
const LISIBLE = { ligne: 32, entete: 40, bandeau: 24 };

export function useModele(tableau: TableauLu, lignes: LigneAffichee[], zoom: number, groupes: { lignes: number[]; colonnes: string[] } | null, figees: string[] | undefined, session: Session, lisible: boolean) {
  const colonnes = tableau.colonnes;
  const indexColonne = useMemo(() => new Map(colonnes.map((c, j) => [c.nom, j])), [colonnes]);
  const groupesLignes = useMemo(() => groupesDe(lignes.map((l) => l.niveau), tableau.syntheseDessous, (r) => lignes[r].numero), [lignes, tableau.syntheseDessous]);
  const groupesColonnes = useMemo(() => groupesDe(colonnes.map((c) => c.niveau), tableau.syntheseDroite, (j) => colonnes[j].nom), [colonnes, tableau.syntheseDroite]);
  const replies = useMemo(() => ({ lignes: new Set(groupes ? groupes.lignes : repliesDuClasseur(groupesLignes, (r) => lignes[r].masquee)), colonnes: new Set(groupes ? groupes.colonnes : repliesDuClasseur(groupesColonnes, (j) => colonnes[j].masquee)) }), [groupes, groupesLignes, groupesColonnes, lignes, colonnes]);
  const niveauxLignes = useMemo(() => lignes.reduce((max, l) => Math.max(max, l.niveau), 0), [lignes]);
  const niveauxColonnes = useMemo(() => colonnes.reduce((max, c) => Math.max(max, c.niveau), 0), [colonnes]);

  // Textes retenus par indice de colonne ; une colonne filtrée par une règle passe par son testeur, calculé sur la colonne entière (rangs, moyenne) au jour du calcul.
  const filtresParIndice = useMemo(() => {
    const parIndice = new Map<number, Set<string>>();
    for (const [nom, retenus] of session.filtres) {
      const j = indexColonne.get(nom);
      if (j !== undefined && retenus !== PAR_REGLE) parIndice.set(j, retenus);
    }
    return parIndice;
  }, [session.filtres, indexColonne]);
  const testeurs = useMemo(() => {
    const parIndice = new Map<number, Testeur>();
    for (const [nom, regle] of session.regles) {
      const j = indexColonne.get(nom);
      if (j !== undefined) parIndice.set(j, testeur(regle, lignes.map((l) => l.cellules[j])));
    }
    return parIndice;
  }, [session.regles, indexColonne, lignes]);
  const ordre = useMemo(() => {
    const cachees = caches(lignes.map((l) => l.niveau), lignes.map((l) => l.masquee), groupesLignes, replies.lignes);
    const filtrees = filtrer(lignes.flatMap((_, r) => (cachees[r] ? [] : [r])), lignes, filtresParIndice, testeurs);
    const j = session.tri ? indexColonne.get(session.tri.colonne) : undefined;
    return session.tri && j !== undefined ? trier(filtrees, lignes, j, session.tri.sens) : filtrees;
  }, [lignes, groupesLignes, replies.lignes, filtresParIndice, testeurs, session.tri, indexColonne]);
  const rangDeCle = useMemo(() => new Map(ordre.map((r, k) => [lignes[r].cle, k])), [ordre, lignes]);

  const plage = useMemo(() => lignesDePlage(tableau.plage), [tableau.plage]);
  const cleFigees = figees?.join("\u0001") ?? "";
  const dispo = useMemo(() => {
    const parPlan = caches(colonnes.map((c) => c.niveau), colonnes.map((c) => c.masquee), groupesColonnes, replies.colonnes);
    const cachees = colonnes.map((c, j) => parPlan[j] || session.masquees.has(c.nom));
    return disposer(tableau, { zoom, largeurs: session.largeurs, cachees, figees: figeesDe(colonnes, tableau.colonnesFigees, cleFigees ? cleFigees.split("\u0001") : undefined), reperes: session.reperes, niveauxLignes, niveauxColonnes, dernierNumero: plage.derniere, lisible });
  }, [tableau, colonnes, groupesColonnes, replies.colonnes, session.masquees, session.largeurs, session.reperes, zoom, cleFigees, niveauxLignes, niveauxColonnes, plage.derniere, lisible]);
  // Vue lisible : bandeau réduit à sa dernière rangée si elle porte des familles de colonnes (« Budget », « Réalisé »…) ; une seule case fusionnée sur la largeur (« Situation au 31/10/2026 ») passe en sous-titre au-dessus du tableau. En-tête sur deux lignes, hauteur de ligne constante.
  const geometrie = useMemo(() => {
    const derniere = tableau.bandeau.length - 1;
    const cases = derniere >= 0 ? tableau.bandeau[derniere].cellules.filter((c) => c !== null) : [];
    const familles = cases.length > 1 && cases.some((c) => (c?.etendue ?? 1) > 1);
    const sousTitre = lisible && cases.length === 1 && (cases[0]?.etendue ?? 1) > 1 ? cases[0]?.texte.trim() || null : null;
    const bandeau = lisible ? (familles ? [derniere] : []) : tableau.bandeau.map((_, b) => b);
    return { bandeau, sousTitre, hauteurSousTitre: sousTitre ? LISIBLE.bandeau * zoom : 0, hauteursBandeau: bandeau.map((b) => (lisible ? LISIBLE.bandeau : tableau.bandeau[b].hauteur) * zoom), hauteurEntete: tableau.hauteurEntete > 0 ? (lisible ? LISIBLE.entete : tableau.hauteurEntete) * zoom : 0, hauteurLigne: lisible ? LISIBLE.ligne * zoom : null };
  }, [tableau, lisible, zoom]);

  // Le tri défait la contiguïté des groupes : la marge du plan des lignes se tait tant qu'il dure.
  const planLignes = useMemo(() => (session.tri ? null : marquesPlan(lignes.length, groupesLignes, replies.lignes, tableau.syntheseDessous)), [session.tri, lignes.length, groupesLignes, replies.lignes, tableau.syntheseDessous]);
  const planColonnes = useMemo(() => (niveauxColonnes ? marquesPlan(colonnes.length, groupesColonnes, replies.colonnes, tableau.syntheseDroite) : null), [niveauxColonnes, colonnes.length, groupesColonnes, replies.colonnes, tableau.syntheseDroite]);

  const hauteurHaut = geometrie.hauteurSousTitre + dispo.margeColonnes + dispo.hauteurLettres + geometrie.hauteursBandeau.reduce((s, h) => s + h, 0) + geometrie.hauteurEntete;
  const hauteurs = useMemo(() => ordre.map((r) => geometrie.hauteurLigne ?? lignes[r].hauteur * zoom), [ordre, lignes, zoom, geometrie]);
  const debuts = useMemo(() => cumuls(hauteurs), [hauteurs]);
  const rangs: Rangs = useMemo(() => ({ lignes: rangDeCle, colonnes: new Map(dispo.visibles.map((j, p) => [colonnes[j].nom, p])) }), [rangDeCle, dispo.visibles, colonnes]);
  const numeros = useMemo(() => ({ bandeau: tableau.bandeau.map((_, b) => plage.premiere - tableau.bandeau.length + b), entete: plage.premiere }), [tableau.bandeau, plage.premiere]);
  const ligneTotal: LigneAffichee | null = useMemo(() => (tableau.hauteurTotal === null ? null : { cle: "", numero: plage.derniere, hauteur: tableau.hauteurTotal, niveau: 0, masquee: false, ton: "normale", cellules: colonnes.map((c) => c.total) }), [tableau.hauteurTotal, plage.derniere, colonnes]);

  const hauteurTotal = ligneTotal ? geometrie.hauteurLigne ?? ligneTotal.hauteur * zoom : 0;
  // Lignes de synthèse d'un groupe (ligne suivie de lignes de niveau plus profond, ou précédée quand la synthèse est dessous) : en gras dans la vue lisible.
  const syntheses = useMemo(() => new Set(lignes.flatMap((l, r) => ((tableau.syntheseDessous ? (lignes[r - 1]?.niveau ?? 0) > l.niveau : (lignes[r + 1]?.niveau ?? 0) > l.niveau) ? [l.cle] : []))), [lignes, tableau.syntheseDessous]);

  return { colonnes, indexColonne, groupesLignes, groupesColonnes, replies, niveauxLignes, niveauxColonnes, filtresParIndice, testeurs, ordre, rangDeCle, dispo, planLignes, planColonnes, hauteurHaut, hauteurs, debuts, rangs, numeros, ligneTotal, geometrie, hauteurTotal, syntheses };
}
