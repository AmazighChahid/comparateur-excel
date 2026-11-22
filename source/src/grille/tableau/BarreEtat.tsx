// Barre d'état du tableau : lignes affichées, tri et filtres en cours, nombre, somme et moyenne de la sélection, avertissements de rendu, repères.
import { AnimatePresence, motion } from "motion/react";
import { memo } from "react";
import { formater } from "../../formats";
import { apparition, Bouton, BoutonIcone, Bulle, Compteur, formaterNombre, Icone } from "../../ui";
import type { StatsSelection } from "./contrat";
import type { Tri } from "./modele";

export interface ProprietesBarreEtat {
  affichees: number;
  total: number;
  filtres: number;
  tri: Tri | null;
  /** Statistiques de la sélection ; null quand une seule cellule est choisie, comme Excel. */
  stats: StatsSelection | null;
  avertissements: string[];
  reperes: boolean;
  surReperes(): void;
  surEffacerFiltres(): void;
  surEffacerTri(): void;
}

/** Moyenne, nombre et somme d'une sélection de plusieurs cellules, au format de ses nombres. */
export function Statistiques({ stats }: { stats: StatsSelection }) {
  const auFormat = (n: number) => (stats.format ? formater(n, stats.format) : formaterNombre(n, { decimales: 2 }));
  return (
    <>
      {stats.nombres > 0 && <span>Moyenne : <Compteur valeur={stats.somme / stats.nombres} format={auFormat} /></span>}
      <span>Nombre : <Compteur valeur={stats.remplies} /></span>
      {stats.nombres > 0 && <span>Somme : <Compteur valeur={stats.somme} format={auFormat} /></span>}
    </>
  );
}

function Barre(p: ProprietesBarreEtat) {
  return (
    <div className="te-etat" role="status">
      <span className="te-etat-lignes chiffres">{p.affichees === p.total ? `${formaterNombre(p.total)} lignes` : `${formaterNombre(p.affichees)} lignes sur ${formaterNombre(p.total)}`}</span>
      <AnimatePresence initial={false}>
        {p.filtres > 0 && (
          <motion.span key="filtres" className="te-etat-pastille" variants={apparition} initial="cache" animate="visible" exit="sortie">
            <Icone nom="filtre" taille={14} />
            {p.filtres === 1 ? "1 filtre" : `${p.filtres} filtres`}
            <Bouton taille="petit" variante="discret" onClick={p.surEffacerFiltres}>Effacer les filtres</Bouton>
          </motion.span>
        )}
        {p.tri && (
          <motion.span key="tri" className="te-etat-pastille" variants={apparition} initial="cache" animate="visible" exit="sortie">
            <Icone nom="trier" taille={14} />
            {`Trié par « ${p.tri.colonne} », ${p.tri.sens === "croissant" ? "croissant" : "décroissant"}`}
            <Bouton taille="petit" variante="discret" onClick={p.surEffacerTri}>Retirer le tri</Bouton>
          </motion.span>
        )}
      </AnimatePresence>
      <span className="te-etat-espace" />
      <AnimatePresence initial={false}>
        {p.stats && (
          <motion.span key="stats" className="te-etat-stats" variants={apparition} initial="cache" animate="visible" exit="sortie">
            <Statistiques stats={p.stats} />
          </motion.span>
        )}
      </AnimatePresence>
      {p.avertissements.length > 0 && (
        <Bulle libelle="Écarts de rendu avec Excel" placement="top-end" contenu={<ul className="te-avertissements">{p.avertissements.map((a) => <li key={a}>{a}</li>)}</ul>}>
          <button type="button" className="te-etat-avertissement" aria-label={`${p.avertissements.length} écarts de rendu avec Excel`}>
            <Icone nom="avertissement" taille={14} />
            <span className="chiffres">{p.avertissements.length}</span>
          </button>
        </Bulle>
      )}
      <BoutonIcone icone="tableau" taille="petit" libelle={p.reperes ? "Masquer les repères d'Excel" : "Afficher les repères d'Excel"} actif={p.reperes} placementInfobulle="top-end" onClick={p.surReperes} />
    </div>
  );
}

export const BarreEtat = memo(Barre);