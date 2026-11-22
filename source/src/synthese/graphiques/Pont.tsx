// Pont entre deux totaux : un pas par contribution, posé sur le cumul du précédent ; il se construit pas à pas. Échelle partant de zéro, ou resserrée sur les cumuls.
import { AnimatePresence } from "motion/react";
import { useState } from "react";
import { useInstantane } from "./anime";
import { Grille, Libelle } from "./axes";
import { Graphique, type Cadre } from "./cadre";
import { graduationsLisibles } from "./echelle";
import { Barre, Etiquette, Lien } from "./marques";
import { couleurTon, nomTon, signer, type Ton } from "./modele";
import { pasPont } from "./mouvement";
import { Bande, Cibles, type Colonne } from "./survol";
import { mesurer, police, tronquer } from "./texte";

interface Total { libelle: string; valeur: number }
interface Pas { libelle: string; delta: number; ton: Ton }
/** `resserre` : l'axe ne part pas de zéro mais encadre les cumuls, pour lire des pas petits devant les totaux ; les barres des totaux sont alors coupées. `formatAxe` : écriture des graduations (dans l'unité de la colonne) ; abrégées sans unité par défaut. */
interface Proprietes { depart: Total; arrivee: Total; pas: Pas[]; format: (n: number) => string; formatAxe?: (n: number) => string; resserre?: boolean }

/** Colonne du pont : un total part de zéro, un pas part du cumul précédent. */
interface Marche { cle: string; libelle: string; base: number; fin: number; couleur: string; ton?: Ton; texte: string; lignes: Colonne["lignes"] }

function marches({ depart, arrivee, pas, format }: Proprietes): Marche[] {
  const ecrire = signer(format);
  let cumul = depart.valeur;
  const total = (cle: string, t: Total): Marche => ({ cle, libelle: t.libelle, base: 0, fin: t.valeur, couleur: "var(--g-total)", texte: format(t.valeur), lignes: [{ nom: "Total", valeur: format(t.valeur), couleur: "var(--g-total)" }] });
  const etapes = pas.map((p): Marche => {
    const base = cumul;
    cumul += p.delta;
    return { cle: "pas|" + p.libelle, libelle: p.libelle, base, fin: cumul, couleur: couleurTon[p.ton], ton: p.ton, texte: ecrire(p.delta), lignes: [{ nom: "Écart", valeur: ecrire(p.delta), couleur: couleurTon[p.ton] }, { nom: "Cumul", valeur: format(cumul) }, { nom: "Lecture", valeur: nomTon[p.ton] }] };
  });
  return [total("depart", depart), ...etapes, total("arrivee", arrivee)];
}

