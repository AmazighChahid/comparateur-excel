// Dossier fait des fichiers déposés sur la page ou choisis par un champ de fichiers ; lecture seule.
import type { Dossier } from "../types";
import { retenir } from "./liste";

export function dossierParFichiers(fichiers: File[]): Dossier {
  // Un champ de choix de dossier (webkitdirectory) rend aussi les fichiers des sous-dossiers : chemin relatif « dossier/fichier » seulement.
  const retenus = fichiers.filter((f) => f.webkitRelativePath.split("/").length <= 2);
  return {
    libelle: retenus.find((f) => f.webkitRelativePath)?.webkitRelativePath.split("/")[0] ?? "Fichiers déposés",
    mode: "fichiers",
    lister: async () => retenir(retenus.map((f) => ({ nom: f.name, taille: f.size, modifie: f.lastModified }))),
    lire: async (nom) => {
      const fichier = retenus.find((f) => f.name === nom);
      if (!fichier) throw new Error(`« ${nom} » ne fait pas partie des fichiers déposés.`);
      return new Uint8Array(await fichier.arrayBuffer());
    },
    ecrire: null,
  };
}
