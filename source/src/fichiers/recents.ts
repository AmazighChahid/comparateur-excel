// Dossiers récents de l'accueil : chaque dossier ouvert (par son chemin, par choix, ou fait de classeurs ajoutés) y entre, le plus récent en tête, 12 au plus ; épingler, retirer, marquer introuvable ; rouvrir tel qu'il a été ouvert.
import type { Dossier } from "../types";
import type { ClasseurAjoute, PoigneeAjout } from "./ajouts";
import { dossierParChemin } from "./chemin";
import { dossierParPoignee } from "./poignee";

export const PLAFOND_RECENTS = 12;

/** Dossier récent : de quoi l'afficher (nom, chemin, dernière ouverture, dernière revue) et le rouvrir (chemin, poignée du dossier, classeurs ajoutés avec leur poignée quand le navigateur l'a donnée). */
export interface DossierRecent {
  id: string;
  mode: Dossier["mode"];
  libelle: string;
  /** Chemin complet (lecture par chemin), montré abrégé en bulle ; null sinon. */
  chemin: string | null;
  /** Dernière ouverture, ISO 8601. */
  ouvert: string;
  /** Titre de la dernière revue ouverte dans ce dossier. */
  revue: string | null;
  epingle: boolean;
  introuvable: boolean;
  poignee: FileSystemDirectoryHandle | null;
  ajouts: { nom: string; poignee: PoigneeAjout | null }[];
}

/** Entrée d'un dossier ouvert (dossier de base et classeurs ajoutés), sans date ; null s'il n'y a rien à retenir. */
export function entreeRecente(base: Dossier | null, ajoutes: ClasseurAjoute[]): Omit<DossierRecent, "ouvert" | "revue" | "epingle" | "introuvable"> | null {
  const ajouts = ajoutes.map((a) => ({ nom: a.nom, poignee: a.poignee }));
  const chemin = base && "chemin" in base && typeof base.chemin === "string" ? base.chemin : null;
  const poignee = base && "poignee" in base && base.poignee ? (base.poignee as FileSystemDirectoryHandle) : null;
  if (base?.mode === "chemin" && chemin) return { id: `chemin:${chemin.toLocaleLowerCase("fr")}`, mode: "chemin", libelle: base.libelle, chemin, poignee: null, ajouts };
  if (base?.mode === "choix" && poignee) return { id: `choix:${poignee.name.toLocaleLowerCase("fr")}`, mode: "choix", libelle: base.libelle, chemin: null, poignee, ajouts };
  if (!ajouts.length) return null;
  const noms = ajouts.map((a) => a.nom).sort((a, b) => a.localeCompare(b, "fr"));
  return { id: `ajouts:${noms.join("|").toLocaleLowerCase("fr")}`, mode: "fichiers", libelle: noms.length === 1 ? noms[0] : `${noms[0]} et ${noms.length - 1} autre${noms.length > 2 ? "s" : ""}`, chemin: null, poignee: null, ajouts };
}

/** Épinglés d'abord, puis les plus récemment ouverts. */
export const ordonner = (liste: DossierRecent[]): DossierRecent[] => [...liste].sort((a, b) => Number(b.epingle) - Number(a.epingle) || Date.parse(b.ouvert) - Date.parse(a.ouvert));

/** Dossier ouvert noté en tête : une entrée existante est mise à jour (épingle et dernière revue gardées) ; au-delà du plafond, les plus anciens non épinglés sortent. */
export function noterRecent(liste: DossierRecent[], entree: Omit<DossierRecent, "ouvert" | "revue" | "epingle" | "introuvable">, date: string): DossierRecent[] {
  const ancienne = liste.find((r) => r.id === entree.id);
  const neuve: DossierRecent = { revue: null, epingle: false, ...ancienne, ...entree, ouvert: date, introuvable: false };
  const ordonnee = ordonner([neuve, ...liste.filter((r) => r.id !== entree.id)]);
  while (ordonnee.length > PLAFOND_RECENTS) {
    const rang = ordonnee.map((r) => !r.epingle).lastIndexOf(true);
    ordonnee.splice(rang < 0 ? ordonnee.length - 1 : rang, 1);
  }
  return ordonnee;
}

const modifier = (liste: DossierRecent[], id: string, maj: Partial<DossierRecent>) => ordonner(liste.map((r) => (r.id === id ? { ...r, ...maj } : r)));
export const epinglerRecent = (liste: DossierRecent[], id: string, epingle: boolean) => modifier(liste, id, { epingle });
export const noterRevueRecente = (liste: DossierRecent[], id: string, revue: string) => modifier(liste, id, { revue });
export const marquerIntrouvable = (liste: DossierRecent[], id: string, introuvable: boolean) => modifier(liste, id, { introuvable });

/** Retrait d'une entrée de la liste (rien n'est touché sur le disque) ; `remise` la rend. */
export function retirerRecent(liste: DossierRecent[], id: string): { liste: DossierRecent[]; remise: (l: DossierRecent[]) => DossierRecent[] } {
  const retire = liste.find((r) => r.id === id);
  return { liste: liste.filter((r) => r.id !== id), remise: (l) => (retire && !l.some((r) => r.id === id) ? ordonner([...l, retire]) : l) };
}

/** Chemin abrégé : les trois derniers dossiers, précédés de « … » quand il en manque. */
export function cheminAbrege(chemin: string): string {
  const parties = chemin.split(/[\\/]+/).filter(Boolean);
  return parties.length > 3 ? `…\\${parties.slice(-3).join("\\")}` : chemin;
}

/** Rouvre un dossier récent tel qu'il a été ouvert : chemin, poignée (accès redemandé à la lecture, après le clic), classeurs ajoutés par leur poignée ; ceux sans poignée sont `manquants`, à rajouter. Un dossier qui ne se lit plus lève une erreur. */
export async function rouvrirRecent(r: DossierRecent): Promise<{ base: Dossier | null; ajoutes: ClasseurAjoute[]; manquants: { nom: string; raison: string }[] }> {
  const base = r.mode === "chemin" && r.chemin ? await dossierParChemin(r.chemin) : r.mode === "choix" && r.poignee ? dossierParPoignee(r.poignee) : null;
  if (base) await base.lister();
  const ajoutes: ClasseurAjoute[] = [];
  const manquants: { nom: string; raison: string }[] = [];
  for (const a of r.ajouts) {
    try {
      if (!a.poignee) throw new Error("sans poignée");
      if (a.poignee.requestPermission && (await a.poignee.requestPermission({ mode: "read" })) !== "granted") throw new Error("accès refusé");
      const fichier = await a.poignee.getFile();
      ajoutes.push({ nom: fichier.name, taille: fichier.size, modifie: fichier.lastModified, origine: null, fichier: null, poignee: a.poignee });
    } catch (e) {
      manquants.push({ nom: a.nom, raison: e instanceof Error ? e.message : String(e) });
    }
  }
  return { base, ajoutes, manquants };
}
