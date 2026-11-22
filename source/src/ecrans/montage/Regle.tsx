// Règle de sélection de la version comparée : « le plus récent dont le nom contient … » ; la revue suivante retrouve seule son classeur.
import { AnimatePresence, motion } from "motion/react";
import { choisir } from "../../fichiers";
import type { EntreeDossier, RegleSelection } from "../../types";
import { apparition, Bascule, Champ, Icone, Liste } from "../../ui";

const RANGS = ["Le plus récent", "Le 2e plus récent", "Le 3e plus récent", "Le 4e plus récent", "Le 5e plus récent"];

/** Racine commune proposée pour la règle : le nom sans sa date ni son extension. */
const racine = (nom: string) => nom.replace(/\.(xlsx|xlsm)$/i, "").replace(/[\s_-]*(20\d\d[-_ .]\d\d.*|v\d+.*)$/i, "").trim();

interface Proprietes { entrees: EntreeDossier[]; regle: RegleSelection | null; classeur: string | null; principal: string; onChange: (maj: { regle: RegleSelection | null; classeur?: string | null }) => void }

export function Regle({ entrees, regle, classeur, principal, onChange }: Proprietes) {
  const basculer = (active: boolean) => {
    if (!active) return onChange({ regle: null });
    const contient = racine(classeur ?? principal);
    const rang = RANGS.findIndex((_, r) => choisir(entrees, { contient, rang: r })?.nom === classeur);
    const suivante = { contient, rang: Math.max(0, rang) };
    onChange({ regle: suivante, classeur: choisir(entrees, suivante)?.nom ?? null });
  };
  const poser = (maj: Partial<RegleSelection>) => {
    if (!regle) return;
    const suivante = { ...regle, ...maj };
    onChange({ regle: suivante, classeur: choisir(entrees, suivante)?.nom ?? null });
  };
  return (
    <div className="mo-regle-zone">
      <Bascule active={regle !== null} onChange={basculer} libelle="Retrouver le classeur par une règle" aide="«&nbsp;Le plus récent dont le nom contient …&nbsp;»&nbsp;: la revue suivante se monte seule." />
      <AnimatePresence initial={false}>
        {regle && (
          <motion.div className="mo-regle" variants={apparition} initial="cache" animate="visible" exit="sortie">
            <Champ libelle="Nom contenant" valeur={regle.contient} onChange={(contient) => poser({ contient })} icone="filtre" />
            <Liste libelle="Rang" valeur={String(regle.rang)} options={RANGS.map((libelle, i) => ({ valeur: String(i), libelle }))} onChange={(rang) => poser({ rang: Number(rang) })} />
            <p className={`mo-regle-resultat${classeur ? "" : " vide"}`} role="status"><Icone nom={classeur ? "coche" : "avertissement"} taille={16} />{classeur ? <>Aujourd'hui&nbsp;: <b>{classeur}</b></> : "Aucun classeur du dossier ne répond à cette règle."}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
