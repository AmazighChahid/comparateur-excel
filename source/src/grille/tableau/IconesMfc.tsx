// Jeux d'icônes de la mise en forme conditionnelle, dessinés en SVG comme Excel : flèches, feux, panneaux, symboles, drapeaux ; jeu inconnu : pastilles.
import type { ReactNode } from "react";

// Couleurs des icônes d'Excel 365, relevées sur sa capture : elles appartiennent au classeur, pas à l'habillage.
const VERT = "#5FA28B", JAUNE = "#EDC17E", ROUGE = "#D6532F", NOIR = "#3A3A3A", GRIS = "#8C8C8C";

/** Couleurs du rang 0 (le plus bas) au plus haut, selon le nombre d'icônes. */
const tons = (sur: number): string[] => (sur === 3 ? [ROUGE, JAUNE, VERT] : sur === 4 ? [ROUGE, JAUNE, JAUNE, VERT] : [ROUGE, JAUNE, JAUNE, JAUNE, VERT]);
/** Orientation des flèches, du rang 0 (vers le bas) au plus haut (vers le haut), en degrés depuis le haut. */
const ANGLES: Record<number, number[]> = { 3: [180, 90, 0], 4: [180, 135, 45, 0], 5: [180, 135, 90, 45, 0] };

const fleche = (couleur: string, angle: number) => <path d="M8 1.5 14 8.2H10.2V14.5H5.8V8.2H2Z" fill={couleur} transform={`rotate(${angle} 8 8)`} />;
const rond = (couleur: string, bord?: string) => <circle cx="8" cy="8" r={bord ? 6 : 6.5} fill={couleur} stroke={bord} strokeWidth={bord ? 1.5 : 0} />;
const drapeau = (couleur: string) => (
  <>
    <path d="M3.5 1.5V14.5" stroke={NOIR} strokeWidth="1.4" />
    <path d="M4.2 2H13L10.6 5.2 13 8.4H4.2Z" fill={couleur} />
  </>
);
const VALIDE = "M4.6 8.3 7 10.6 11.6 5.6", ALERTE = "M8 4V9M8 11.2V11.4", REFUS = "M5.3 5.3 10.7 10.7M10.7 5.3 5.3 10.7";
function symbole(couleur: string, trace: string, cercle: boolean) {
  if (!cercle) return <path d={trace} stroke={couleur} strokeWidth="2.6" strokeLinecap="round" fill="none" />;
  return (
    <>
      {rond(couleur)}
      <path d={trace} stroke="#FFFFFF" strokeWidth="1.9" strokeLinecap="round" fill="none" />
    </>
  );
}
const panneau = (rang: number) => [<path key="l" d="M8 1.5 14.5 8 8 14.5 1.5 8Z" fill={ROUGE} />, <path key="t" d="M8 2 15 14H1Z" fill={JAUNE} />, rond(VERT)][rang];

/** Pastille d'un jeu inconnu : rouge au rang le plus bas, vert au plus haut. */
const pastille = (rang: number, sur: number) => rond(sur < 2 ? JAUNE : [ROUGE, JAUNE, VERT][Math.round((rang / (sur - 1)) * 2)]);

function dessin(jeu: string, rang: number, sur: number): ReactNode {
  const couleur = tons(sur)[rang];
  if (/Arrows/.test(jeu) && ANGLES[sur]) return fleche(/Gray/.test(jeu) ? GRIS : couleur, ANGLES[sur][rang]);
  if (jeu === "4TrafficLights") return rond([NOIR, ROUGE, JAUNE, VERT][rang]);
  if (/TrafficLights/.test(jeu) && sur === 3) return rond(couleur, /2$/.test(jeu) ? NOIR : undefined);
  if (jeu === "3Signs") return panneau(rang);
  if (/^3Symbols2?$/.test(jeu)) return symbole(couleur, [REFUS, ALERTE, VALIDE][rang], jeu === "3Symbols");
  if (jeu === "3Flags") return drapeau(couleur);
  return pastille(rang, sur);
}

/** Icône d'une cellule ; `rang` 0 = la plus basse, sur `sur` icônes. */
export function IconeMfc({ jeu, rang, sur, taille }: { jeu: string; rang: number; sur: number; taille: number }) {
  return (
    <svg className="te-icone" width={taille} height={taille} viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      {dessin(jeu, rang, sur)}
    </svg>
  );
}
