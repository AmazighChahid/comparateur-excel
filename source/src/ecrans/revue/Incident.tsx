// Enregistrement à l'écran : erreur en clair avec le texte brut, replis fabriqués au clic depuis la revue courante (autoriser l'écriture, classeur complété, revue en JSON), accord avant de retirer des retouches de l'onglet Revue.
import { AnimatePresence, motion } from "motion/react";
import { useParcours, useSession } from "../../etat";
import { apparition, Bouton, Erreur, Fenetre, Icone } from "../../ui";

function Retouches() {
  const { question } = useParcours();
  const ouverte = question?.sorte === "retouches";
  const repondre = (accord: boolean) => { if (question?.sorte === "retouches") question.repondre(accord); };
  return (
    <Fenetre ouverte={ouverte} onFermer={() => repondre(false)} titre="L'onglet Revue a été retouché dans Excel" description="L'enregistrement régénère cet onglet&nbsp;: ces ajouts seraient retirés. La revue elle-même n'est pas touchée." largeur={480} pied={<><Bouton variante="discret" onClick={() => repondre(false)}>Garder le brouillon</Bouton><Bouton variante="danger" icone="enregistrer" onClick={() => repondre(true)}>Enregistrer quand même</Bouton></>}>
      <ul className="rv-retouches">{question?.sorte === "retouches" && question.retouches.map((r) => <li key={r}><Icone nom="avertissement" taille={16} />{r}</li>)}</ul>
    </Fenetre>
  );
}

export function Incident() {
  const { incident, fermerIncident, autoriser, telechargerClasseur, telechargerRevue } = useParcours();
  const { dossier } = useSession();
  const visible = incident?.ou === "enregistrement" ? incident : null;
  const replis = visible?.replis;
  return (
    <>
      <AnimatePresence>
        {visible && (
          <motion.div key="incident" className="rv-incident" variants={apparition} initial="cache" animate="visible" exit="sortie" data-essai="incident">
            <Erreur titre={visible.titre} message={visible.message} detail={visible.detail} onFermer={fermerIncident} />
            {replis && (
              <div className="rv-replis" data-essai="replis">
                {replis.sansDroit && dossier?.mode !== "fichiers" && <Bouton variante="principal" icone="cadenas" onClick={() => void autoriser()} data-essai="autoriser">Autoriser l'écriture</Bouton>}
                {replis.octets && <Bouton variante="secondaire" icone="telecharger" onClick={() => void telechargerClasseur()} data-essai="telecharger-classeur">Télécharger le classeur complété</Bouton>}
                <Bouton variante="secondaire" icone="fichier" onClick={telechargerRevue} data-essai="telecharger-json">Télécharger la revue (.revue.json)</Bouton>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
      <Retouches />
    </>
  );
}
