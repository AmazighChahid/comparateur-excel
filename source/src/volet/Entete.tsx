// En-tête compact du volet : écarts à justifier, loupe, carte « Filtrer », punaise, fermeture ; puis jauge et bilan sur une ligne, avec la version comparée (changeable).
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { useActions, type Avancement, type ComparaisonChargee } from "../etat";
import { Anneau, Bouton, BoutonIcone, Carte, Icone, Infobulle, Menu, transitionSouple } from "../ui";

interface Proprietes {
  chargee: ComparaisonChargee | null; version: string | null; mesure: Avancement;
  /** Éléments à justifier : écarts de la jauge et commentaires de lignes communes. */
  aJustifier: number;
  ancre: boolean; onAncre: () => void; onFermer: () => void;
  recherche: boolean; onRecherche: () => void;
  /** Contenu de la carte « Filtrer » ; null quand il n'y a rien à filtrer. */
  filtrer: ReactNode; filtresPoses: number;
  /** Liste groupée : tous les groupes repliés ou non, et la bascule « Tout replier » / « Tout déplier » ; null sans groupes. */
  groupes: { toutReplie: boolean; basculer: () => void } | null;
  /** Colonnes du tableau à afficher sous chaque élément, au choix de l'utilisateur ; null en lecture seule. */
  colonnesVolet: { toutes: string[]; choisies: string[]; basculer: (nom: string) => void } | null;
}

export function Entete({ chargee, version, mesure, aJustifier, ancre, onAncre, onFermer, recherche, onRecherche, filtrer, filtresPoses, groupes, colonnesVolet }: Proprietes) {
  const actions = useActions();
  const comparee = chargee?.versions.find((v) => v.ref.id === version);
  const total = mesure.significatifs;
  return (
    <header className="vl-entete">
      <div className="vl-titre">
        <Infobulle contenu={`${mesure.justifies} écarts significatifs justifiés sur ${total}. Les commentaires de ligne n'y entrent pas.`}>
          <div className="vl-jauge" tabIndex={0} data-essai="jauge" data-justifies={mesure.justifies} data-total={total}>
            <Anneau valeur={total ? mesure.justifies / total : 1} libelle="Écarts significatifs justifiés" taille={22} epaisseur={3} ton={total > 0 && mesure.justifies === total ? "favorable" : "accent"}><span /></Anneau>
          </div>
        </Infobulle>
        <h2><motion.b layoutId="vl-a-justifier" className="chiffres" transition={transitionSouple}>{aJustifier}</motion.b> à justifier</h2>
        <span className="vl-titre-outils">
          <BoutonIcone icone="recherche" taille="petit" libelle="Chercher un écart" actif={recherche} onClick={onRecherche} data-essai="ouvrir-recherche" />
          {filtrer && <Carte libelle="Filtrer les écarts" essai="carte-filtrer" classe="vl-carte" declencheur={<Bouton taille="petit" variante={filtresPoses ? "secondaire" : "discret"} icone="filtre" data-essai="menu-filtres">{filtresPoses ? `Filtrer · ${filtresPoses}` : "Filtrer"}</Bouton>}>{filtrer}</Carte>}
          {colonnesVolet && (
            <Carte libelle="Informations affichées sous chaque écart" essai="carte-affichage-volet" classe="vl-carte" declencheur={<BoutonIcone icone="colonnes" taille="petit" libelle={colonnesVolet.choisies.length ? `Informations affichées · ${colonnesVolet.choisies.length}` : "Afficher d'autres informations"} actif={colonnesVolet.choisies.length > 0} data-essai="affichage-volet" />}>
              <div className="vl-choix-colonnes">
                <p>Colonnes du tableau affichées sous chaque écart :</p>
                {colonnesVolet.toutes.map((nom) => (
                  <label key={nom} className="vl-choix-colonne"><input type="checkbox" checked={colonnesVolet.choisies.includes(nom)} onChange={() => colonnesVolet.basculer(nom)} /><span>{nom}</span></label>
                ))}
              </div>
            </Carte>
          )}
          {groupes && <BoutonIcone icone={groupes.toutReplie ? "chevronBas" : "chevronHaut"} taille="petit" libelle={groupes.toutReplie ? "Tout déplier" : "Tout replier"} raccourci={groupes.toutReplie ? "Maj+→" : "Maj+←"} onClick={groupes.basculer} data-essai="tout-replier" data-replie={groupes.toutReplie} />}
          <BoutonIcone icone="epingle" taille="petit" libelle={ancre ? "Détacher le volet du tableau" : "Ancrer le volet à côté du tableau"} actif={ancre} onClick={onAncre} data-essai="ancrer-volet" />
          <BoutonIcone icone="fermer" taille="petit" libelle="Fermer le volet" raccourci="V" onClick={onFermer} data-essai="replier-volet" />
        </span>
      </div>
      {comparee && chargee && version && (
        <div className="vl-bilan" data-essai="bilan-volet" data-ajoutees={comparee.resultat.bilan.ajoutees} data-supprimees={comparee.resultat.bilan.supprimees} data-cellules={comparee.resultat.bilan.ecarts}>
          <span className="vl-justifies chiffres">{`${mesure.justifies}/${total} justifiés`}</span>
          <span className="ajoutees"><Icone nom="ligneAjoutee" taille={12} />{`${comparee.resultat.bilan.ajoutees} ${comparee.resultat.bilan.ajoutees > 1 ? "ajoutées" : "ajoutée"}`}</span>
          <span className="supprimees"><Icone nom="ligneSupprimee" taille={12} />{`${comparee.resultat.bilan.supprimees} ${comparee.resultat.bilan.supprimees > 1 ? "supprimées" : "supprimée"}`}</span>
          <span className="cellules"><Icone nom="cellule" taille={12} />{`${comparee.resultat.bilan.ecarts} ${comparee.resultat.bilan.ecarts > 1 ? "cellules" : "cellule"}`}</span>
          <Menu elements={chargee.versions.map((v) => ({ libelle: v.ref.libelle, coche: v.ref.id === version, action: () => actions.choisirVersion(v.ref.id) }))} placement="bottom-end">
            <button type="button" className="vl-version" aria-label={`Version comparée : ${comparee.ref.libelle}`} data-essai="volet-version">face à {comparee.ref.libelle}<Icone nom="chevronBas" taille={12} /></button>
          </Menu>
        </div>
      )}
    </header>
  );
}
