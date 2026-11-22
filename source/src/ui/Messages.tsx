// Messages brefs empilés en bas à droite : ton, action (« Annuler »), fermeture au temps (décompte CSS suspendu au survol) ou à la main ; crochet useDire.
import { AnimatePresence, motion } from "motion/react";
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { BoutonIcone } from "./Bouton";
import { Icone, type NomIcone } from "./icones";
import { transitionFerme, transitionRebond, transitionSortie } from "./mouvement";

export type TonMessage = "succes" | "info" | "avertissement" | "erreur";

export interface OptionsMessage {
  ton?: TonMessage;
  /** Action proposée dans le message ; le message se ferme quand elle est choisie. */
  action?: { libelle: string; executer: () => void };
  /** Durée d'affichage en ms ; null : le message reste jusqu'à ce qu'on le ferme. Par défaut 5 s, 8 s avec une action, sans limite pour une erreur. */
  duree?: number | null;
}

/** Affiche un message bref ; rend son identifiant, pour le fermer plus tôt. */
export type Dire = (texte: string, options?: OptionsMessage) => number;

interface Message extends OptionsMessage {
  id: number;
  texte: string;
  ton: TonMessage;
  duree: number | null;
}

interface Messagerie {
  dire: Dire;
  fermer: (id: number) => void;
}

const ContexteMessages = createContext<Messagerie | null>(null);
const icones: Record<TonMessage, NomIcone> = { succes: "succes", info: "info", avertissement: "avertissement", erreur: "erreur" };
// Au-delà, le plus ancien s'efface.
const maximum = 4;

function useMessagerie(): Messagerie {
  const messagerie = useContext(ContexteMessages);
  if (!messagerie) throw new Error("useDire est appelé hors de <FournisseurInterface>");
  return messagerie;
}

export const useDire = (): Dire => useMessagerie().dire;
export const useFermerMessage = (): ((id: number) => void) => useMessagerie().fermer;

export function Messages({ children }: { children: ReactNode }) {
  const [liste, setListe] = useState<Message[]>([]);
  const suivant = useRef(0);
  const fermer = useCallback((id: number) => setListe((messages) => messages.filter((message) => message.id !== id)), []);
  const dire = useCallback<Dire>((texte, { ton = "info", action, duree } = {}) => {
    const id = ++suivant.current;
    const tenue = duree !== undefined ? duree : ton === "erreur" ? null : action ? 8000 : 5000;
    setListe((messages) => [...messages, { id, texte, ton, action, duree: tenue }].slice(-maximum));
    return id;
  }, []);
  const messagerie = useMemo(() => ({ dire, fermer }), [dire, fermer]);
  return (
    <ContexteMessages.Provider value={messagerie}>
      {children}
      <section className="messages" aria-label="Messages" aria-live="polite">
        <AnimatePresence initial={false}>
          {liste.map((message) => (
            <motion.div key={message.id} layout role={message.ton === "erreur" ? "alert" : "status"} className={`message ${message.ton}`} initial={{ opacity: 0, y: 24, scale: 0.94 }} animate={{ opacity: 1, y: 0, scale: 1, transition: transitionRebond }} exit={{ opacity: 0, x: 32, scale: 0.98, transition: transitionSortie }} transition={transitionFerme}>
              <Icone nom={icones[message.ton]} taille={18} />
              <span className="message-texte">{message.texte}</span>
              {message.action && <button type="button" className="message-action" onClick={() => { message.action?.executer(); fermer(message.id); }}>{message.action.libelle}</button>}
              <BoutonIcone icone="fermer" libelle="Fermer le message" taille="petit" onClick={() => fermer(message.id)} />
              {message.duree !== null && <span className="message-decompte" style={{ animationDuration: `${message.duree}ms` }} onAnimationEnd={() => fermer(message.id)} />}
            </motion.div>
          ))}
        </AnimatePresence>
      </section>
    </ContexteMessages.Provider>
  );
}
