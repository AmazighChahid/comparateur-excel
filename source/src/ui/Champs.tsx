// Champs de saisie : texte, texte long, nombre à la française ; libellé, aide et erreur annoncés aux lecteurs d'écran.
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useId, useState, type KeyboardEvent, type ReactNode } from "react";
import { Icone, type NomIcone } from "./icones";
import { apparition, useSecousse } from "./mouvement";
import { formaterNombre, lireNombre } from "./nombres";

/** Ce que tout champ porte autour de sa saisie. */
export interface CadreDeChamp {
  libelle: string;
  /** Libellé lu par les lecteurs d'écran seulement (champ de recherche d'une barre d'outils). */
  libelleMasque?: boolean;
  aide?: ReactNode;
  /** Erreur affichée sous le champ, à la place de l'aide ; son apparition secoue le champ. */
  erreur?: string | null;
}

/** Identifiant du texte qui décrit le champ : l'erreur, sinon l'aide. */
export const descriptionDe = (id: string, { aide, erreur }: CadreDeChamp): string | undefined => (erreur ? `${id}-erreur` : aide ? `${id}-aide` : undefined);

/** Libellé, cadre de saisie, aide ou erreur : la mise en page commune des champs et des listes. */
export function CadreChamp({ id, libelle, libelleMasque, aide, erreur, desactive, children }: CadreDeChamp & { id: string; desactive?: boolean; children: ReactNode }) {
  const [portee, secouer] = useSecousse<HTMLDivElement>();
  useEffect(() => {
    if (erreur) secouer();
  }, [erreur]);
  return (
    <div className={`champ${erreur ? " en-erreur" : ""}${desactive ? " desactive" : ""}`}>
      <label htmlFor={id} className={libelleMasque ? "lecteur" : "champ-libelle"}>{libelle}</label>
      <div ref={portee} className="champ-cadre">{children}</div>
      <AnimatePresence initial={false} mode="popLayout">
        {erreur ? (
          <motion.p key="erreur" id={`${id}-erreur`} className="champ-erreur" variants={apparition} initial="cache" animate="visible" exit="sortie">
            <Icone nom="erreur" taille={14} />
            {erreur}
          </motion.p>
        ) : aide ? (
          <motion.p key="aide" id={`${id}-aide`} className="champ-aide" variants={apparition} initial="cache" animate="visible" exit="sortie">{aide}</motion.p>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

export interface ProprietesChamp extends CadreDeChamp {
  valeur: string;
  onChange: (valeur: string) => void;
  placeholder?: string;
  icone?: NomIcone;
  suffixe?: ReactNode;
  /** Zone de texte qui grandit avec son contenu. */
  multiligne?: boolean;
  /** « recherche » ajoute le bouton d'effacement. */
  type?: "texte" | "recherche";
  autoFocus?: boolean;
  desactive?: boolean;
  onKeyDown?: (evenement: KeyboardEvent<HTMLElement>) => void;
  onBlur?: () => void;
}

export function Champ({ libelle, libelleMasque, aide, erreur, valeur, onChange, placeholder, icone, suffixe, multiligne, type = "texte", autoFocus, desactive, onKeyDown, onBlur }: ProprietesChamp) {
  const id = useId();
  const commun = { id, value: valeur, placeholder, autoFocus, disabled: desactive, onKeyDown, onBlur, "aria-invalid": erreur ? true : undefined, "aria-describedby": descriptionDe(id, { libelle, aide, erreur }) };
  return (
    <CadreChamp id={id} libelle={libelle} libelleMasque={libelleMasque} aide={aide} erreur={erreur} desactive={desactive}>
      {icone && <Icone nom={icone} taille={16} />}
      {multiligne ? <textarea {...commun} rows={3} onChange={(evenement) => onChange(evenement.target.value)} /> : <input {...commun} type={type === "recherche" ? "search" : "text"} autoComplete="off" spellCheck={type !== "recherche"} onChange={(evenement) => onChange(evenement.target.value)} />}
      <AnimatePresence initial={false}>
        {type === "recherche" && valeur !== "" && (
          <motion.button key="effacer" type="button" className="champ-effacer" aria-label="Effacer la recherche" onClick={() => onChange("")} variants={apparition} initial="cache" animate="visible" exit="sortie">
            <Icone nom="fermer" taille={14} />
          </motion.button>
        )}
      </AnimatePresence>
      {suffixe && <span className="champ-suffixe">{suffixe}</span>}
    </CadreChamp>
  );
}

export interface ProprietesChampNombre extends CadreDeChamp {
  valeur: number | null;
  onChange: (valeur: number | null) => void;
  min?: number;
  max?: number;
  /** Pas des flèches ↑ ↓ ; Maj le décuple. */
  pas?: number;
  decimales?: number;
  unite?: string;
  placeholder?: string;
  autoFocus?: boolean;
  desactive?: boolean;
}

export function ChampNombre({ libelle, libelleMasque, aide, erreur, valeur, onChange, min = -Infinity, max = Infinity, pas = 1, decimales = 0, unite, placeholder, autoFocus, desactive }: ProprietesChampNombre) {
  const id = useId();
  // Texte en cours de saisie ; null hors saisie : la valeur s'affiche alors formatée.
  const [saisie, setSaisie] = useState<string | null>(null);
  const lu = saisie === null ? valeur : lireNombre(saisie);
  const bornes = Number.isFinite(min) && Number.isFinite(max) ? `entre ${formaterNombre(min, { decimales })} et ${formaterNombre(max, { decimales })}` : Number.isFinite(min) ? `d'au moins ${formaterNombre(min, { decimales })}` : `d'au plus ${formaterNombre(max, { decimales })}`;
  const erreurSaisie = lu !== null && Number.isNaN(lu) ? "Saisir un nombre, par exemple 12,5" : lu !== null && (lu < min || lu > max) ? `Saisir un nombre ${bornes}` : null;
  const erreurAffichee = erreurSaisie ?? erreur;
  const enTexte = (n: number) => String(n).replace(".", ",");
  const pousser = (sens: 1 | -1, fois: number) => {
    const suivant = Math.min(max, Math.max(min, Number(((valeur ?? 0) + sens * pas * fois).toFixed(decimales))));
    onChange(suivant);
    if (saisie !== null) setSaisie(enTexte(suivant));
  };
  const surTouche = (evenement: KeyboardEvent<HTMLInputElement>) => {
    if (evenement.key !== "ArrowUp" && evenement.key !== "ArrowDown") return;
    evenement.preventDefault();
    pousser(evenement.key === "ArrowUp" ? 1 : -1, evenement.shiftKey ? 10 : 1);
  };
  const surSaisie = (texte: string) => {
    setSaisie(texte);
    const n = lireNombre(texte);
    if (n === null || (!Number.isNaN(n) && n >= min && n <= max)) onChange(n);
  };
  const garderFocus = (evenement: { preventDefault: () => void }) => evenement.preventDefault();
  return (
    <CadreChamp id={id} libelle={libelle} libelleMasque={libelleMasque} aide={aide} erreur={erreurAffichee} desactive={desactive}>
      <input id={id} className="chiffres" type="text" inputMode="decimal" autoComplete="off" placeholder={placeholder} autoFocus={autoFocus} disabled={desactive} aria-invalid={erreurAffichee ? true : undefined} aria-describedby={descriptionDe(id, { libelle, aide, erreur: erreurAffichee })} value={saisie ?? (valeur === null ? "" : formaterNombre(valeur, { decimales }))} onFocus={() => setSaisie(valeur === null ? "" : enTexte(valeur))} onChange={(evenement) => surSaisie(evenement.target.value)} onBlur={() => setSaisie(null)} onKeyDown={surTouche} />
      {unite && <span className="champ-suffixe">{unite}</span>}
      <span className="champ-pas">
        <button type="button" tabIndex={-1} aria-label="Augmenter" disabled={desactive} onMouseDown={garderFocus} onClick={() => pousser(1, 1)}><Icone nom="chevronHaut" taille={12} /></button>
        <button type="button" tabIndex={-1} aria-label="Diminuer" disabled={desactive} onMouseDown={garderFocus} onClick={() => pousser(-1, 1)}><Icone nom="chevronBas" taille={12} /></button>
      </span>
    </CadreChamp>
  );
}
