// Courbe miniature sans axes, pour la mini-carte et les indicateurs : se trace à l'entrée, glisse quand les valeurs changent.
import { useCadre } from "./cadre";
import { useInstantane } from "./anime";
import { abreger } from "./echelle";
import { Ligne, Repere } from "./ligne";
import { couleurTon, type Ton } from "./modele";
import { traceCourbe } from "./mouvement";
import type { Point } from "./trace";

/** Marge autour du tracé : le repère de fin et son anneau y tiennent. */
const marge = 4;

function Trace({ valeurs, couleur, largeur, hauteur }: { valeurs: (number | null)[]; couleur: string; largeur: number; hauteur: number }) {
  const instantane = useInstantane(JSON.stringify(valeurs), largeur, hauteur);
  const nombres = valeurs.filter((v): v is number => v !== null);
  const min = Math.min(...nombres), max = Math.max(...nombres), m = valeurs.length;
  const y = (v: number) => (max === min ? hauteur / 2 : marge + ((max - v) / (max - min)) * (hauteur - 2 * marge));
  const x = (i: number) => (m > 1 ? marge + (i * (largeur - 2 * marge)) / (m - 1) : largeur / 2);
  const points = valeurs.map((v, i): Point => ({ cle: String(i), x: x(i), y: v === null ? null : y(v) }));
  const fin = valeurs.findLastIndex((v) => v !== null);
  const derniere = valeurs[fin];
  return (
    <svg width={largeur} height={hauteur} aria-hidden="true">
      <Ligne points={points} couleur={couleur} aire fond={hauteur} largeur={largeur} hauteur={hauteur} retard={0} instantane={instantane} />
      {derniere !== null && <Repere x={x(fin)} y={y(derniere)} couleur={couleur} actif={false} retard={traceCourbe * 0.9} instantane={instantane} />}
    </svg>
  );
}

/** Courbe miniature sans axes : mini-carte, indicateur ; sans `largeur`, elle prend celle de son conteneur. */
export function Etincelle({ valeurs, ton, largeur, hauteur = 28 }: { valeurs: (number | null)[]; ton?: Ton; largeur?: number; hauteur?: number }) {
  const [ref, cadre] = useCadre();
  const nombres = valeurs.filter((v): v is number => v !== null);
  const etendue = largeur ?? cadre.largeur;
  const etiquette = nombres.length ? `Tendance sur ${valeurs.length} valeurs, de ${abreger(nombres[0])} à ${abreger(nombres[nombres.length - 1])}` : "Pas de tendance";
  return (
    <div ref={ref} className="g-etincelle" style={{ width: largeur ?? "100%", height: hauteur }} role="img" aria-label={etiquette}>
      {nombres.length === 0 ? <span className="g-etincelle-vide">—</span> : etendue > 0 && <Trace valeurs={valeurs} couleur={ton ? couleurTon[ton] : "var(--g-serie-1)"} largeur={etendue} hauteur={hauteur} />}
    </div>
  );
}
