// Encart d'erreur persistant, posé là où l'erreur se produit : message clair, action pour s'en sortir, détail brut dépliable et copiable.
import { AnimatePresence, motion } from "motion/react";
import { useId, useState } from "react";
import { Bouton, BoutonIcone } from "./Bouton";
import { Icone } from "./icones";
import { useDire } from "./Messages";
import { apparition, transitionFerme } from "./mouvement";

export interface ProprietesErreur {
  titre: string;
  /** Ce qui s'est passé, en clair. */
  message: string;
  /** Texte brut (message de l'API, chemin, cellule) : replié par défaut. */
  detail?: string;
  action?: { libelle: string; executer: () => void };
  /** Sans lui, l'encart reste tant que l'erreur existe. */
  onFermer?: () => void;
}

export function Erreur({ titre, message, detail, action, onFermer }: ProprietesErreur) {
  const [deplie, setDeplie] = useState(false);
  const idDetail = useId();
  const dire = useDire();
  const copier = (texte: string) => navigator.clipboard.writeText(texte).then(() => dire("Détail copié", { ton: "succes" }), (raison: unknown) => dire(`Copie impossible : ${raison instanceof Error ? raison.message : String(raison)}`, { ton: "erreur" }));
  return (
    <motion.div className="encart-erreur" role="alert" variants={apparition} initial="cache" animate="visible" exit="sortie" layout layoutDependency={deplie} transition={transitionFerme}>
      <Icone nom="erreur" taille={20} />
      <div className="erreur-corps">
        <strong>{titre}</strong>
        <p>{message}</p>
        {(action || detail !== undefined) && (
          <div className="erreur-actions">
            {action && <Bouton variante="secondaire" taille="petit" onClick={action.executer}>{action.libelle}</Bouton>}
            {detail !== undefined && <Bouton variante="discret" taille="petit" iconeFin={deplie ? "chevronHaut" : "chevronBas"} aria-expanded={deplie} aria-controls={idDetail} onClick={() => setDeplie(!deplie)}>{deplie ? "Masquer le détail" : "Voir le détail"}</Bouton>}
          </div>
        )}
        <AnimatePresence initial={false}>
          {deplie && detail !== undefined && (
            <motion.div key="detail" id={idDetail} className="erreur-detail" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={transitionFerme}>
              <pre>{detail}</pre>
              <BoutonIcone icone="copier" libelle="Copier le détail" taille="petit" onClick={() => copier(detail)} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      {onFermer && <BoutonIcone icone="fermer" libelle="Fermer" taille="petit" onClick={onFermer} />}
    </motion.div>
  );
}
