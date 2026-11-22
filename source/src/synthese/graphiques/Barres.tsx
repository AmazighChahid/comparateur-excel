// Barres groupées par catégorie, une barre par série ; verticales, ou horizontales pour des libellés longs.
import { AnimatePresence } from "motion/react";
import { useState } from "react";
import { useInstantane } from "./anime";
import { Grille, Libelle } from "./axes";
import { Graphique, couleurSerie, type Cadre } from "./cadre";
import { graduationsLisibles } from "./echelle";
import { Barre, Etiquette } from "./marques";
import type { Categorie, Serie } from "./modele";
import { retardCascade } from "./mouvement";
import { Bande, Cibles, type Colonne } from "./survol";
import { mesurer, police, tronquer } from "./texte";

/** `formatAxe` : écriture des graduations (dans l'unité de la colonne) ; abrégées sans unité par défaut. */
interface Proprietes { series: Serie[]; categories: Categorie[]; format: (n: number) => string; formatAxe?: (n: number) => string; horizontal?: boolean }

const nombres = (categories: Categorie[]) => categories.flatMap((c) => c.valeurs.filter((v): v is number => v !== null));

function Trace({ series, categories, format, formatAxe, horizontal = false, cadre }: Proprietes & { cadre: Cadre }) {
  const [actif, choisir] = useState<number | null>(null);
  const instantane = useInstantane(JSON.stringify([series, categories, horizontal]), cadre.largeur, cadre.hauteur);
  const { largeur, hauteur, famille } = cadre;
  const fine = police(famille, 11), forte = police(famille, 12, 600);
  const n = series.length, m = categories.length, valeurs = nombres(categories);
  const min = Math.min(0, ...valeurs), max = Math.max(0, ...valeurs);
  const largeurLibelle = Math.max(...categories.map((c) => mesurer(c.libelle, fine)));
  // Valeur au bout des barres : une seule série, sinon l'axe et l'infobulle la portent.
  const textes = n === 1 ? categories.map((c) => (c.valeurs[0] === null ? "" : format(c.valeurs[0]))) : [];
  const largeurTexte = Math.max(0, ...textes.map((t) => mesurer(t, forte)));

  // Géométrie : `a` en travers des barres, `v` le long des valeurs.
  // Horizontal : la colonne des libellés cède la place au tracé, qui garde 56 px au moins.
  let gauche: number, droite: number, haut: number, bas: number, rotation = 0, coupe: number, ticks: number[], libelles: string[];
  if (horizontal) {
    droite = largeur - (n === 1 ? largeurTexte + 10 : 16);
    coupe = Math.max(0, Math.min(largeurLibelle, largeur * 0.32, droite - 72));
    gauche = coupe + 16;
    haut = 4;
    bas = hauteur - 24;
    ({ valeurs: ticks, libelles } = graduationsLisibles(min, max, droite - gauche, (l) => mesurer(l, fine), format, formatAxe));
  } else {
    ({ valeurs: ticks, libelles } = graduationsLisibles(min, max, hauteur - 44, () => 22, format, formatAxe));
    gauche = Math.max(...libelles.map((l) => mesurer(l, fine))) + 12;
    droite = largeur - 4;
    haut = n === 1 ? 22 : 10;
    const bande = (droite - gauche) / m;
    coupe = largeurLibelle <= bande - 8 || bande >= 56 ? bande - 8 : Math.min(largeurLibelle, 120, hauteur * 0.3);
    rotation = largeurLibelle <= bande - 8 || bande >= 56 ? 0 : -35;
    bas = hauteur - (rotation ? coupe * Math.sin(Math.PI / 180 * 35) + 20 : 22);
  }
  const [aDebut, aFin, vDebut, vFin] = horizontal ? [haut, bas, gauche, droite] : [gauche, droite, bas, haut];
  const bande = (aFin - aDebut) / m;
  const epaisseur = Math.max(2, Math.min(24, (bande * 0.72 - 2 * (n - 1)) / n)), groupe = n * epaisseur + 2 * (n - 1);
  const pos = (v: number) => vDebut + ((v - ticks[0]) / (ticks[ticks.length - 1] - ticks[0])) * (vFin - vDebut);
  const centre = (i: number) => aDebut + bande * (i + 0.5);
  const etiquettesVisibles = n === 1 && (horizontal || largeurTexte <= bande - 4);
  const sens = horizontal ? 1 : -1;

  const colonnes: Colonne[] = categories.map((c, i) => {
    const bouts = c.valeurs.map((v) => pos(v ?? 0));
    const proche = sens > 0 ? Math.min(pos(0), ...bouts) : Math.max(pos(0), ...bouts), loin = sens > 0 ? Math.max(pos(0), ...bouts) : Math.min(pos(0), ...bouts);
    return {
      cle: c.libelle,
      zone: horizontal ? { x: gauche - 6, y: aDebut + bande * i, largeur: droite - gauche + 12, hauteur: bande } : { x: aDebut + bande * i, y: haut - 8, largeur: bande, hauteur: bas - haut + 8 },
      ancre: horizontal ? { x: proche, y: centre(i) - groupe / 2, largeur: loin - proche, hauteur: groupe } : { x: centre(i) - groupe / 2, y: loin, largeur: groupe, hauteur: proche - loin },
      titre: c.libelle,
      lignes: series.map((s, k) => {
        const v = c.valeurs[k];
        return { nom: s.nom, valeur: v === null ? "Sans valeur" : format(v), couleur: couleurSerie(k) };
      }),
    };
  });

  return (
    <>
      <Bande zone={actif === null ? null : colonnes[actif].zone} />
      <Grille valeurs={ticks} libelles={libelles} position={pos} debut={horizontal ? haut : gauche} fin={horizontal ? bas : droite} horizontal={horizontal} instantane={instantane} />
      <AnimatePresence>
        {categories.flatMap((c, i) =>
          series.map((s, k) => {
            const v = c.valeurs[k];
            if (v === null) return null;
            const a0 = centre(i) - groupe / 2 + k * (epaisseur + 2);
            return (
              <g key={`${c.libelle}|${s.nom}`} className={`g-groupe${actif !== null && actif !== i ? " estompe" : ""}`}>
                <Barre horizontal={horizontal} a0={a0} a1={a0 + epaisseur} base={pos(0)} fin={pos(v)} couleur={couleurSerie(k)} retard={retardCascade(i * n + k)} instantane={instantane} />
              </g>
            );
          }),
        )}
      </AnimatePresence>
      <AnimatePresence>
        {etiquettesVisibles &&
          categories.map((c, i) => {
            const v = c.valeurs[0];
            if (v === null) return null;
            const ecart = (v < 0 ? -1 : 1) * (horizontal ? 6 : -6), decalage = horizontal ? 4 : v < 0 ? 9 : 0;
            const place = (w: number): [number, number] => (horizontal ? [pos(w) + ecart, centre(i) + decalage] : [centre(i), pos(w) + ecart + decalage]);
            const [x, y] = place(v);
            return (
              <g key={c.libelle} className={`g-groupe${actif !== null && actif !== i ? " estompe" : ""}`}>
                <Etiquette x={x} y={y} depart={place(0)} valeur={v} format={format} ancre={horizontal ? (v < 0 ? "end" : "start") : "middle"} famille={famille} retard={retardCascade(i)} instantane={instantane} />
              </g>
            );
          })}
      </AnimatePresence>
      <AnimatePresence>
        {categories.map((c, i) =>
          horizontal ? (
            <Libelle key={c.libelle} x={gauche - 10} y={centre(i) + 4} texte={tronquer(c.libelle, coupe, fine)} complet={c.libelle} ancre="end" instantane={instantane} />
          ) : (
            <Libelle key={c.libelle} x={centre(i)} y={bas + 16} texte={tronquer(c.libelle, coupe, fine)} complet={c.libelle} ancre={rotation ? "end" : "middle"} rotation={rotation} instantane={instantane} />
          ),
        )}
      </AnimatePresence>
      <Cibles colonnes={colonnes} actif={actif} choisir={choisir} />
    </>
  );
}

/** Barres groupées par catégorie, une barre par série ; `horizontal` pour des libellés longs. */
export function Barres(props: Proprietes) {
  const { series, categories } = props;
  const etiquette = `Graphique en barres, ${categories.length} catégories, ${series.length > 1 ? "séries " : ""}${series.map((s) => s.nom).join(", ")}`;
  return (
    <Graphique etiquette={etiquette} legende={series.map((s, i) => ({ nom: s.nom, couleur: couleurSerie(i) }))} vide={nombres(categories).length === 0}>
      {(cadre) => <Trace {...props} cadre={cadre} />}
    </Graphique>
  );
}
