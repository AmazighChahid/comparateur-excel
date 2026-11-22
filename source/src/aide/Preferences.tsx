// Fenêtre des préférences (Ctrl+,) : auteur, habillage, mouvement, repères d'Excel, volet ancré, mode épuré, visite et astuces à rejouer, réinitialisation avec « Annuler ».
import { Bascule, basculerHabillage, Bouton, Champ, choixMouvement, cleMouvement, Fenetre, habillageCourant, reinitialiserPreferences, restaurerPreferences, Segmente, useDire, useHabillage, usePreference, type ChoixMouvement, type Habillage } from "../ui";
import { rejouerVisite } from "./etat";

export const CLE_VISITE = "aide.visite";
export const CLE_ASTUCES = "aide.astuces";
/** Préférences lues par la grille, le volet et l'écran de revue : repères d'Excel (lettres des colonnes, numéros des lignes ; masqués par défaut), volet ancré à côté du tableau, mode épuré. */
const CLE_REPERES = "grille.reperes";
const CLE_ANCRE = "volet.ancre";
const CLE_EPURE = "revue.epure";

const MOUVEMENTS: { valeur: ChoixMouvement; libelle: string }[] = [{ valeur: "systeme", libelle: "Selon le système" }, { valeur: "reduit", libelle: "Réduit" }, { valeur: "complet", libelle: "Complet" }];
const AIDE_MOUVEMENT: Record<ChoixMouvement, string> = { systeme: "Suit le réglage d'animation de Windows.", reduit: "Les éléments apparaissent en fondu, sans glisser ni rebondir.", complet: "Toutes les animations, même si Windows les réduit." };

/** Bascule l'habillage par le dévoilement parti du contrôle qui a le focus. */
const basculerDepuisFocus = () => {
  const cadre = document.activeElement instanceof HTMLElement ? document.activeElement.getBoundingClientRect() : new DOMRect(innerWidth / 2, innerHeight / 2, 0, 0);
  return basculerHabillage({ x: cadre.left + cadre.width / 2, y: cadre.top + cadre.height / 2 });
};

export function Preferences({ ouverte, fermer }: { ouverte: boolean; fermer: () => void }) {
  const dire = useDire();
  const habillage = useHabillage();
  const [auteur, setAuteur] = usePreference("auteur", "");
  const [mouvement, setMouvement] = usePreference(cleMouvement, "systeme");
  const [reperes, setReperes] = usePreference(CLE_REPERES, false);
  const [ancre, setAncre] = usePreference(CLE_ANCRE, false);
  const [epure, setEpure] = usePreference(CLE_EPURE, false);
  const [astuces, setAstuces] = usePreference(CLE_ASTUCES, "");
  const choix = choixMouvement(mouvement);
  const erreur = (e: unknown) => dire(`Habillage non changé\u00a0: ${e instanceof Error ? e.message : String(e)}`, { ton: "erreur" });
  const changerHabillage = (voulu: Habillage) => { if (voulu !== habillageCourant()) basculerDepuisFocus().catch(erreur); };

  // Toutes les préférences retirées (habillage compris), chaque composant qui en lit une est prévenu ; « Annuler » les remet.
  const reinitialiser = () => {
    const etaitClair = habillageCourant() === "clair";
    const gardees = reinitialiserPreferences();
    if (etaitClair) basculerDepuisFocus().catch(erreur);
    dire("Préférences réinitialisées.", { action: { libelle: "Annuler", executer: () => {
      restaurerPreferences(gardees);
      if (etaitClair && habillageCourant() !== "clair") basculerHabillage({ x: innerWidth / 2, y: innerHeight / 2 }).catch(erreur);
    } } });
  };

  return (
    <Fenetre ouverte={ouverte} onFermer={fermer} titre="Préférences" description="Retenues sur ce poste, d'une session à l'autre." largeur={560} pied={<Bouton variante="principal" onClick={fermer}>Terminé</Bouton>}>
      <div className="ai-preferences" data-essai="preferences">
        <section>
          <Champ libelle="Auteur des commentaires" aide="Ce nom signe chaque commentaire saisi sur ce poste." valeur={auteur} onChange={setAuteur} placeholder="Prénom Nom" icone="utilisateur" />
        </section>
        <section>
          <h3>Affichage</h3>
          <div className="ai-pref-ligne"><span>Habillage</span><Segmente libelle="Habillage" valeur={habillage} options={[{ valeur: "sombre", libelle: "Sombre", icone: "lune" }, { valeur: "clair", libelle: "Clair", icone: "soleil" }]} onChange={changerHabillage} /></div>
          <div className="ai-pref-ligne"><span>Mouvement<small>{AIDE_MOUVEMENT[choix]}</small></span><Segmente libelle="Mouvement" valeur={choix} options={MOUVEMENTS} onChange={setMouvement} /></div>
          <Bascule libelle="Repères d'Excel dans la grille" aide="Lettres des colonnes et numéros des lignes, comme dans Excel." active={reperes} onChange={setReperes} />
          <Bascule libelle="Volet des écarts ancré" aide="Le volet reste ouvert à côté du tableau au lieu de s'ouvrir par-dessus." active={ancre} onChange={setAncre} />
          <Bascule libelle="Mode épuré" aide={"Il ne reste que le tableau\u00a0; la barre revient en touchant le haut de l'écran, Échap quitte le mode (Ctrl+Maj+E)."} active={epure} onChange={setEpure} />
        </section>
        <section>
          <h3>Visite et astuces</h3>
          <div className="ai-pref-boutons">
            <Bouton icone="presenter" onClick={() => { fermer(); rejouerVisite(); }}>Rejouer la visite</Bouton>
            <Bouton icone="info" disabled={!astuces} onClick={() => { setAstuces(""); dire("Les astuces reparaîtront à la première rencontre de chaque geste.", { ton: "succes" }); }}>Revoir les astuces</Bouton>
          </div>
        </section>
        <section className="ai-pref-fin">
          <Bouton variante="danger" icone="actualiser" onClick={reinitialiser} data-essai="reinitialiser">Réinitialiser les préférences</Bouton>
        </section>
      </div>
    </Fenetre>
  );
}
