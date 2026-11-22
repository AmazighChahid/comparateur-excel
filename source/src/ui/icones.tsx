// Jeu d'icônes au trait : grille de 24, trait de 1,75, bouts arrondis ; la coche animée des réussites.
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { transitionTrace, useMouvementReduit } from "./mouvement";

const TRACES = {
  // Navigation
  accueil: <><path d="M3.5 11 12 4l8.5 7" /><path d="M5.5 9.5V19a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1V9.5" /><path d="M10 20v-5.5h4V20" /></>,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  chevronGauche: <path d="m15 18-6-6 6-6" />,
  chevronDroite: <path d="m9 18 6-6-6-6" />,
  chevronHaut: <path d="m18 15-6-6-6 6" />,
  chevronBas: <path d="m6 9 6 6 6-6" />,
  retour: <path d="M19 12H5m6 6-6-6 6-6" />,
  suivant: <path d="M5 12h14m-6-6 6 6-6 6" />,
  fermer: <path d="M18 6 6 18M6 6l12 12" />,
  plus: <path d="M12 5v14M5 12h14" />,
  moins: <path d="M5 12h14" />,
  recherche: <><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.4-4.4" /></>,
  reglages: <><path d="M4 6h9m4 0h3M4 12h3m4 0h9M4 18h11m4 0h1" /><circle cx="15" cy="6" r="2" /><circle cx="9" cy="12" r="2" /><circle cx="17" cy="18" r="2" /></>,
  aide: <><circle cx="12" cy="12" r="8.5" /><path d="M9.7 9.4a2.4 2.4 0 0 1 4.6.9c0 1.6-2.3 2.1-2.3 3.6" /><path d="M12 17h.01" /></>,
  panneauGauche: <><rect x="3.5" y="4.5" width="17" height="15" rx="2.5" /><path d="M9.5 4.5v15" /></>,
  panneauDroit: <><rect x="3.5" y="4.5" width="17" height="15" rx="2.5" /><path d="M14.5 4.5v15" /></>,
  pleinEcran: <path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5" />,
  quitterPleinEcran: <path d="M9 4v5H4m11-5v5h5m0 6h-5v5m-6 0v-5H4" />,
  points: <path d="M5.5 12h.01M12 12h.01M18.5 12h.01" strokeWidth="2.6" />,
  pointsVerticaux: <path d="M12 5.5v.01M12 12v.01M12 18.5v.01" strokeWidth="2.6" />,
  commande: <><rect x="3.5" y="5" width="17" height="14" rx="2.5" /><path d="m7.5 10 2.5 2-2.5 2M12.5 14.5h4" /></>,
  clavier: <><rect x="2.5" y="6" width="19" height="12" rx="2.5" /><path d="M6.5 10h.01M10 10h.01M14 10h.01M17.5 10h.01M8 14.5h8" /></>,
  // Fichiers
  dossier: <path d="M3.5 7.5A1.5 1.5 0 0 1 5 6h4.2l2 2.2H19a1.5 1.5 0 0 1 1.5 1.5v7.8A1.5 1.5 0 0 1 19 19H5a1.5 1.5 0 0 1-1.5-1.5Z" />,
  dossierOuvert: <><path d="M3.5 17V7.5A1.5 1.5 0 0 1 5 6h4.2l2 2.2H17a1.5 1.5 0 0 1 1.5 1.5V11" /><path d="m3.5 17.5 2.4-5.6A1.5 1.5 0 0 1 7.3 11h13a1 1 0 0 1 .9 1.4l-2.3 5.4a2 2 0 0 1-1.8 1.2H5a1.5 1.5 0 0 1-1.5-1.5Z" /></>,
  fichier: <><path d="M14 3.5H7A1.5 1.5 0 0 0 5.5 5v14A1.5 1.5 0 0 0 7 20.5h10a1.5 1.5 0 0 0 1.5-1.5V8Z" /><path d="M14 3.5V8h4.5" /></>,
  classeur: <><path d="M14 3.5H7A1.5 1.5 0 0 0 5.5 5v14A1.5 1.5 0 0 0 7 20.5h10a1.5 1.5 0 0 0 1.5-1.5V8Z" /><path d="M14 3.5V8h4.5" /><path d="M8.5 11.5h7v6h-7ZM8.5 14.5h7M11.5 11.5v6" /></>,
  telecharger: <path d="M12 4v11m-5-4.5 5 5 5-5M5 20h14" />,
  televerser: <path d="M12 15V4M7 8.5l5-5 5 5M5 20h14" />,
  enregistrer: <><path d="M5.5 3.5h10l4 4V19a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 19V5a1.5 1.5 0 0 1 1-1.5Z" /><path d="M8 3.5v4h7v-4M7.5 20.5v-6h9v6" /></>,
  exporter: <path d="M12 14V3.5m-4 4 4-4 4 4M20 13v5.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5V13" />,
  image: <><rect x="3.5" y="4.5" width="17" height="15" rx="2" /><circle cx="9" cy="10" r="1.6" /><path d="m20.5 16-4.5-4.5-10 8" /></>,
  lien: <><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1" /><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1" /></>,
  copier: <><rect x="8.5" y="8.5" width="11" height="11" rx="2" /><path d="M15.5 8.5V6A1.5 1.5 0 0 0 14 4.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5" /></>,
  // Tableau
  tableau: <><rect x="3.5" y="4.5" width="17" height="15" rx="2" /><path d="M3.5 9.5h17M3.5 14.5h17M9.5 4.5v15" /></>,
  colonnes: <><rect x="3.5" y="4.5" width="17" height="15" rx="2" /><path d="M9.2 4.5v15M14.8 4.5v15" /></>,
  lignes: <><rect x="3.5" y="4.5" width="17" height="15" rx="2" /><path d="M3.5 9.5h17M3.5 14.5h17" /></>,
  cellule: <><rect x="3.5" y="4.5" width="17" height="15" rx="2" /><path d="M3.5 9.5h17M3.5 14.5h17M9.5 4.5v15M14.5 4.5v15" /><rect x="9.5" y="9.5" width="5" height="5" fill="currentColor" stroke="none" /></>,
  ligneAjoutee: <><rect x="3.5" y="4.5" width="17" height="15" rx="2" /><path d="M3.5 9.5h17M12 12v5M9.5 14.5h5" /></>,
  ligneSupprimee: <><rect x="3.5" y="4.5" width="17" height="15" rx="2" /><path d="M3.5 9.5h17M9.5 14.5h5" /></>,
  filtre: <path d="M4 5.5h16l-6.2 7.3v5.2l-3.6 1.8v-7Z" />,
  trier: <path d="M7 4v16m-3.5-3.5L7 20l3.5-3.5M17 20V4m-3.5 3.5L17 4l3.5 3.5" />,
  cle: <><circle cx="8" cy="15.5" r="4" /><path d="m11 12.5 8.5-8.5m-3 3 2.5 2.5m-5 0 2 2" /></>,
  zoomPlus: <><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.4-4.4M11 8.2v5.6M8.2 11h5.6" /></>,
  zoomMoins: <><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.4-4.4M8.2 11h5.6" /></>,
  versions: <><path d="M12 4 3.5 8.5 12 13l8.5-4.5Z" /><path d="m3.5 12.5 8.5 4.5 8.5-4.5M3.5 16.5 12 21l8.5-4.5" /></>,
  comparer: <path d="M4 7.5h12m-3-3 3 3-3 3M20 16.5H8m3-3-3 3 3 3" />,
  // Tendances : triangles pleins (▲ ▼ ◀ ▶) et égalité
  hausse: <path d="M12 6.5 18.5 17h-13Z" fill="currentColor" />,
  baisse: <path d="M12 17.5 5.5 7h13Z" fill="currentColor" />,
  egal: <path d="M6 9.5h12M6 14.5h12" strokeWidth="2.2" />,
  plusTot: <path d="M16.5 5.5v13L6 12Z" fill="currentColor" />,
  plusTard: <path d="M7.5 5.5v13L18 12Z" fill="currentColor" />,
  // Commentaires et états
  commentaire: <path d="M5.5 4.5h13A1.5 1.5 0 0 1 20 6v9a1.5 1.5 0 0 1-1.5 1.5h-8L6 20v-3.5h-.5A1.5 1.5 0 0 1 4 15V6a1.5 1.5 0 0 1 1.5-1.5Z" />,
  commentaireAjout: <><path d="M5.5 4.5h13A1.5 1.5 0 0 1 20 6v9a1.5 1.5 0 0 1-1.5 1.5h-8L6 20v-3.5h-.5A1.5 1.5 0 0 1 4 15V6a1.5 1.5 0 0 1 1.5-1.5Z" /><path d="M12 7.5v5.5M9.2 10.2h5.6" /></>,
  avertissement: <><path d="M10.3 4.9a2 2 0 0 1 3.4 0l7 12.1A2 2 0 0 1 19 20H5a2 2 0 0 1-1.7-3Z" /><path d="M12 9.5v4M12 16.6v.01" /></>,
  info: <><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5.5M12 7.8v.01" /></>,
  erreur: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5v5.5M12 16.3v.01" /></>,
  succes: <><circle cx="12" cy="12" r="8.5" /><path d="m8.3 12.3 2.6 2.6 4.9-5.2" /></>,
  coche: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  historique: <><path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1M3.5 4.5V9H8" /><path d="M12 8v4.5l3 1.8" /></>,
  horloge: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
  calendrier: <><rect x="3.5" y="5" width="17" height="15.5" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>,
  utilisateur: <><circle cx="12" cy="8.5" r="3.8" /><path d="M4.5 20a7.5 7.5 0 0 1 15 0" /></>,
  // Widgets
  indicateur: <><rect x="3.5" y="5" width="17" height="14" rx="2.5" /><path d="M7.5 9.5h5M7.5 15h9" /></>,
  graphiqueBarres: <path d="M4 20.5h16M6 20v-7.5h3V20m1.5 0V5h3v15m1.5 0v-5.5h3V20" />,
  courbe: <path d="M4 4v16h16M7.5 14.5l3.5-4.5 3 3 4.5-6" />,
  pont: <path d="M4 20.5h16M5.5 20V8h3v12m2-12h3v4h-3Zm5 12v-8h3v8M8.5 8h2m3 4h2" />,
  classement: <path d="M4 6h16M4 12h11M4 18h6" />,
  texte: <path d="M5 7V5h14v2M12 5v14m-2.5 0h5" />,
  tableauDeBord: <><rect x="3.5" y="3.5" width="7.5" height="7.5" rx="1.5" /><rect x="13" y="3.5" width="7.5" height="4.5" rx="1.5" /><rect x="13" y="10" width="7.5" height="10.5" rx="1.5" /><rect x="3.5" y="13" width="7.5" height="7.5" rx="1.5" /></>,
  // Formes
  rectangle: <rect x="4" y="6" width="16" height="12" rx="2" />,
  ellipse: <ellipse cx="12" cy="12" rx="8.5" ry="6.5" />,
  fleche: <path d="M5 19 19 5m-9 0h9v9" />,
  trait: <path d="M5 19 19 5" />,
  zoneTexte: <path d="M4 7V5h2m12 0h2v2m0 10v2h-2M6 19H4v-2M9 9h6m-3 0v6" />,
  // Actions courantes
  annuler: <path d="M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />,
  retablir: <path d="m15 14 5-5-5-5m5 5H9.5a5.5 5.5 0 0 0 0 11H13" />,
  supprimer: <><path d="M3.5 6h17M9 6V4h6v2m3.5 0-1 14h-11l-1-14" /><path d="M10 11v5M14 11v5" /></>,
  modifier: <path d="M15.5 4.5 19.5 8.5 8.5 19.5h-4v-4ZM13 7l4 4" />,
  presenter: <><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M12 16v4m-3.5 0h7" /><path d="M10.5 7.8v4.4l3.6-2.2Z" fill="currentColor" /></>,
  oeil: <><path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12Z" /><circle cx="12" cy="12" r="2.8" /></>,
  oeilBarre: <><path d="M10 5.7a9.7 9.7 0 0 1 2-.2c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-2.6 3.4M6.3 7.3C3.9 9 2.5 12 2.5 12s3.5 6.5 9.5 6.5a9.6 9.6 0 0 0 4.7-1.2" /><path d="M4 4l16 16M10 10a2.8 2.8 0 0 0 4 4" /></>,
  cadenas: <><rect x="5" y="10.5" width="14" height="10" rx="2" /><path d="M8.5 10.5v-3a3.5 3.5 0 0 1 7 0v3" /></>,
  epingle: <path d="M9 4.5h6m-5 0V10l-3 3.5h10L14 10V4.5m-2 9V20" />,
  drapeau: <path d="M5.5 21V4m0 .5h11.5l-2.5 4.25 2.5 4.25H5.5" />,
  poignee: <path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" strokeWidth="2.6" />,
  actualiser: <><path d="M20.5 12a8.5 8.5 0 1 1-2.5-6" /><path d="M20.5 4v4.5H16" /></>,
  soleil: <><circle cx="12" cy="12" r="4" /><path d="M12 2.5V5m0 14v2.5M2.5 12H5m14 0h2.5M5.3 5.3 7 7m10 10 1.7 1.7M5.3 18.7 7 17M17 7l1.7-1.7" /></>,
  lune: <path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5Z" />,
} satisfies Record<string, ReactNode>;

export type NomIcone = keyof typeof TRACES;
/** Noms de toutes les icônes, dans l'ordre du jeu : galerie, palette de commandes. */
export const nomsIcones: NomIcone[] = Object.keys(TRACES).filter((nom): nom is NomIcone => nom in TRACES);

/** Icône au trait, décorative : le libellé est porté par le bouton ou le texte voisin. */
export function Icone({ nom, taille = 18 }: { nom: NomIcone; taille?: number }) {
  return (
    <svg className="icone" width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {TRACES[nom]}
    </svg>
  );
}

/** Coche qui se trace : la réussite d'une action. */
export function Coche({ taille = 18 }: { taille?: number }) {
  const reduit = useMouvementReduit();
  return (
    <svg className="icone" width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <motion.path d="m5 12.5 4.5 4.5L19 7.5" initial={reduit ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={transitionTrace} />
    </svg>
  );
}
