// Module revue : état de la revue, lignes lisibles, écriture et relecture dans les onglets du classeur principal.
export { nouvelleRevue, versionSuivante, fil, statutDe, suiviDe, versJson, depuisJson } from "./etat";
export { lignesDeRevue, libelleStatut, LIBELLE_ACCEPTE, LIBELLE_SUIVI, LIBELLES_CAUSE, LIBELLES_STATUT } from "./lignes";
export { COLONNES_REVUE } from "./onglets";
export { ecrireRevue, lireRevue, retouchesDeRevue } from "./archive";
export { reprendreRevueExcel } from "./reprise";
