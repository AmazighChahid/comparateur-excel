// Tableau façon Excel : seule porte d'entrée du composant et de son contrat.
export type { CibleMenu, Decor, EntreeTableur, EtatTableau, LigneAffichee, PoigneeTableau, Position, ProprietesTableau, Rectangle, StatsSelection } from "./contrat";
export { Statistiques } from "./BarreEtat";
export { TableauExcel } from "./TableauExcel";
export type { VueTableur } from "./vue";
export { filtrer } from "./modele";
export { bornesPeriode, isoDe, libelleRegle, serieDe, testeur, type Testeur } from "./regles";
