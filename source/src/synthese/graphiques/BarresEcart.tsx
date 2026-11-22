// Barres d'écart autour de zéro, une ligne par libellé, colorées par leur lecture ; flèche et signe toujours présents.
import { AnimatePresence } from "motion/react";
import { useState } from "react";
import { useInstantane } from "./anime";
import { Grille, Libelle } from "./axes";
import { Graphique, type Cadre } from "./cadre";
import { graduationsLisibles } from "./echelle";
import { Barre, Etiquette } from "./marques";
import { couleurTon, nomTon, signer, type Ton } from "./modele";
import { retardCascade } from "./mouvement";
import { Bande, Cibles, type Colonne } from "./survol";
import { mesurer, police, tronquer } from "./texte";

interface Ecart { libelle: string; delta: number; ton: Ton }
/** `formatAxe` : écriture des graduations (dans l'unité de la colonne) ; abrégées sans unité par défaut. */
interface Proprietes { ecarts: Ecart[]; format: (n: number) => string; formatAxe?: (n: number) => string }

function Trace({ ecarts, format, formatAxe, cadre }: Proprietes & { cadre: Cadre }) {
  const [actif, choisir] = useState<number | null>(null);
  const instantane = useInstantane(JSON.stringify(ecarts), cadre.largeur, cadre.hauteur);
  const { largeur, hauteur, famille } = cadre;
  const fine = police(famille, 11), forte = police(famille, 12, 600);
  const ecrire = signer(format), m = ecarts.length;
  // Place des valeurs au bout des barres, de part et d'autre de zéro : flèche (14 px) puis texte.
  const textes = ecarts.map((e) => 14 + mesurer(ecrire(e.delta), forte));
  const avant = Math.max(0, ...textes.filter((_, i) => ecarts[i].delta < 0)) + 8, apres = Math.max(0, ...textes.filter((_, i) => ecarts[i].delta >= 0)) + 8;
  // La colonne des libellés cède la place au tracé, qui garde 56 px au moins.
  const coupe = Math.max(0, Math.min(Math.max(...ecarts.map((e) => mesurer(e.libelle, fine))), largeur * 0.32, largeur - apres - avant - 72));
  const gauche = coupe + 16 + avant, droite = largeur - apres, haut = 4, bas = hauteur - 24;
  const { valeurs: ticks, libelles } = graduationsLisibles(Math.min(0, ...ecarts.map((e) => e.delta)), Math.max(0, ...ecarts.map((e) => e.delta)), droite - gauche, (l) => mesurer(l, fine), format, formatAxe);
  const bande = (bas - haut) / m, epaisseur = Math.max(2, Math.min(24, bande * 0.72));
  const x = (v: number) => gauche + ((v - ticks[0]) / (ticks[ticks.length - 1] - ticks[0])) * (droite - gauche);
  const centre = (i: number) => haut + bande * (i + 0.5);
  const estompe = (i: number) => `g-groupe${actif !== null && actif !== i ? " estompe" : ""}`;

  const colonnes: Colonne[] = ecarts.map((e, i) => {
    const debut = Math.min(x(0), x(e.delta) - (e.delta < 0 ? textes[i] + 6 : 0)), fin = Math.max(x(0), x(e.delta) + (e.delta < 0 ? 0 : textes[i] + 6));
    return {
      cle: e.libelle,
      zone: { x: gauche - avant, y: haut + bande * i, largeur: droite + apres - gauche + avant, hauteur: bande },
      ancre: { x: debut, y: centre(i) - epaisseur / 2, largeur: fin - debut, hauteur: epaisseur },
      titre: e.libelle,
      lignes: [{ nom: "Écart", valeur: ecrire(e.delta), couleur: couleurTon[e.ton] }, { nom: "Lecture", valeur: nomTon[e.ton] }],
    };
  });

  return (
    <>
      <Bande zone={actif === null ? null : colonnes[actif].zone} />
      <Grille valeurs={ticks} libelles={libelles} position={x} debut={haut} fin={bas} horizontal instantane={instantane} />
      <AnimatePresence>
        {ecarts.map((e, i) => (
          <g key={e.libelle} className={estompe(i)}>
            <Barre horizontal a0={centre(i) - epaisseur / 2} a1={centre(i) + epaisseur / 2} base={x(0)} fin={x(e.delta)} couleur={couleurTon[e.ton]} retard={retardCascade(i)} instantane={instantane} />
          </g>
        ))}
      </AnimatePresence>
      <AnimatePresence>
        {ecarts.map((e, i) => {
          const cote = e.delta < 0 ? -6 : 6;
          return (
            <g key={e.libelle} className={estompe(i)}>
              <Etiquette x={x(e.delta) + cote} y={centre(i) + 4} depart={[x(0) + cote, centre(i) + 4]} valeur={e.delta} format={format} ancre={e.delta < 0 ? "end" : "start"} ton={e.ton} famille={famille} retard={retardCascade(i)} instantane={instantane} />
            </g>
          );
        })}
      </AnimatePresence>
      <AnimatePresence>
        {ecarts.map((e, i) => <Libelle key={e.libelle} x={coupe + 6} y={centre(i) + 4} texte={tronquer(e.libelle, coupe, fine)} complet={e.libelle} ancre="end" instantane={instantane} />)}
      </AnimatePresence>
      <Cibles colonnes={colonnes} actif={actif} choisir={choisir} />
    </>
  );
}

/** Barres d'écart autour de zéro, colorées par leur lecture. */
export function BarresEcart(props: Proprietes) {
  return (
    <Graphique etiquette={`Écarts, ${props.ecarts.length} lignes`} vide={props.ecarts.length === 0}>
      {(cadre) => <Trace {...props} cadre={cadre} />}
    </Graphique>
  );
}
