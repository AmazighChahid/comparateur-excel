// Classeurs ajoutés à la liste de l'accueil (glisser-déposer, choix de fichiers) : tri des fichiers reçus, fusion avec la liste du dossier ouvert en un seul Dossier.
import type { Dossier, EntreeDossier } from "../types";
import { CLASSEUR, messageBrut, retenir } from "./liste";

/** Ce que l'écriture et la relecture demandent à la poignée d'un fichier : une part de FileSystemFileHandle, imitée dans les essais. */
export interface PoigneeAjout {
  name: string;
  getFile(): Promise<File>;
  createWritable(): Promise<{ write(octets: Uint8Array<ArrayBuffer>): Promise<void>; close(): Promise<void>; abort(raison?: unknown): Promise<void> }>;
  queryPermission?(options: { mode: "read" | "readwrite" }): Promise<PermissionState>;
  requestPermission?(options: { mode: "read" | "readwrite" }): Promise<PermissionState>;
}

/** Classeur ajouté : son fichier (lu au dépôt) ou sa poignée (rendue par le navigateur quand il le permet : écriture de la revue, retour à la session suivante) ; `origine` : dossier d'origine s'il est connu. */
export interface ClasseurAjoute { nom: string; taille: number; modifie: number; origine: string | null; fichier: File | null; poignee: PoigneeAjout | null }

/** Fichiers reçus triés : classeurs pris, fichiers refusés (pas un classeur .xlsx ou .xlsm, ou nom déjà pris par un autre fichier), doublons écartés (même nom, même taille, même date). */
export interface TriAjouts { pris: ClasseurAjoute[]; refuses: { nom: string; motif: string }[]; doublons: string[] }

const memeNom = (a: string, b: string) => a.toLocaleLowerCase("fr") === b.toLocaleLowerCase("fr");

/** Trie les fichiers reçus face à la liste affichée (dossier et classeurs déjà ajoutés). */
export function trierAjouts(recus: ClasseurAjoute[], liste: EntreeDossier[]): TriAjouts {
  const tri: TriAjouts = { pris: [], refuses: [], doublons: [] };
  for (const r of recus) {
    const deja = [...liste, ...tri.pris].find((e) => memeNom(e.nom, r.nom));
    if (!CLASSEUR.test(r.nom)) tri.refuses.push({ nom: r.nom, motif: "pas un classeur .xlsx ou .xlsm" });
    else if (deja && deja.taille === r.taille && deja.modifie === r.modifie) tri.doublons.push(r.nom);
    else if (deja) tri.refuses.push({ nom: r.nom, motif: "un autre classeur du même nom est déjà dans la liste" });
    else tri.pris.push(r);
  }
  return tri;
}

/** Contenu d'un classeur ajouté : le fichier reçu tant qu'il se lit (le navigateur le refuse s'il a changé sur le disque), sinon la poignée, accès redemandé au besoin. */
async function contenu(a: ClasseurAjoute): Promise<File> {
  if (a.fichier) {
    try {
      await a.fichier.slice(0, 1).arrayBuffer();
      return a.fichier;
    } catch (e) {
      if (!a.poignee) throw new Error(`«\u00a0${a.nom}\u00a0» ne se relit plus\u00a0: il a changé ou disparu depuis son ajout. ${messageBrut(e)}`);
    }
  }
  if (a.poignee) {
    if (a.poignee.queryPermission && (await a.poignee.queryPermission({ mode: "read" })) !== "granted" && a.poignee.requestPermission && (await a.poignee.requestPermission({ mode: "read" })) !== "granted") throw new Error(`Lecture de «\u00a0${a.nom}\u00a0» non autorisée.`);
    return a.poignee.getFile();
  }
  if (a.fichier) return a.fichier;
  throw new Error(`«\u00a0${a.nom}\u00a0» ajouté sans fichier ni poignée.`);
}

/** Taille et date d'un classeur ajouté : relues par sa poignée quand l'accès est déjà accordé (surveillance du disque, comme un classeur du dossier), sinon celles de l'ajout. */
async function entreeAjout(a: ClasseurAjoute): Promise<EntreeDossier> {
  if (a.poignee && (!a.poignee.queryPermission || (await a.poignee.queryPermission({ mode: "read" })) === "granted")) {
    try {
      const fichier = await a.poignee.getFile();
      return { nom: a.nom, taille: fichier.size, modifie: fichier.lastModified };
    } catch {
      // Poignée qui ne se relit plus : taille et date de l'ajout ; l'échec se dit à la lecture du classeur, avec son motif.
    }
  }
  return { nom: a.nom, taille: a.taille, modifie: a.modifie };
}

