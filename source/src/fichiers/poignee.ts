// Dossier choisi dans la fenêtre du système (File System Access) : lecture, écriture avec copie de repli dans _backup, autorisation redemandée d'une session à l'autre.
import type { Dossier, EntreeDossier } from "../types";
import { CLASSEUR, messageBrut, nomDeRepli, retenir } from "./liste";

/** Ce que l'écriture demande à un dossier : une part de FileSystemDirectoryHandle, imitée dans les essais. */
export interface Repertoire {
  getFileHandle(nom: string, options?: { create?: boolean }): Promise<PoigneeFichier>;
  getDirectoryHandle(nom: string, options?: { create?: boolean }): Promise<Repertoire>;
  removeEntry(nom: string): Promise<void>;
  values(): AsyncIterable<{ name: string }>;
}

/** Flux d'écriture : rien n'atteint le fichier avant `close`, qui le remplace d'un coup ; `abort` l'abandonne sans y toucher. */
export interface Flux { write(octets: Uint8Array<ArrayBuffer>): Promise<void>; close(): Promise<void>; abort(raison?: unknown): Promise<void> }

export interface PoigneeFichier {
  getFile(): Promise<File>;
  createWritable(): Promise<Flux>;
}

/** Dossier choisi : la poignée le suit pour être retenue d'une session à l'autre. */
export interface DossierChoisi extends Dossier { poignee: FileSystemDirectoryHandle }

interface Copie { repli: Repertoire; nom: string }

async function fichierExistant(dossier: Repertoire, nom: string): Promise<File | null> {
  try {
    return await (await dossier.getFileHandle(nom)).getFile();
  } catch (e) {
    if (e instanceof DOMException && e.name === "NotFoundError") return null;
    throw new Error(`Lecture de « ${nom} » impossible avant l'écriture : ${messageBrut(e)}`);
  }
}

async function copierDeRepli(dossier: Repertoire, nom: string, actuel: File): Promise<Copie> {
  let copie = "";
  try {
    const repli = await dossier.getDirectoryHandle("_backup", { create: true });
    const existants: string[] = [];
    for await (const entree of repli.values()) existants.push(entree.name);
    copie = nomDeRepli(nom, existants, new Date());
    const poignee = await repli.getFileHandle(copie, { create: true });
    const flux = await poignee.createWritable();
    await flux.write(new Uint8Array(await actuel.arrayBuffer()));
    await flux.close();
    const taille = (await poignee.getFile()).size;
    if (taille !== actuel.size) throw new Error(`copie de ${taille} octets pour ${actuel.size}`);
    return { repli, nom: copie };
  } catch (e) {
    throw new Error(`Copie de repli impossible pour « ${nom} »${copie && ` (_backup\\${copie})`} : rien n'a été écrit. ${messageBrut(e)}`);
  }
}

/** Refus d'écriture ; un classeur ouvert dans Excel fait échouer la fermeture du flux par InvalidStateError (vu en réel). */
function refus(nom: string, actuel: File | null, e: unknown): Error {
  const excel = actuel !== null && e instanceof DOMException && e.name === "InvalidStateError";
  return new Error(`Écriture refusée : « ${nom} »${excel ? " est ouvert dans Excel." : ""} ${messageBrut(e)}`);
}

/** Écriture dans le dossier : un fichier existant est copié dans `_backup` (taille vérifiée) avant d'être remplacé ; sans copie, pas d'écriture ; sans écriture, pas de copie. */
export function ecrireAvecRepli(dossier: Repertoire): (nom: string, octets: Uint8Array) => Promise<void> {
  return async (nom, octets) => {
    const actuel = await fichierExistant(dossier, nom);
    // Le fichier n'est remplacé qu'à `close` (norme File System : écriture dans un fichier temporaire, remplacement atomique à la fermeture). Ordre : flux ouvert et rempli, copie, fermeture.
    let flux: Flux;
    try {
      flux = await (await dossier.getFileHandle(nom, { create: true })).createWritable();
      await flux.write(new Uint8Array(octets));
    } catch (e) {
      throw refus(nom, actuel, e);
    }
    let copie: Copie | null = null;
    if (actuel) {
      try {
        copie = await copierDeRepli(dossier, nom, actuel);
      } catch (e) {
        await flux.abort(e);
        throw e;
      }
    }
    try {
      await flux.close();
    } catch (e) {
      // Le verrou d'Excel ne tombe qu'ici, après la copie : rien n'a été écrit, la copie que l'on vient de faire est retirée, elle seule (jamais une copie plus ancienne).
      const erreur = refus(nom, actuel, e);
      if (copie) await retirer(copie, erreur);
      throw erreur;
    }
  };
}

