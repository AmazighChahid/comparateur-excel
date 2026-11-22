// Mémoire du navigateur (IndexedDB) : dossier et classeurs ajoutés retenus d'une session à l'autre, brouillon de chaque revue jusqu'à son enregistrement dans le classeur, copies de repli des classeurs ajoutés écrits par leur poignée.
import type { Dossier, Revue } from "../types";
import type { ClasseurAjoute, PoigneeAjout } from "./ajouts";
import type { DossierRecent } from "./recents";
import { dossierParChemin } from "./chemin";
import { dossierParPoignee } from "./poignee";

const BASE = "comparateur-excel";
type Magasin = "dossier" | "brouillons" | "ajouts" | "copies" | "recents";
const MAGASINS: Magasin[] = ["dossier", "brouillons", "ajouts", "copies", "recents"];
type Retenu = { mode: "chemin"; chemin: string } | { mode: "choix"; poignee: FileSystemDirectoryHandle };

function ouvrir(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    // Version 2 : classeurs ajoutés et copies de repli ; version 3 : dossiers récents ; les magasins des versions précédentes restent tels quels.
    const requete = indexedDB.open(BASE, 3);
    requete.onupgradeneeded = () => {
      for (const m of MAGASINS) if (!requete.result.objectStoreNames.contains(m)) requete.result.createObjectStore(m);
    };
    requete.onsuccess = () => resolve(requete.result);
    requete.onerror = () => reject(new Error(`Mémoire du navigateur inaccessible (IndexedDB «\u00a0${BASE}\u00a0»)\u00a0: ${requete.error?.message}`));
  });
}

/** Une requête dans une transaction ; son résultat est rendu une fois la transaction achevée, donc écrite. */
async function operer<T>(magasin: Magasin, quoi: string, action: (magasin: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const base = await ouvrir();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = base.transaction(magasin, "readwrite");
      const requete = action(transaction.objectStore(magasin));
      transaction.oncomplete = () => resolve(requete.result);
      transaction.onerror = () => reject(new Error(`${quoi}\u00a0: ${transaction.error?.message}`));
      transaction.onabort = () => reject(new Error(`${quoi}\u00a0: transaction abandonnée (${transaction.error?.message})`));
    });
  } finally {
    base.close();
  }
}

/** Retient le chemin (mode « chemin ») ou la poignée du dossier (mode « choix ») ; un dossier de fichiers déposés ne se retient pas. */
export async function retenirDossier(dossier: Dossier): Promise<void> {
  if (dossier.mode === "fichiers") return;
  let retenu: Retenu;
  if (dossier.mode === "choix") {
    if (!("poignee" in dossier) || !(dossier.poignee instanceof FileSystemDirectoryHandle)) throw new Error(`Dossier «\u00a0${dossier.libelle}\u00a0» sans poignée\u00a0: il ne vient pas de dossierParChoix.`);
    retenu = { mode: "choix", poignee: dossier.poignee };
  } else {
    if (!("chemin" in dossier) || typeof dossier.chemin !== "string") throw new Error(`Dossier «\u00a0${dossier.libelle}\u00a0» sans chemin\u00a0: il ne vient pas de dossierParChemin.`);
    retenu = { mode: "chemin", chemin: dossier.chemin };
  }
  await operer("dossier", `Dossier «\u00a0${dossier.libelle}\u00a0» non retenu`, (m) => m.put(retenu, "dossier"));
}

/** Dossier retenu à la session précédente ; en mode « choix », l'accès se redemande à la première lecture, qui doit suivre un clic. */
export async function dossierRetenu(): Promise<Dossier | null> {
  const retenu = await operer<Retenu | undefined>("dossier", "Dossier retenu illisible", (m) => m.get("dossier"));
  if (!retenu) return null;
  return retenu.mode === "chemin" ? dossierParChemin(retenu.chemin) : dossierParPoignee(retenu.poignee);
}

