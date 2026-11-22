// Courbe d'une ou plusieurs séries sur des versions ordonnées : la courbe se trace, puis glisse d'un jeu de données au suivant.
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { useInstantane } from "./anime";
import { Grille, Libelle } from "./axes";
import { Graphique, couleurSerie, type Cadre } from "./cadre";
import { graduationsLisibles } from "./echelle";
import { Ligne, Repere } from "./ligne";
import { Etiquette } from "./marques";
import type { Categorie, Serie } from "./modele";
import { duree, ecartCourbes, ressortFerme, ressortSouple, traceCourbe } from "./mouvement";
import { Cibles, type Colonne } from "./survol";
import { mesurer, police, tronquer } from "./texte";
import type { Point } from "./trace";

/** `formatAxe` : écriture des graduations (dans l'unité de la colonne) ; abrégées sans unité par défaut. */
interface Proprietes { series: Serie[]; points: Categorie[]; format: (n: number) => string; formatAxe?: (n: number) => string; aire?: boolean }

const nombres = (points: Categorie[]) => points.flatMap((c) => c.valeurs.filter((v): v is number => v !== null));
/** Retard d'une série à l'entrée : les courbes partent l'une après l'autre. */
const retardSerie = (k: number) => k * ecartCourbes;

function Trace({ series, points, format, formatAxe, aire = false, cadre }: Proprietes & { cadre: Cadre }) {
  const [actif, choisir] = useState<number | null>(null);
  const instantane = useInstantane(JSON.stringify([series, points, aire]), cadre.largeur, cadre.hauteur);
  const { largeur, hauteur, famille } = cadre;
  const fine = police(famille, 11), forte = police(famille, 12, 600);
  const n = series.length, m = points.length, valeurs = nombres(points);
  // Une aire part de zéro, sinon elle ment sur l'ampleur ; une courbe seule épouse ses valeurs.
  const { valeurs: ticks, libelles } = graduationsLisibles(aire ? Math.min(0, ...valeurs) : Math.min(...valeurs), aire ? Math.max(0, ...valeurs) : Math.max(...valeurs), hauteur - 34, () => 22, format, formatAxe);
  const gauche = Math.max(...libelles.map((l) => mesurer(l, fine))) + 12, haut = 12, bas = hauteur - 22;
  const y = (v: number) => bas - ((v - ticks[0]) / (ticks[ticks.length - 1] - ticks[0])) * (bas - haut);

  // Fin de chaque courbe : sa dernière valeur ; on y écrit la valeur d'une série seule, ou le nom de 2 à 4 séries s'ils ne se chevauchent pas.
  const fins = series.map((s, k) => {
    const i = points.map((c) => c.valeurs[k]).findLastIndex((v) => v !== null);
    const v = i < 0 ? null : points[i].valeurs[k];
    return v === null ? null : { k, i, v, nom: s.nom };
  });
  const hauteurs = fins.flatMap((f) => (f ? [y(f.v)] : [])).sort((a, b) => a - b);
  const nomsDirects = n >= 2 && n <= 4 && hauteurs.every((h, i) => i === 0 || h - hauteurs[i - 1] >= 14);
  const largeurFin = n === 1 ? Math.max(0, ...fins.map((f) => (f ? mesurer(format(f.v), forte) : 0))) : nomsDirects ? Math.min(120, Math.max(...series.map((s) => mesurer(s.nom, fine)))) : 0;
  const droite = largeur - (largeurFin ? largeurFin + 16 : 8);
  const pas = m > 1 ? (droite - gauche - 16) / (m - 1) : droite - gauche;
  const x = (i: number) => (m > 1 ? gauche + 8 + i * pas : (gauche + droite) / 2);
  const largeurLibelle = Math.max(...points.map((c) => mesurer(c.libelle, fine)));
  // Libellés de versions : un sur `saut` quand ils ne tiennent pas tous côte à côte.
  const saut = largeurLibelle + 12 <= pas ? 1 : Math.ceil((Math.min(largeurLibelle, 100) + 12) / pas);
  const coupe = pas * saut - 12;
  const reperes = m <= 24;

  const colonnes: Colonne[] = points.map((c, i) => {
    const debut = i === 0 ? gauche : (x(i - 1) + x(i)) / 2, fin = i === m - 1 ? droite : (x(i) + x(i + 1)) / 2;
    const ys = c.valeurs.flatMap((v) => (v === null ? [] : [y(v)]));
    return {
      cle: c.libelle,
      zone: { x: debut, y: haut - 8, largeur: fin - debut, hauteur: bas - haut + 8 },
      ancre: { x: x(i), y: Math.min(bas, ...ys) - 12, largeur: 0, hauteur: 0 },
      titre: c.libelle,
      lignes: series.map((s, k) => {
        const v = c.valeurs[k];
        return { nom: s.nom, valeur: v === null ? "Sans valeur" : format(v), couleur: couleurSerie(k) };
      }),
    };
  });

  return (
    <>
      <Grille valeurs={ticks} libelles={libelles} position={y} debut={gauche} fin={droite} horizontal={false} instantane={instantane} />
      <AnimatePresence>
        {actif !== null && <motion.line key="reticule" className="g-reticule" x1={0} x2={0} y1={haut - 4} y2={bas} initial={{ opacity: 0, x: x(actif) }} animate={{ opacity: 1, x: x(actif) }} exit={{ opacity: 0 }} transition={{ x: ressortFerme, opacity: { duration: duree.rapide } }} />}
      </AnimatePresence>
      <AnimatePresence>
        {series.map((s, k) => (
          <Ligne key={s.nom} points={points.map((c, i): Point => {
            const v = c.valeurs[k];
            return { cle: c.libelle, x: x(i), y: v === null ? null : y(v) };
          })} couleur={couleurSerie(k)} aire={aire} voile={n > 1 ? 0.1 : 0.2} fond={y(Math.max(0, ticks[0]))} largeur={largeur} hauteur={hauteur} retard={retardSerie(k)} instantane={instantane} />
        ))}
      </AnimatePresence>
      <AnimatePresence>
        {series.flatMap((s, k) =>
          points.flatMap((c, i) => {
            const v = c.valeurs[k];
            if (v === null || (!reperes && fins[k]?.i !== i)) return [];
            return [<Repere key={`${s.nom}|${c.libelle}`} x={x(i)} y={y(v)} couleur={couleurSerie(k)} actif={actif === i} retard={retardSerie(k) + traceCourbe * 0.6 * (m > 1 ? i / (m - 1) : 0)} instantane={instantane} />];
          }),
        )}
      </AnimatePresence>
      <AnimatePresence>
        {fins.map((f) => {
          if (!f) return null;
          if (n === 1) return <Etiquette key={f.nom} x={x(f.i) + 10} y={y(f.v) + 4} depart={[x(f.i) + 10, y(f.v) + 4]} valeur={f.v} format={format} ancre="start" famille={famille} retard={traceCourbe * 0.5} instantane={instantane} />;
          if (!nomsDirects) return null;
          return (
            <motion.text key={f.nom} className="g-nom" initial={{ opacity: 0, x: x(f.i) + 10, y: y(f.v) + 4 }} animate={{ opacity: 1, x: x(f.i) + 10, y: y(f.v) + 4 }} exit={{ opacity: 0 }} transition={{ x: ressortSouple, y: ressortSouple, opacity: { duration: duree.standard, delay: retardSerie(f.k) + traceCourbe } }}>
              {tronquer(f.nom, 120, fine)}
            </motion.text>
          );
        })}
      </AnimatePresence>
      <AnimatePresence>
        {points.map((c, i) => (i % saut === 0 ? <Libelle key={c.libelle} x={x(i)} y={bas + 16} texte={tronquer(c.libelle, coupe, fine)} complet={c.libelle} ancre="middle" instantane={instantane} /> : null))}
      </AnimatePresence>
      <Cibles colonnes={colonnes} actif={actif} choisir={choisir} />
    </>
  );
}

/** Courbe d'une ou plusieurs séries sur des versions ordonnées ; `aire` : aire en dégradé sous chaque courbe. */
export function Courbe(props: Proprietes) {
  const { series, points } = props;
  const etiquette = `Courbe sur ${points.length} versions, ${series.length > 1 ? "séries " : ""}${series.map((s) => s.nom).join(", ")}`;
  return (
    <Graphique etiquette={etiquette} legende={series.map((s, i) => ({ nom: s.nom, couleur: couleurSerie(i) }))} forme="trait" vide={nombres(points).length === 0}>
      {(cadre) => <Trace {...props} cadre={cadre} />}
    </Graphique>
  );
}
