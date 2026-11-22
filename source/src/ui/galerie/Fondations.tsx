// Galerie, fondations : couleurs, tons de lecture, états de ligne, typographie, élévations, icônes, jetons de mouvement.
import { motion } from "motion/react";
import { useState } from "react";
import { Bouton } from "../Bouton";
import { Icone, nomsIcones } from "../icones";
import { duree, ressortFerme, ressortRebond, ressortSouple } from "../mouvement";
import { Pastille, Tendance, type Ton } from "../Retours";
import { Exemple, Rangee, Section } from "./Exemple";

const SURFACES = ["fond", "surface", "surface-2", "surface-3", "surface-creuse", "filet", "filet-fort"];
const ENCRES = ["encre", "encre-2", "encre-3", "titre", "accent", "accent-plein", "signal"];
const TONS: Array<{ ton: Extract<Ton, "favorable" | "defavorable" | "neutre" | "avertissement" | "info">; libelle: string }> = [
  { ton: "favorable", libelle: "Favorable" },
  { ton: "defavorable", libelle: "Défavorable" },
  { ton: "neutre", libelle: "Neutre" },
  { ton: "avertissement", libelle: "Avertissement" },
  { ton: "info", libelle: "Information" },
];
const TAILLES = [["3xl", "Revue de projet"], ["2xl", "Coût à terminaison"], ["xl", "Écarts du mois"], ["l", "Table principale"], ["base", "Texte courant de l'outil"], ["m", "Contrôles et listes"], ["s", "Aides et précisions"], ["xs", "Touches et étiquettes"]];
const RESSORTS = [{ nom: "ressortFerme", ressort: ressortFerme, detail: "Raideur 520, amortissement 38" }, { nom: "ressortSouple", ressort: ressortSouple, detail: "Raideur 320, amortissement 30" }, { nom: "ressortRebond", ressort: ressortRebond, detail: "Raideur 420, amortissement 22" }];

const Nuancier = ({ jetons }: { jetons: string[] }) => (
  <div className="galerie-nuancier">
    {jetons.map((jeton) => (
      <div key={jeton}>
        <span style={{ background: `var(--${jeton})` }} />
        <code>--{jeton}</code>
      </div>
    ))}
  </div>
);

export function Fondations() {
  const [tour, setTour] = useState(0);
  return (
    <Section id="fondations" titre="Fondations" texte="Un seul jeu de jetons, deux habillages : surfaces, encres, tons de lecture, typographie, élévations, mouvement.">
      <Exemple titre="Surfaces et filets" rang={0}><Nuancier jetons={SURFACES} /></Exemple>
      <Exemple titre="Encres, accent et signal" note="Le violet porte l'accent, l'orange le signal." rang={1}><Nuancier jetons={ENCRES} /></Exemple>
      <Exemple titre="Tons de lecture" note="Jamais la couleur seule : chaque ton a sa forme et son signe." large rang={2}>
        <div className="galerie-tons">
          {TONS.map(({ ton, libelle }) => (
            <div key={ton} className="galerie-ton" style={{ background: `var(--${ton}-fond)` }}>
              <span className="galerie-ton-trait" style={{ background: `var(--${ton})` }} />
              <b style={{ color: `var(--${ton}-encre)` }}>{libelle}</b>
              <Pastille ton={ton}>{libelle}</Pastille>
            </div>
          ))}
        </div>
        <Rangee>
          <Tendance sens="hausse" lecture="defavorable" valeur="+12,4 %" />
          <Tendance sens="baisse" lecture="favorable" valeur="−84 k€" />
          <Tendance sens="plusTard" lecture="defavorable" valeur="+12 j" />
          <Tendance sens="plusTot" lecture="favorable" valeur="−5 j" />
          <Tendance sens="egal" lecture="neutre" valeur="0" />
        </Rangee>
      </Exemple>
      <Exemple titre="États de ligne et de cellule" rang={3}>
        <table className="galerie-lignes">
          <tbody>
            <tr><td>1.2.3</td><td>Génie civil</td><td className="chiffres">1 240</td></tr>
            <tr className="ajoutee"><td>1.2.4</td><td>Ligne ajoutée</td><td className="chiffres">380</td></tr>
            <tr className="supprimee"><td>1.2.5</td><td>Ligne supprimée</td><td className="chiffres">95</td></tr>
            <tr><td>1.3.1</td><td>Cellule modifiée</td><td className="chiffres modifiee">2 010</td></tr>
          </tbody>
        </table>
      </Exemple>
      <Exemple titre="Typographie" note="Polices du système : Aptos, Segoe UI Variable." rang={4}>
        <div className="galerie-typo">
          {TAILLES.map(([taille, texte]) => <div key={taille} style={{ fontSize: `var(--texte-${taille})` }}><code>{taille}</code>{texte}</div>)}
        </div>
      </Exemple>
      <Exemple titre="Élévations et rayons" rang={5}>
        <div className="galerie-elevations">
          {[1, 2, 3].map((n) => <div key={n} style={{ boxShadow: `var(--elevation-${n})`, borderRadius: `var(--rayon-${n + 2})` }}>Élévation {n}</div>)}
        </div>
      </Exemple>
      <Exemple titre="Mouvement" note="Trois ressorts, interruptibles : relancez pendant le mouvement." large rang={6}>
        <div className="galerie-ressorts">
          {RESSORTS.map(({ nom, ressort, detail }) => (
            <div key={nom}>
              <code>{nom}</code>
              <small>{detail}</small>
              <div className="galerie-piste"><motion.span animate={{ x: tour % 2 ? 260 : 0 }} transition={ressort} /></div>
            </div>
          ))}
          <div className="galerie-durees">
            {Object.entries(duree).map(([nom, valeur]) => <span key={nom}><code>{nom}</code> {Math.round(valeur * 1000)} ms</span>)}
          </div>
        </div>
        <Bouton icone="actualiser" data-essai="rejouer-ressorts" onClick={() => setTour(tour + 1)}>Rejouer</Bouton>
      </Exemple>
      <Exemple titre={`Icônes (${nomsIcones.length})`} note="Grille de 24, trait de 1,75." large rang={7}>
        <div className="galerie-icones">
          {nomsIcones.map((nom) => (
            <div key={nom}>
              <Icone nom={nom} taille={20} />
              <small>{nom}</small>
            </div>
          ))}
        </div>
      </Exemple>
    </Section>
  );
}