function Trace({ cadre, ...props }: Proprietes & { cadre: Cadre }) {
  const [actif, choisir] = useState<number | null>(null);
  const instantane = useInstantane(JSON.stringify(props), cadre.largeur, cadre.hauteur);
  const { largeur, hauteur, famille } = cadre;
  const fine = police(famille, 11), forte = police(famille, 12, 600);
  const liste = marches(props), m = liste.length;
  const niveaux = liste.flatMap((c) => (c.ton ? [c.base, c.fin] : [c.fin]));
  const bas0 = Math.min(...niveaux), haut0 = Math.max(...niveaux), marge = (haut0 - bas0) * 0.25 || Math.abs(haut0) * 0.05 || 1;
  const coupe = props.resserre === true;
  const { valeurs: ticks, libelles } = graduationsLisibles(coupe ? bas0 - marge : Math.min(0, bas0), coupe ? haut0 + marge * 0.4 : Math.max(0, haut0), hauteur - 44, () => 22, props.format, props.formatAxe);
  const gauche = Math.max(...libelles.map((l) => mesurer(l, fine))) + 12, droite = largeur - 4, haut = 22;
  const bande = (droite - gauche) / m;
  const largeurLibelle = Math.max(...liste.map((c) => mesurer(c.libelle, fine)));
  const droit = largeurLibelle <= bande - 8 || bande >= 56;
  const place = droit ? bande - 8 : Math.min(largeurLibelle, 120, hauteur * 0.3);
  const bas = hauteur - (droit ? 22 : place * Math.sin(Math.PI / 180 * 35) + 20);
  const epaisseur = Math.max(2, Math.min(24, bande * 0.6));
  const y = (v: number) => bas - ((v - ticks[0]) / (ticks[ticks.length - 1] - ticks[0])) * (bas - haut);
  // Échelle resserrée : un total part du pied de l'axe, sa barre est coupée.
  const pied = (c: Marche) => (c.ton ? c.base : coupe ? ticks[0] : 0);
  const centre = (j: number) => gauche + bande * (j + 0.5);
  // Valeur au-dessus d'une marche qui monte, au-dessous d'une marche qui descend : la flèche d'un pas précède son texte.
  const largeurTexte = (c: Marche) => (c.ton ? 14 : 0) + mesurer(c.texte, forte);
  const descend = (c: Marche) => (c.ton ? c.fin < c.base : c.fin < 0);
  // Étiquettes voisines à moins de 14 px l'une de l'autre (dernier pas et total d'arrivée) : celle du pas passe de l'autre côté de sa barre ; si elle y touche encore une voisine, elle se masque (la valeur reste dans l'infobulle).
  const bascule = liste.map(() => false), masque = liste.map((c) => largeurTexte(c) > bande - 4);
  /** Place de l'étiquette d'une marche : au bout de la barre, ou à son pied si elle a basculé ; `depart` : à son pied, d'où elle part avec la barre. */
  const boite = (j: number) => {
    const c = liste[j], decalage = descend(c) !== bascule[j] ? 15 : -6;
    return { y: (bascule[j] ? y(pied(c)) : y(c.fin)) + decalage, depart: y(pied(c)) + decalage, l: largeurTexte(c) };
  };
  const touche = (j: number, k: number) => {
    if (j < 0 || k >= m || masque[j] || masque[k]) return false;
    const a = boite(j), b = boite(k);
    return Math.abs(a.y - b.y) < 16 && (a.l + b.l) / 2 + 14 > bande;
  };
  for (let j = 0; j + 1 < m; j++) {
    if (!touche(j, j + 1)) continue;
    const p = liste[j + 1].ton ? j + 1 : j;
    bascule[p] = true;
    if (touche(p - 1, p) || touche(p, p + 1)) {
      bascule[p] = false;
      masque[p] = true;
    }
  }
  const estompe = (j: number) => `g-groupe${actif !== null && actif !== j ? " estompe" : ""}`;

  const colonnes: Colonne[] = liste.map((c, j) => {
    const sommet = Math.min(y(pied(c)), y(c.fin)) - (descend(c) ? 0 : 20), fond = Math.max(y(pied(c)), y(c.fin)) + (descend(c) ? 20 : 0);
    return { cle: c.cle, zone: { x: gauche + bande * j, y: haut - 8, largeur: bande, hauteur: bas - haut + 8 }, ancre: { x: centre(j) - epaisseur / 2, y: sommet, largeur: epaisseur, hauteur: fond - sommet }, titre: c.libelle, lignes: c.lignes };
  });

  return (
    <>
      <Bande zone={actif === null ? null : colonnes[actif].zone} />
      <Grille valeurs={ticks} libelles={libelles} position={y} debut={gauche} fin={droite} horizontal={false} instantane={instantane} />
      <AnimatePresence>
        {liste.slice(0, -1).map((c, j) => <Lien key={"lien|" + c.cle} x1={centre(j) + epaisseur / 2} x2={centre(j + 1) - epaisseur / 2} y={y(c.fin)} retard={(j + 1) * pasPont} instantane={instantane} />)}
      </AnimatePresence>
      <AnimatePresence>
        {liste.map((c, j) => (
          <g key={c.cle} className={estompe(j)}>
            <Barre horizontal={false} a0={centre(j) - epaisseur / 2} a1={centre(j) + epaisseur / 2} base={y(pied(c))} fin={y(c.fin)} couleur={c.couleur} retard={j * pasPont} instantane={instantane} />
            {coupe && !c.ton && <path className="g-coupure" d={`M${centre(j) - epaisseur / 2 - 3} ${bas - 9}l${epaisseur + 6} -5M${centre(j) - epaisseur / 2 - 3} ${bas - 4}l${epaisseur + 6} -5`} />}
          </g>
        ))}
      </AnimatePresence>
      <AnimatePresence>
        {liste.map((c, j) => {
          if (masque[j]) return null;
          const ou = boite(j), valeur = c.ton ? c.fin - c.base : c.fin;
          return (
            <g key={c.cle} className={estompe(j)}>
              <Etiquette x={centre(j)} y={ou.y} depart={[centre(j), ou.depart]} valeur={valeur} format={props.format} ancre="middle" ton={c.ton} famille={famille} retard={j * pasPont} instantane={instantane} />
            </g>
          );
        })}
      </AnimatePresence>
      <AnimatePresence>
        {liste.map((c, j) => <Libelle key={c.cle} x={centre(j)} y={bas + 16} texte={tronquer(c.libelle, place, fine)} complet={c.libelle} ancre={droit ? "middle" : "end"} rotation={droit ? 0 : -35} instantane={instantane} />)}
      </AnimatePresence>
      <Cibles colonnes={colonnes} actif={actif} choisir={choisir} />
    </>
  );
}

/** Pont entre deux totaux : un pas par contribution, coloré par sa lecture. */
export function Pont(props: Proprietes) {
  return (
    <Graphique etiquette={`Pont de ${props.depart.libelle} à ${props.arrivee.libelle}, ${props.pas.length} contributions${props.resserre ? ", échelle resserrée" : ""}`} vide={false}>
      {(cadre) => <Trace {...props} cadre={cadre} />}
    </Graphique>
  );
}
