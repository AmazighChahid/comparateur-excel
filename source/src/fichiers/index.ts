// Accès au dossier des classeurs, quel que soit le moyen (chemin, choix, dépôt), écriture avec copie de repli, mémoire du navigateur, téléchargement.
export { lectureParCheminPossible, dossierParChemin } from "./chemin";
export { dossierParChoix, autoriserEcriture } from "./poignee";
export type { DossierChoisi } from "./poignee";
export type { DossierParChemin } from "./chemin";
export { dossierParFichiers } from "./depot";
export { choisir } from "./liste";
export { telecharger } from "./telechargement";
export { retenirDossier, dossierRetenu, garderBrouillon, lireBrouillon, effacerBrouillon, retenirAjouts, ajoutsRetenus, garderCopie, lireRecents, ecrireRecents, copiesDe, lireCopie, type CopieDeRepli } from "./memoire";
export { cheminAbrege, entreeRecente, epinglerRecent, marquerIntrouvable, noterRecent, noterRevueRecente, ordonner, PLAFOND_RECENTS, retirerRecent, rouvrirRecent, type DossierRecent } from "./recents";
export { dossierAvecAjouts, droitEcriture, trierAjouts, type ClasseurAjoute, type PoigneeAjout, type TriAjouts } from "./ajouts";
