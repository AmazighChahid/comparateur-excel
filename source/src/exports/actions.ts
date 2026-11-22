// Actions d'export de la revue ouverte, seule source du menu « ⋯ › Exporter » et de la palette de commandes : chacune dit son résultat (nom du fichier) ou son échec (détail brut).
import { cleTableau, nomJson, useActions, useResultats, useSession, type Instantane, type Session } from "../etat";
import { telecharger } from "../fichiers";
import { lignesDeRevue, versJson } from "../revue";
import type { Revue } from "../types";
import { useDire, type NomIcone } from "../ui";
import { classeurDesEcarts } from "./classeur";
import { compteRendu } from "./compte-rendu";
import { imageDe } from "./image";
import { pageFigee } from "./page-figee";

/** Export offert par le menu et par la palette ; `executer` confirme ou dit l'échec lui-même. */
export interface ActionExport { id: string; libelle: string; icone: NomIcone; disponible(session: Session): boolean; executer(): Promise<void> }

const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
/** Poids au-delà duquel la page figée propose de retirer le tableau le plus lourd. */
const POIDS_MAXIMUM = 15 * 1024 * 1024;
/** Widget sélectionné sur la page de synthèse (marque posée par le canevas) : seul sélectionné, il est seul dans l'image. */
const WIDGET_CHOISI = "[data-widget][data-selectionne]";

const sansInterdits = (nom: string) => nom.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-").trim();
// Le format suédois écrit la date du jour en AAAA-MM-JJ, à l'heure locale.
const jour = () => new Date().toLocaleDateString("sv-SE");
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
const mo = (octets: number) => `${(octets / 1024 / 1024).toLocaleString("fr-FR", { maximumFractionDigits: 1 })}\u00a0Mo`;
const avecRevue = (session: Session) => session.revue !== null;

/** Élément montré par l'image : le widget choisi, sinon la plus grande zone défilante de la vue (la grille), sinon la vue. */
function elementDeLaVue(): HTMLElement {
  const vue = document.querySelector<HTMLElement>(".rv-vue");
  if (!vue) throw new Error("aucune vue de revue à l'écran.");
  const widgets = vue.querySelectorAll<HTMLElement>(WIDGET_CHOISI);
  if (widgets.length === 1) return widgets[0];
  const defilantes = [...vue.querySelectorAll<HTMLElement>("*")].filter((e) => (e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1) && /auto|scroll/.test(getComputedStyle(e).overflow));
  return defilantes.sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0] ?? vue;
}

/** Poids d'un tableau : nombre de cellules de sa table principale. */
function cellulesDe({ revue, tableaux }: Instantane, tableau: string): number {
  const lu = tableaux[cleTableau(revue.principal.classeur, tableau)];
  return lu ? lu.lignes.length * lu.colonnes.length : 0;
}

/** Instantané sans une comparaison, ni les tableaux qu'elle seule utilise. */
function sansComparaison({ revue, tableaux }: Instantane, id: string): Instantane {
  const gardee: Revue = { ...revue, comparaisons: revue.comparaisons.filter((c) => c.id !== id) };
  const cles = new Set(gardee.comparaisons.flatMap((c) => [cleTableau(revue.principal.classeur, c.tableau), ...revue.versions.flatMap((v) => (c.parVersion[v.id] ? [cleTableau(v.classeur, c.parVersion[v.id].tableau)] : []))]));
  return { revue: gardee, tableaux: Object.fromEntries(Object.entries(tableaux).filter(([cle]) => cles.has(cle))) };
}

