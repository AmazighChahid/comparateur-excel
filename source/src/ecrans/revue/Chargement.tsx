// Ouverture d'une revue : squelette de l'écran de revue, étape réelle en cours, classeur d'une version introuvable à désigner ou version à retirer, échec à l'écran.
import { motion } from "motion/react";
import { useState } from "react";
import { useActions, useParcours, useSession } from "../../etat";
import { apparition, Bouton, Erreur, Icone, Liste, Progression, Squelette } from "../../ui";
import { dateLisible, Marque } from "../communs";

const CLASSEUR = /\.(xlsx|xlsm)$/i;

function Introuvable() {
  const { question } = useParcours();
  const { entrees } = useSession();
  const [choix, setChoix] = useState<string | null>(null);
  if (question?.sorte !== "introuvable") return null;
  const { version } = question;
  const options = entrees.filter((e) => CLASSEUR.test(e.nom)).map((e) => ({ valeur: e.nom, libelle: e.nom, detail: dateLisible(e.modifie) }));
  return (
    <motion.div className="rv-question" variants={apparition} initial="cache" animate="visible" role="alertdialog" aria-label="Classeur introuvable" data-essai="introuvable">
      <Icone nom="avertissement" taille={20} />
      <div>
        <strong>Classeur de la version «&nbsp;{version.libelle}&nbsp;» introuvable</strong>
        <p>{version.regle ? `Aucun classeur du dossier dont le nom contient «\u00a0${version.regle.contient}\u00a0» au rang ${version.regle.rang + 1}.` : `«\u00a0${version.classeur}\u00a0» n'est plus dans le dossier.`} Désignez le classeur qui le remplace, ou retirez la version de la revue.</p>
        <Liste libelle="Classeur de remplacement" valeur={choix} options={options} onChange={setChoix} placeholder="Choisir un classeur" />
        <div className="rv-question-actions">
          <Bouton variante="principal" icone="coche" disabled={!choix} onClick={() => choix && question.repondre(choix)} data-essai="designer">Utiliser ce classeur</Bouton>
          <Bouton variante="danger" icone="supprimer" onClick={() => question.repondre(null)}>Retirer la version</Bouton>
        </div>
      </div>
    </motion.div>
  );
}

export function ChargementRevue() {
  const { chargement, incident, question } = useParcours();
  const actions = useActions();
  return (
    <div className="ec rv rv-chargement" aria-busy={chargement !== null}>
      <header className="rv-chargement-haut">
        <Marque />
        <Squelette largeur={260} hauteur={22} forme="bloc" />
        <Squelette largeur={150} hauteur={22} forme="bloc" />
      </header>
      <div className="rv-corps">
        <aside className="rv-volet-squelette">{Array.from({ length: 12 }, (_, i) => <Squelette key={i} hauteur={14} />)}</aside>
        <main className="rv-centre rv-grille-squelette">
          {Array.from({ length: 16 }, (_, i) => <div key={i} className="rv-squelette-ligne">{Array.from({ length: 8 }, (_, j) => <Squelette key={j} hauteur={14} />)}</div>)}
        </main>
      </div>
      <div className="rv-bas-pied"><Squelette largeur={320} hauteur={16} forme="bloc" /></div>
      <div className="rv-chargement-carte" data-essai="chargement">
        {incident?.ou === "ouverture" ? (
          <Erreur titre={incident.titre} message={incident.message} detail={incident.detail} action={{ libelle: "Revenir à l'accueil", executer: actions.fermerRevue }} />
        ) : (
          <>
            <h2>Ouverture de «&nbsp;{chargement?.titre}&nbsp;»</h2>
            {question?.sorte === "introuvable" ? <p className="rv-attente" data-essai="attente-choix"><Icone nom="horloge" taille={16} /> En attente de votre choix&nbsp;: l'ouverture reprend dès qu'il est fait.</p> : <Progression valeur={chargement?.part ?? null} libelle={chargement?.etape ?? "Préparation…"} />}
            <Introuvable />
          </>
        )}
      </div>
    </div>
  );
}
