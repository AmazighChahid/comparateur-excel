// Seuil de matérialité rapide : seuil en valeur et en % posé sur toutes les colonnes de nombres, avec le nombre d'écarts qui passent dessous ; non significatifs et écarts sous la précision affichée, masqués ou montrés.
import { motion } from "motion/react";
import { useState } from "react";
import { useActions, useSession, type ComparaisonChargee } from "../etat";
import { apparition, Bascule, Bouton, ChampNombre, formaterNombre } from "../ui";
import type { Comptes, Element, Filtres } from "./modele";

interface Proprietes { chargee: ComparaisonChargee; elements: Element[]; comptes: Comptes; filtres: Filtres; onFiltres: (f: Filtres) => void }

/** Écart qui ne serait plus significatif : il n'atteint aucun des seuils posés. */
const sousSeuil = (e: Element, valeur: number | null, relatif: number | null) => (valeur !== null || relatif !== null) && (valeur === null || Math.abs(e.ecart?.delta ?? 0) < valeur) && (relatif === null || (e.ecart?.relatif != null && Math.abs(e.ecart.relatif) < relatif / 100));

export function Seuil({ chargee, elements, comptes, filtres, onFiltres }: Proprietes) {
  const { lectureSeule } = useSession();
  const actions = useActions();
  const { reglages } = chargee.comparaison;
  const nombres = Object.keys(reglages).filter((nom) => reglages[nom].type === "nombre");
  // Seuil commun aux colonnes de nombres ; null s'il n'y en a pas ou s'il diffère d'une colonne à l'autre.
  const commun = (cle: "seuilValeur" | "seuilRelatif") => { const valeurs = new Set(nombres.map((n) => reglages[n][cle])); return valeurs.size === 1 ? [...valeurs][0] : null; };
  const melanges = nombres.some((n) => reglages[n].seuilValeur !== reglages[nombres[0]].seuilValeur || reglages[n].seuilRelatif !== reglages[nombres[0]].seuilRelatif);
  const posesValeur = commun("seuilValeur"), posesRelatif = commun("seuilRelatif");
  const [valeur, setValeur] = useState<number | null>(posesValeur);
  const [relatif, setRelatif] = useState<number | null>(posesRelatif === null ? null : Number((posesRelatif * 100).toFixed(4)));
  const candidats = elements.filter((e) => e.ecart?.delta != null && e.colonne !== null && nombres.includes(e.colonne) && !e.sousPrecision);
  const dessous = candidats.filter((e) => sousSeuil(e, valeur, relatif)).length;
  const inchange = !melanges && valeur === posesValeur && (relatif === null ? posesRelatif === null : posesRelatif !== null && Math.abs(relatif / 100 - posesRelatif) < 1e-9);
  const poser = (v: number | null, r: number | null) => actions.modifierComparaison(chargee.comparaison.id, (c) => ({ ...c, reglages: Object.fromEntries(Object.entries(c.reglages).map(([nom, reglage]) => [nom, reglage.type === "nombre" ? { ...reglage, seuilValeur: v, seuilRelatif: r === null ? null : r / 100 } : reglage])) }));
  const retirer = () => {
    setValeur(null);
    setRelatif(null);
    poser(null, null);
  };
  return (
    <motion.section className="vl-seuil" aria-label="Seuil de matérialité" variants={apparition} initial="cache" animate="visible" exit="sortie" data-essai="seuil">
      <div className="vl-seuil-champs">
        <ChampNombre libelle="Écart minimal" valeur={valeur} onChange={setValeur} min={0} decimales={2} pas={1} placeholder="Aucun" desactive={lectureSeule} />
        <ChampNombre libelle="Écart relatif minimal" valeur={relatif} onChange={setRelatif} min={0} max={1000} decimales={1} pas={1} unite="%" placeholder="Aucun" desactive={lectureSeule} />
      </div>
      <p className="vl-seuil-apercu" aria-live="polite" data-essai="seuil-apercu" data-dessous={dessous}>
        {valeur === null && relatif === null ? `Sans seuil, les ${formaterNombre(candidats.length)} écarts de nombres sont significatifs.` : <><b className="chiffres">{formaterNombre(dessous)}</b> {dessous > 1 ? "écarts passent" : "écart passe"} sous le seuil, sur {formaterNombre(candidats.length)} écarts de nombres.</>}
        {melanges && " Les colonnes ont des seuils différents : appliquer les remplace."}
      </p>
      {!lectureSeule && (
        <div className="vl-seuil-actions">
          <Bouton taille="petit" variante="discret" onClick={retirer} disabled={posesValeur === null && posesRelatif === null && !melanges}>Retirer le seuil</Bouton>
          <Bouton taille="petit" variante="principal" onClick={() => poser(valeur, relatif)} disabled={inchange} data-essai="appliquer-seuil">Appliquer à {nombres.length} {nombres.length > 1 ? "colonnes" : "colonne"}</Bouton>
        </div>
      )}
      <div className="vl-seuil-bascules">
        <Bascule libelle={`Masquer les écarts non significatifs (${comptes.nonSignificatifs})`} active={filtres.significatifs} onChange={(significatifs) => onFiltres({ ...filtres, significatifs })} />
        <Bascule libelle={`Montrer les écarts sous la précision affichée (${comptes.sousPrecision})`} aide="Plus petits que le dernier chiffre affiché : jamais significatifs." active={filtres.sousPrecision} onChange={(montres) => onFiltres({ ...filtres, sousPrecision: montres })} />
      </div>
    </motion.section>
  );
}