/** Exports de la revue ouverte, dans l'ordre du menu ; liste vide sans revue. */
export function useActionsExport(): ActionExport[] {
  const { revue } = useSession();
  const resultats = useResultats();
  const actions = useActions();
  const dire = useDire();
  if (!revue) return [];
  const base = sansInterdits(revue.principal.classeur.replace(/\.(xlsx|xlsm)$/i, ""));
  const lignes = () => lignesDeRevue(revue, resultats);
  /** Lance un export ; sa confirmation est dite (null : l'export a déjà dit ce qu'il fallait). */
  const faire = (quoi: string, action: () => Promise<string | null> | string | null) => async () => {
    try {
      const confirmation = await action();
      if (confirmation) dire(confirmation, { ton: "succes" });
    } catch (e) {
      dire(`${quoi} non produit\u00a0: ${message(e)}`, { ton: "erreur" });
    }
  };
  const fichier = (nom: string, contenu: Uint8Array | string, type: string) => {
    telecharger(nom, contenu, type);
    return `«\u00a0${nom}\u00a0» téléchargé.`;
  };
  const figer = (instantane: Instantane): string | null => {
    const page = pageFigee(instantane, document);
    const poids = new Blob([page]).size;
    if (poids <= POIDS_MAXIMUM) return fichier(`${sansInterdits(instantane.revue.titre)} - ${jour()}.html`, page, "text/html");
    const lourde = [...instantane.revue.comparaisons].sort((a, b) => cellulesDe(instantane, b.tableau) - cellulesDe(instantane, a.tableau))[0];
    if (!lourde || instantane.revue.comparaisons.length < 2) throw new Error(`la page pèse ${mo(poids)}, au-delà de ${mo(POIDS_MAXIMUM)}, et la revue n'a qu'un tableau.`);
    dire(`Page figée trop lourde\u00a0: ${mo(poids)}, au-delà de ${mo(POIDS_MAXIMUM)}. Le tableau ${lourde.tableau} est le plus lourd.`, { ton: "avertissement", duree: null, action: { libelle: `Exporter sans ${lourde.tableau}`, executer: () => void faire("Page figée", () => figer(sansComparaison(instantane, lourde.id)))() } });
    return null;
  };
  const copierImage = async () => {
    const image = imageDe(elementDeLaVue());
    try {
      // La promesse est remise au presse-papiers tout de suite : le geste de l'utilisateur vaut encore quand l'image arrive.
      await navigator.clipboard.write([new ClipboardItem({ "image/png": image })]);
      return "Image de la vue copiée\u00a0: collez-la dans la diapositive.";
    } catch (e) {
      const nom = `${base} - vue ${jour()}.png`;
      telecharger(nom, new Uint8Array(await (await image).arrayBuffer()), "image/png");
      return `Copie refusée par le navigateur (${message(e)})\u00a0: image téléchargée sous «\u00a0${nom}\u00a0».`;
    }
  };
  return [
    { id: "page-figee", libelle: "Page figée (.html)", icone: "fichier", disponible: avecRevue, executer: faire("Page figée", () => figer(actions.instantane())) },
    { id: "classeur", libelle: "Classeur des écarts (.xlsx)", icone: "classeur", disponible: avecRevue, executer: faire("Classeur des écarts", async () => fichier(`${base} - écarts.xlsx`, await classeurDesEcarts(revue, lignes()), XLSX)) },
    { id: "revue", libelle: "Revue seule (.revue.json)", icone: "fichier", disponible: avecRevue, executer: faire("Revue", () => fichier(nomJson(revue.principal.classeur), versJson(revue), "application/json")) },
    { id: "compte-rendu", libelle: "Compte rendu (.md)", icone: "texte", disponible: avecRevue, executer: faire("Compte rendu", () => fichier(`${base} - compte rendu.md`, compteRendu(revue, lignes(), false), "text/markdown")) },
    { id: "compte-rendu-justifies", libelle: "Compte rendu des écarts justifiés (.md)", icone: "texte", disponible: avecRevue, executer: faire("Compte rendu", () => fichier(`${base} - compte rendu des justifiés.md`, compteRendu(revue, lignes(), true), "text/markdown")) },
    { id: "compte-rendu-copie", libelle: "Copier le compte rendu", icone: "copier", disponible: avecRevue, executer: faire("Compte rendu", async () => { await navigator.clipboard.writeText(compteRendu(revue, lignes(), false)); return "Compte rendu copié dans le presse-papiers."; }) },
    { id: "image-copie", libelle: "Copier l'image de la vue", icone: "copier", disponible: (s) => avecRevue(s) && !s.presentation, executer: faire("Image", copierImage) },
    { id: "image", libelle: "Image de la vue (.png)", icone: "image", disponible: (s) => avecRevue(s) && !s.presentation, executer: faire("Image", async () => fichier(`${base} - vue ${jour()}.png`, new Uint8Array(await (await imageDe(elementDeLaVue())).arrayBuffer()), "image/png")) },
  ];
}
