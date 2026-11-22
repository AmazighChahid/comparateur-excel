// Dossiers récents de l'accueil : liste sous l'ouverture (rouvrir d'un clic, épingler, retirer ; introuvable grisé, classeurs à rajouter signalés), et menu de la barre quand un dossier est ouvert.
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { useParcours } from "../../etat";
import { cheminAbrege, type DossierRecent } from "../../fichiers";
import { BoutonIcone, cascade, Icone, Infobulle, Menu, Pastille, type ElementMenu, type NomIcone } from "../../ui";
import { dateLisible } from "../communs";

const ICONES: Record<DossierRecent["mode"], NomIcone> = { chemin: "dossier", choix: "dossierOuvert", fichiers: "classeur" };
const aRajouter = (r: DossierRecent) => r.ajouts.some((a) => !a.poignee);
const bulleDe = (r: DossierRecent) => (r.chemin ? cheminAbrege(r.chemin) : r.mode === "choix" ? "Dossier choisi dans la fenêtre du système" : `Classeurs ajoutés\u00a0: ${r.ajouts.map((a) => a.nom).join(", ")}`);

/** Liste des dossiers récents, sous la carte d'ouverture ; rien quand elle est vide. */
export function ListeRecents() {
  const { recents = [], rouvrirDossierRecent, epinglerDossierRecent, retirerDossierRecent } = useParcours();
  const [enCours, setEnCours] = useState<string | null>(null);
  if (!recents.length) return null;
  const rouvrir = async (id: string) => {
    setEnCours(id);
    await rouvrirDossierRecent(id);
    setEnCours(null);
  };
  return (
    <section className="ac-recents" aria-label="Dossiers récents" data-essai="dossiers-recents">
      <h2>Dossiers récents</h2>
      <ul>
        <AnimatePresence initial={false}>
          {recents.map((r, i) => (
            <motion.li key={r.id} layout className={`ac-recent${r.introuvable ? " introuvable" : ""}`} variants={cascade} custom={i} initial="cache" animate="visible" exit="sortie" data-essai="dossier-recent" data-id={r.id}>
              <Infobulle contenu={bulleDe(r)}>
                <button type="button" className="ac-recent-ouvrir" disabled={r.introuvable || enCours !== null} aria-busy={enCours === r.id || undefined} onClick={() => void rouvrir(r.id)}>
                  <Icone nom={r.epingle ? "epingle" : ICONES[r.mode]} taille={18} />
                  <span className="ac-recent-texte">
                    <b>{r.libelle.split(/[\\/]/).filter(Boolean).at(-1) ?? r.libelle}</b>
                    <small>Ouvert le {dateLisible(r.ouvert)}{r.revue ? ` · revue «\u00a0${r.revue}\u00a0»` : ""}</small>
                  </span>
                  {r.introuvable && <Pastille ton="discret" icone="avertissement">Introuvable</Pastille>}
                  {!r.introuvable && aRajouter(r) && <Pastille ton="avertissement" icone="televerser">Classeurs à rajouter</Pastille>}
                </button>
              </Infobulle>
              <span className="ac-recent-actions">
                {!r.introuvable && <BoutonIcone icone="epingle" taille="petit" actif={r.epingle} libelle={r.epingle ? "Désépingler" : "Épingler en tête"} onClick={() => epinglerDossierRecent(r.id, !r.epingle)} data-essai="epingler-recent" />}
                <BoutonIcone icone="fermer" taille="petit" libelle="Retirer de la liste" onClick={() => retirerDossierRecent(r.id)} data-essai="retirer-recent" />
              </span>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </section>
  );
}

/** Menu « Dossiers récents » de la barre de l'accueil, quand un dossier est ouvert : rouvrir un autre dossier d'un clic. */
export function MenuRecents() {
  const { recents = [], rouvrirDossierRecent } = useParcours();
  const elements: ElementMenu[] = [{ type: "titre", libelle: "Dossiers récents" }, ...recents.map((r): ElementMenu => ({ libelle: r.libelle.split(/[\\/]/).filter(Boolean).at(-1) ?? r.libelle, icone: r.epingle ? "epingle" : ICONES[r.mode], desactive: r.introuvable, action: () => void rouvrirDossierRecent(r.id) }))];
  if (recents.length < 2) return null;
  return (
    <Menu elements={elements} placement="bottom-end">
      <BoutonIcone icone="historique" libelle="Dossiers récents" data-essai="menu-recents" />
    </Menu>
  );
}