async function retirer(copie: Copie, refusEcriture: Error): Promise<void> {
  try {
    await copie.repli.removeEntry(copie.nom);
  } catch (e) {
    throw new Error(`${refusEcriture.message} La copie de repli inutile _backup\\${copie.nom} n'a pas pu être retirée : ${messageBrut(e)}`);
  }
}

/** Autorisation acquise au choix du dossier ; à la session suivante, elle se redemande, ce qui exige un clic de l'utilisateur. */
async function autoriser(poignee: FileSystemDirectoryHandle): Promise<void> {
  if ((await poignee.queryPermission({ mode: "readwrite" })) === "granted") return;
  const reponse = await poignee.requestPermission({ mode: "readwrite" });
  if (reponse !== "granted") throw new Error(`Accès au dossier « ${poignee.name} » refusé (${reponse}).`);
}

async function entrees(poignee: FileSystemDirectoryHandle): Promise<EntreeDossier[]> {
  const liste: EntreeDossier[] = [];
  try {
    for await (const entree of poignee.values()) {
      if (entree.kind !== "file") continue;
      const fichier = await entree.getFile();
      liste.push({ nom: fichier.name, taille: fichier.size, modifie: fichier.lastModified });
    }
  } catch (e) {
    throw new Error(`Lecture du dossier « ${poignee.name} » impossible : ${messageBrut(e)}`);
  }
  return liste;
}

export function dossierParPoignee(poignee: FileSystemDirectoryHandle): DossierChoisi {
  const ecrire = ecrireAvecRepli(poignee);
  return {
    libelle: poignee.name,
    mode: "choix",
    poignee,
    lister: async () => {
      await autoriser(poignee);
      return retenir(await entrees(poignee));
    },
    lire: async (nom) => {
      await autoriser(poignee);
      try {
        return new Uint8Array(await (await (await poignee.getFileHandle(nom)).getFile()).arrayBuffer());
      } catch (e) {
        throw new Error(`Lecture refusée : « ${nom} » dans « ${poignee.name} » : ${messageBrut(e)}`);
      }
    },
    ecrire: async (nom, octets) => {
      await autoriser(poignee);
      await ecrire(nom, octets);
    },
  };
}

export async function dossierParChoix(): Promise<Dossier> {
  return dossierParPoignee(await window.showDirectoryPicker({ mode: "readwrite" }));
}

/** Rend un dossier qui lit comme avant et écrit par le dossier choisi ; refuse un dossier où manque un des classeurs listés. Sans classeur listé, rien à vérifier : le libellé le dit. */
export async function autoriserEcriture(dossier: Dossier): Promise<Dossier> {
  const poignee = await window.showDirectoryPicker({ mode: "readwrite" });
  const classeurs = (await dossier.lister()).filter((e) => CLASSEUR.test(e.nom));
  const presents = new Set((await entrees(poignee)).map((e) => e.nom.toLocaleLowerCase("fr")));
  const manquants = classeurs.filter((e) => !presents.has(e.nom.toLocaleLowerCase("fr"))).map((e) => `« ${e.nom} »`);
  if (manquants.length) throw new Error(`Le dossier choisi « ${poignee.name} » n'est pas celui des classeurs (« ${dossier.libelle} ») : il n'y a pas ${manquants.join(", ")}.`);
  const libelle = classeurs.length ? dossier.libelle : `${dossier.libelle} (écriture dans « ${poignee.name} », non vérifié : aucun classeur listé)`;
  return { ...dossier, libelle, ecrire: ecrireAvecRepli(poignee) };
}