/** Écrit dans un classeur ajouté par sa poignée, après en avoir confié la version actuelle à `garderCopie` (sans copie, pas d'écriture). */
async function ecrireAjout(a: ClasseurAjoute, octets: Uint8Array, garderCopie: (nom: string, octets: Uint8Array) => Promise<void>): Promise<void> {
  const poignee = a.poignee;
  if (!poignee) throw new Error(`«\u00a0${a.nom}\u00a0» n'a pas de poignée\u00a0: pas d'écriture.`);
  if (poignee.requestPermission && (await poignee.requestPermission({ mode: "readwrite" })) !== "granted") throw new Error(`Écriture dans «\u00a0${a.nom}\u00a0» non autorisée.`);
  const actuel = new Uint8Array(await (await poignee.getFile()).arrayBuffer());
  try {
    await garderCopie(a.nom, actuel);
  } catch (e) {
    throw new Error(`Copie de repli impossible pour «\u00a0${a.nom}\u00a0»\u00a0: rien n'a été écrit. ${messageBrut(e)}`);
  }
  const flux = await poignee.createWritable();
  try {
    await flux.write(new Uint8Array(octets));
    await flux.close();
  } catch (e) {
    await flux.abort(e).catch(() => undefined);
    throw new Error(`Écriture refusée\u00a0: «\u00a0${a.nom}\u00a0». ${messageBrut(e)}`);
  }
}

/** Droit d'écrire ce fichier-là : un dossier fusionné le dit fichier par fichier (classeur ajouté avec poignée, ou droit du dossier ouvert) ; un autre dossier, par son `ecrire`. */
export function droitEcriture(dossier: Dossier, nom: string): boolean {
  const parFichier = (dossier as Dossier & { ecritureDe?: (nom: string) => boolean }).ecritureDe;
  return dossier.ecrire !== null && (parFichier ? parFichier(nom) : true);
}

/**
 * Un seul Dossier : la liste du dossier ouvert (ou aucune) et les classeurs ajoutés, triés ensemble par date.
 * Lecture : un nom ajouté se lit par son fichier ou sa poignée. Écriture : un classeur ajouté s'écrit par sa poignée (copie de la version actuelle d'abord) ; sans poignée, pas de droit d'écriture, les replis de l'enregistrement s'appliquent.
 */
export function dossierAvecAjouts(base: Dossier | null, ajoutes: ClasseurAjoute[], garderCopie: (nom: string, octets: Uint8Array) => Promise<void>): Dossier & { ecritureDe(nom: string): boolean } {
  const ajoute = (nom: string) => ajoutes.find((a) => memeNom(a.nom, nom));
  const ecrireBase = base?.ecrire ?? null;
  const ecrireAjoute = ajoutes.some((a) => a.poignee);
  return {
    ...(base ?? {}),
    libelle: base?.libelle ?? "Classeurs ajoutés",
    mode: base?.mode ?? "fichiers",
    ecritureDe: (nom) => {
      const a = ajoute(nom);
      return a ? a.poignee !== null : ecrireBase !== null;
    },
    lister: async () => retenir([...(base ? (await base.lister()).filter((e) => !ajoute(e.nom)) : []), ...(await Promise.all(ajoutes.map(entreeAjout)))]),
    lire: async (nom) => {
      const a = ajoute(nom);
      if (!a) {
        if (!base) throw new Error(`«\u00a0${nom}\u00a0» ne fait pas partie des classeurs ajoutés.`);
        return base.lire(nom);
      }
      return new Uint8Array(await (await contenu(a)).arrayBuffer());
    },
    ecrire: ecrireBase || ecrireAjoute ? async (nom, octets) => {
      const a = ajoute(nom);
      if (a) return ecrireAjout(a, octets, garderCopie);
      if (!ecrireBase) throw new Error(`Pas de droit d'écriture dans «\u00a0${base?.libelle ?? "le dossier"}\u00a0».`);
      return ecrireBase(nom, octets);
    } : null,
  };
}
