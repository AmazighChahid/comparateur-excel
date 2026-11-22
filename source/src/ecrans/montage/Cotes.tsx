// Les deux côtés du montage, l'un sous l'autre : classeur, libellé de version, tableaux en puces, premières lignes du tableau choisi ; barre du pivot au-dessus, pivot surligné et modifiable par les en-têtes de chaque côté.
import { motion } from "motion/react";
import type { ReactNode } from "react";
import type { CandidatPivot, ClasseurOuvert, ResumeTableau, TableauLu } from "../../types";
import { Champ, Erreur, formaterNombre, Icone, Liste, Pastille, Squelette, transitionFerme, type OptionListe } from "../../ui";
import { pourcent, tauxDe } from "./Bilan";

const LIGNES = 8;

interface ProprietesCote {
  titre: string;
  /** Choix du classeur, ou de la version quand le classeur est fixé par la revue ; `desactive` : affiché seulement. */
  choix: { libelle: string; valeur: string | null; options: OptionListe<string>[]; onChange: (valeur: string) => void; desactive?: boolean };
  libelle: { valeur: string; onChange: (libelle: string) => void; desactive?: boolean };
  ouvert: ClasseurOuvert | undefined;
  /** Classeur en cours de lecture ou illisible : il remplace les puces. */
  lecture: string | null;
  erreur: string | undefined;
  onReessayer: () => void;
  tableaux: ResumeTableau[];
  vide: string;
  choisi: string | null;
  onChoisir: (nom: string) => void;
  marque?: (nom: string) => ReactNode;
  note?: ReactNode;
  essai: string;
  children?: ReactNode;
}

/** Un côté : classeur (ou version), libellé, tableaux en puces ; `children` : réglages propres (règle de sélection). */
export function Cote({ titre, choix, libelle, ouvert, lecture, erreur, onReessayer, tableaux, vide, choisi, onChoisir, marque, note, essai, children }: ProprietesCote) {
  return (
    <div className="mo-cote">
      <header className="mo-cote-tete"><h3>{titre}</h3>{note}</header>
      <div className="mo-cote-champs">
        <Liste libelle={choix.libelle} valeur={choix.valeur} options={choix.options} onChange={choix.onChange} desactive={choix.desactive} />
        <Champ libelle="Libellé de la version" valeur={libelle.valeur} onChange={libelle.onChange} desactive={libelle.desactive} />
      </div>
      {erreur ? <Erreur titre="Classeur illisible" message="Le classeur ne s'ouvre pas : il est peut-être protégé, ou ouvert et verrouillé par Excel. Fermez-le dans Excel, puis réessayez." detail={erreur} action={{ libelle: "Réessayer", executer: onReessayer }} />
        : lecture && !ouvert ? <div className="mo-puces" aria-busy="true"><Squelette largeur={110} hauteur={34} forme="bloc" /><Squelette largeur={130} hauteur={34} forme="bloc" /><Squelette largeur={100} hauteur={34} forme="bloc" /></div>
        : ouvert && !tableaux.length ? <p className="mo-aide"><Icone nom="info" taille={16} />{vide}</p>
        : (
          <div className="mo-puces" role="radiogroup" aria-label={`Tableaux — ${titre}`} data-essai={essai}>
            {tableaux.map((t) => (
              <button key={t.nom} type="button" role="radio" aria-checked={t.nom === choisi} className="mo-puce" title={`Feuille ${t.feuille} · ${t.plage}`} onClick={() => onChoisir(t.nom)} data-cle={t.nom}>
                {t.nom === choisi && <motion.span layoutId={`puce-${essai}`} className="mo-puce-fond" transition={transitionFerme} />}
                <Icone nom="tableau" taille={14} />
                <b>{t.nom}</b>
                <small className="chiffres">{formaterNombre(t.lignes)} × {t.colonnes.length}</small>
                {marque?.(t.nom)}
              </button>
            ))}
          </div>
        )}
      {children}
    </div>
  );
}

interface ProprietesExtrait {
  tableau: TableauLu;
  surlignees: string[];
  taux?: (nom: string) => string | null;
  onEntete: (nom: string, ajout: boolean) => void;
  aide: string;
}

/** Premières lignes d'un tableau : en-têtes cliquables (pivot), colonnes du pivot surlignées. */
export function Extrait({ tableau, surlignees, taux, onEntete, aide }: ProprietesExtrait) {
  return (
    <div className="mo-extrait" data-essai="extrait">
      <table>
        <thead>
          <tr>{tableau.colonnes.map((c) => {
            const t = taux?.(c.nom);
            return (
              <th key={c.nom} scope="col" className={surlignees.includes(c.nom) ? "mo-surligne" : undefined}>
                <button type="button" title={`${aide.replace("{}", c.nom)}${t ? `\n${t} des lignes retrouvées` : ""}`} onClick={(evenement) => onEntete(c.nom, evenement.ctrlKey || evenement.shiftKey)}>
                  {c.nom}
                  {t && <small>{t}</small>}
                </button>
              </th>
            );
          })}</tr>
        </thead>
        <tbody>{tableau.lignes.slice(0, LIGNES).map((l) => <tr key={l.numero}>{l.cellules.map((cellule, j) => <td key={j} className={surlignees.includes(tableau.colonnes[j]?.nom ?? "") ? "mo-surligne" : undefined}>{cellule.texte}</td>)}</tr>)}</tbody>
      </table>
      <p className="mo-extrait-pied">{Math.min(LIGNES, tableau.lignes.length)} premières lignes sur {formaterNombre(tableau.lignes.length)}</p>
    </div>
  );
}

interface ProprietesBarre { pivot: string[]; pendants: (string | null)[]; comparee: boolean; candidats: CandidatPivot[]; onPivot: (pivot: string[]) => void; taux: ReturnType<typeof tauxDe> }

/** Barre du pivot : colonnes de chaque côté, taux de lignes retrouvées, pivots proposés en puces. */
export function BarrePivot({ pivot, pendants, comparee, candidats, onPivot, taux }: ProprietesBarre) {
  return (
    <div className="mo-pivot-barre" data-essai="barre-pivot">
      <span className="mo-pivot-libelle"><Icone nom="cle" taille={16} />Pivot</span>
      <b>{pivot.join(" + ") || "à choisir"}</b>
      {comparee && <><Icone nom="lien" taille={14} /><b>{pendants.map((p) => p ?? "sans pendant").join(" + ")}</b></>}
      {comparee && taux && <Pastille ton={taux.retrouvees >= 0.9 ? "favorable" : taux.retrouvees >= 0.6 ? "avertissement" : "defavorable"}>{pourcent(taux.retrouvees)} des lignes retrouvées{taux.unique === false ? " · doublons" : ""}</Pastille>}
      {candidats.length > 1 && (
        <span className="mo-propositions" data-essai="candidats-pivot">
          Proposés&nbsp;:
          {candidats.map((k) => <button key={k.colonnes.join("+")} type="button" className="mo-proposition" aria-pressed={k.colonnes.join("¦") === pivot.join("¦")} onClick={() => onPivot(k.colonnes)}>{k.colonnes.join(" + ")} <small>{pourcent(k.recouvrement)}</small></button>)}
        </span>
      )}
    </div>
  );
}
