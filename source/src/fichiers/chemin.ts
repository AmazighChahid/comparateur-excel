// Dossier lu par son chemin : la page, ouverte depuis le disque, lit file:/// quand Edge est lancé avec --allow-file-access-from-files.
import type { Dossier } from "../types";
import { lirePageListe, messageBrut, nettoyer, retenir, urlDuDossier } from "./liste";

/** Vrai si la page lit file:/// : page ouverte depuis le disque, dans un Edge lancé avec --allow-file-access-from-files. */
export async function lectureParCheminPossible(): Promise<boolean> {
  if (location.protocol !== "file:") return false;
  // Sans l'option, fetch d'une URL file:/// est rejeté : c'est la réponse « non », pas une panne.
  return fetch(location.href).then(() => true, () => false);
}

async function lireUrl(url: string, quoi: string): Promise<Response> {
  try {
    return await fetch(url);
  } catch (e) {
    throw new Error(`Lecture refusée : ${quoi} (${url}) : ${messageBrut(e)}`);
  }
}

/** Dossier lu par son chemin : le chemin nettoyé le suit pour être retenu, quel que soit son libellé. */
export interface DossierParChemin extends Dossier { chemin: string }

/** Dossier par son chemin Windows collé (guillemets et barre finale tolérés) ; lecture seule. Le chemin est vérifié tout de suite : un dossier introuvable se signale au collage. */
export async function dossierParChemin(chemin: string): Promise<DossierParChemin> {
  const libelle = nettoyer(chemin);
  const url = urlDuDossier(chemin);
  const lister = async () => {
    const page = await (await lireUrl(url, `dossier « ${libelle} »`)).text();
    try {
      return retenir(lirePageListe(page));
    } catch (e) {
      throw new Error(`Ce chemin n'est pas un dossier lisible : ${libelle} (${messageBrut(e)})`);
    }
  };
  await lister();
  return {
    libelle,
    mode: "chemin",
    chemin: libelle,
    lister,
    lire: async (nom) => new Uint8Array(await (await lireUrl(url + encodeURIComponent(nom), `« ${nom} » dans « ${libelle} »`)).arrayBuffer()),
    ecrire: null,
  };
}