/** Brouillon de la revue, rangé sous `cle` (nom du classeur principal). */
export async function garderBrouillon(cle: string, revue: Revue): Promise<void> {
  await operer("brouillons", `Brouillon «\u00a0${cle}\u00a0» non gardé`, (m) => m.put(revue, cle));
}

export async function lireBrouillon(cle: string): Promise<Revue | null> {
  return (await operer<Revue | undefined>("brouillons", `Brouillon «\u00a0${cle}\u00a0» illisible`, (m) => m.get(cle))) ?? null;
}

export async function effacerBrouillon(cle: string): Promise<void> {
  await operer("brouillons", `Brouillon «\u00a0${cle}\u00a0» non effacé`, (m) => m.delete(cle));
}

/** Retient les poignées des classeurs ajoutés (ceux qui en ont une) : ils se retrouvent à la session suivante, l'accès redemandé d'un clic. */
export async function retenirAjouts(ajoutes: ClasseurAjoute[]): Promise<void> {
  const poignees = ajoutes.flatMap((a) => (a.poignee ? [a.poignee] : []));
  await operer("ajouts", "Classeurs ajoutés non retenus", (m) => m.put(poignees, "ajouts"));
}

/** Poignées des classeurs ajoutés à la session précédente ; leur lecture redemande l'accès, après un clic. */
export async function ajoutsRetenus(): Promise<PoigneeAjout[]> {
  return (await operer<PoigneeAjout[] | undefined>("ajouts", "Classeurs ajoutés retenus illisibles", (m) => m.get("ajouts"))) ?? [];
}

/** Copie de repli d'un classeur ajouté avant son écriture, numérotée et datée, jamais remplacée. */
export async function garderCopie(nom: string, octets: Uint8Array): Promise<void> {
  const date = new Date().toISOString();
  const cles = await operer<IDBValidKey[]>("copies", `Copie de «\u00a0${nom}\u00a0» non gardée`, (m) => m.getAllKeys());
  const rang = 1 + cles.filter((c) => String(c).startsWith(`${nom}|`)).length;
  await operer("copies", `Copie de «\u00a0${nom}\u00a0» non gardée`, (m) => m.add({ nom, date, octets }, `${nom}|${date}|v${rang}`));
}

/** Dossiers récents de l'accueil, dans l'ordre où ils s'affichent. */
export async function lireRecents(): Promise<DossierRecent[]> {
  return (await operer<DossierRecent[] | undefined>("recents", "Dossiers récents illisibles", (m) => m.get("recents"))) ?? [];
}

export async function ecrireRecents(liste: DossierRecent[]): Promise<void> {
  await operer("recents", "Dossiers récents non retenus", (m) => m.put(liste, "recents"));
}

/** Copie de repli d'un classeur ajouté, gardée dans le navigateur avant une écriture par sa poignée. */
export interface CopieDeRepli { cle: string; nom: string; date: string; taille: number }

/** Copies de repli d'un classeur ajouté, la plus récente d'abord. */
export async function copiesDe(nom: string): Promise<CopieDeRepli[]> {
  const cles = (await operer<IDBValidKey[]>("copies", `Copies de «\u00a0${nom}\u00a0» illisibles`, (m) => m.getAllKeys())).map(String).filter((c) => c.startsWith(`${nom}|`));
  const copies = await Promise.all(cles.map(async (cle) => {
    const copie = await operer<{ date: string; octets: Uint8Array } | undefined>("copies", `Copie «\u00a0${cle}\u00a0» illisible`, (m) => m.get(cle));
    return { cle, nom, date: copie?.date ?? "", taille: copie?.octets.length ?? 0 };
  }));
  return copies.sort((a, b) => b.date.localeCompare(a.date));
}

export async function lireCopie(cle: string): Promise<Uint8Array> {
  const copie = await operer<{ octets: Uint8Array } | undefined>("copies", `Copie «\u00a0${cle}\u00a0» illisible`, (m) => m.get(cle));
  if (!copie) throw new Error(`Copie «\u00a0${cle}\u00a0» absente de la mémoire du navigateur.`);
  return copie.octets;
}
