// Listes de choix (Floating UI) : liste déroulante à frappe directe, liste avec saisie qui filtre ; clavier complet, pastille active qui glisse.
import { autoUpdate, flip, FloatingFocusManager, FloatingNode, FloatingPortal, offset, size, useClick, useDismiss, useFloating, useFloatingNodeId, useInteractions, useListNavigation, useRole, useTypeahead } from "@floating-ui/react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode, type SyntheticEvent } from "react";
import { CadreChamp, descriptionDe, type CadreDeChamp } from "./Champs";
import { origineDe } from "./flottant";
import { Icone, type NomIcone } from "./icones";
import { naissance, transitionFerme } from "./mouvement";

export interface OptionListe<T extends string> {
  valeur: T;
  libelle: string;
  /** Précision sous le libellé (feuille, dimensions, date…). */
  detail?: string;
  icone?: NomIcone;
  desactive?: boolean;
}

export interface ProprietesListe<T extends string> extends CadreDeChamp {
  valeur: T | null;
  options: OptionListe<T>[];
  onChange: (valeur: T) => void;
  placeholder?: string;
  desactive?: boolean;
}

// La couche prend au moins la largeur du champ et s'arrête au bord de la fenêtre.
const placementListe = { placement: "bottom-start" as const, whileElementsMounted: autoUpdate, middleware: [offset(4), flip({ padding: 8 }), size({ padding: 8, apply: ({ rects, availableHeight, elements }) => { elements.floating.style.minWidth = `${rects.reference.width}px`; elements.floating.style.setProperty("--hauteur-disponible", `${availableHeight}px`); } })] };

// Floating UI type ses gestionnaires sur Element : le champ de saisie est vérifié, sans conversion forcée.
function champDe(evenement: SyntheticEvent<Element>): HTMLInputElement {
  if (!(evenement.currentTarget instanceof HTMLInputElement)) throw new Error("Liste avec saisie : l'événement ne vient pas du champ de saisie");
  return evenement.currentTarget;
}

const sansAccents = (texte: string) => texte.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Libellé avec le passage qui correspond à la recherche surligné. */
function Surligne({ texte, recherche }: { texte: string; recherche: string }) {
  const debut = recherche ? sansAccents(texte).indexOf(sansAccents(recherche)) : -1;
  if (debut < 0) return <>{texte}</>;
  return <>{texte.slice(0, debut)}<mark>{texte.slice(debut, debut + recherche.length)}</mark>{texte.slice(debut + recherche.length)}</>;
}

/** Contenu d'une option : pastille active qui glisse d'une option à l'autre, icône, libellé, précision, coche du choix. */
function ContenuOption({ option, active, choisie, pastille, libelle }: { option: OptionListe<string>; active: boolean; choisie: boolean; pastille: string; libelle: ReactNode }) {
  return (
    <>
      {active && <motion.span layoutId={pastille} layoutDependency={option.valeur} className="option-pastille" transition={transitionFerme} />}
      {option.icone && <Icone nom={option.icone} taille={16} />}
      <span className="option-texte">
        <span>{libelle}</span>
        {option.detail && <small>{option.detail}</small>}
      </span>
      {choisie && <Icone nom="coche" taille={16} />}
    </>
  );
}

export function Liste<T extends string>({ libelle, libelleMasque, aide, erreur, valeur, options, onChange, placeholder = "Choisir", desactive }: ProprietesListe<T>) {
  const id = useId();
  const pastille = useId();
  const [ouverte, setOuverte] = useState(false);
  const [active, setActive] = useState<number | null>(null);
  const indexChoisi = options.findIndex((option) => option.valeur === valeur);
  const choisie = indexChoisi < 0 ? null : indexChoisi;
  const nodeId = useFloatingNodeId();
  const { refs, floatingStyles, context, placement } = useFloating({ nodeId, open: ouverte, onOpenChange: setOuverte, ...placementListe });
  const elements = useRef<Array<HTMLElement | null>>([]);
  const libelles = useRef<Array<string | null>>([]);
  const enFrappe = useRef(false);
  useEffect(() => {
    libelles.current = options.map((option) => (option.desactive ? null : option.libelle));
  });
  const choisir = (index: number) => {
    onChange(options[index].valeur);
    setOuverte(false);
  };
  const { getReferenceProps, getFloatingProps, getItemProps } = useInteractions([
    useClick(context, { event: "mousedown" }),
    useDismiss(context),
    useRole(context, { role: "listbox" }),
    useListNavigation(context, { listRef: elements, activeIndex: active, selectedIndex: choisie, onNavigate: setActive, loop: true }),
    useTypeahead(context, { listRef: libelles, activeIndex: active, selectedIndex: choisie, onMatch: (index) => (ouverte ? setActive(index) : choisir(index)), onTypingChange: (frappe) => { enFrappe.current = frappe; } }),
  ]);
  const option = choisie === null ? null : options[choisie];
  return (
    <CadreChamp id={id} libelle={libelle} libelleMasque={libelleMasque} aide={aide} erreur={erreur} desactive={desactive}>
      <button id={id} ref={refs.setReference} type="button" className="liste-declencheur" disabled={desactive} aria-invalid={erreur ? true : undefined} aria-describedby={descriptionDe(id, { libelle, aide, erreur })} {...getReferenceProps()}>
        {option?.icone && <Icone nom={option.icone} taille={16} />}
        <span className={option ? "liste-valeur" : "liste-attente"}>{option?.libelle ?? placeholder}</span>
        <motion.span className="liste-chevron" animate={{ rotate: ouverte ? 180 : 0 }} transition={transitionFerme}><Icone nom="chevronBas" taille={16} /></motion.span>
      </button>
      <FloatingNode id={nodeId}>
        <FloatingPortal>
          <AnimatePresence>
            {ouverte && (
              <FloatingFocusManager context={context} modal={false}>
                <div ref={refs.setFloating} className="couche" style={floatingStyles} {...getFloatingProps()}>
                  <motion.div className="liste-options" style={{ transformOrigin: origineDe(placement) }} variants={naissance} initial="cache" animate="visible" exit="sortie">
                    {options.map((o, i) => (
                      <div key={o.valeur} ref={(noeud) => { elements.current[i] = noeud; }} role="option" className="option" tabIndex={i === active ? 0 : -1} aria-selected={i === choisie} aria-disabled={o.desactive || undefined} {...getItemProps({ onClick: () => { if (!o.desactive) choisir(i); }, onKeyDown: (evenement) => { if (evenement.key === "Enter" || (evenement.key === " " && !enFrappe.current)) { evenement.preventDefault(); if (!o.desactive) choisir(i); } } })}>
                        <ContenuOption option={o} active={i === active} choisie={i === choisie} pastille={pastille} libelle={o.libelle} />
                      </div>
                    ))}
                  </motion.div>
                </div>
              </FloatingFocusManager>
            )}
          </AnimatePresence>
        </FloatingPortal>
      </FloatingNode>
    </CadreChamp>
  );
}

export interface ProprietesListeRecherche<T extends string> extends ProprietesListe<T> {
  /** Texte affiché quand aucune option ne correspond à la saisie. */
  vide?: string;
}

export function ListeRecherche<T extends string>({ libelle, libelleMasque, aide, erreur, valeur, options, onChange, placeholder = "Rechercher", desactive, vide = "Aucun résultat" }: ProprietesListeRecherche<T>) {
  const id = useId();
  const pastille = useId();
  // Saisie en cours ; null hors saisie : le champ montre alors le libellé du choix.
  const [saisie, setSaisie] = useState<string | null>(null);
  const [ouverte, setOuverte] = useState(false);
  const [active, setActive] = useState<number | null>(null);
  const nodeId = useFloatingNodeId();
  const changerOuverture = (etat: boolean) => {
    setOuverte(etat);
    if (!etat) setSaisie(null);
  };
  const { refs, floatingStyles, context, placement } = useFloating({ nodeId, open: ouverte, onOpenChange: changerOuverture, ...placementListe });
  const elements = useRef<Array<HTMLElement | null>>([]);
  const recherche = saisie ?? "";
  const retenues = options.filter((option) => sansAccents(`${option.libelle} ${option.detail ?? ""}`).includes(sansAccents(recherche)));
  const choisir = (option: OptionListe<T>) => {
    if (option.desactive) return;
    onChange(option.valeur);
    changerOuverture(false);
  };
  const { getReferenceProps, getFloatingProps, getItemProps } = useInteractions([
    useRole(context, { role: "listbox" }),
    useDismiss(context),
    useListNavigation(context, { listRef: elements, activeIndex: active, onNavigate: setActive, virtual: true, loop: true }),
  ]);
  const option = options.find((o) => o.valeur === valeur);
  const surTouche = (evenement: KeyboardEvent<Element>) => {
    if (evenement.key !== "Enter" || active === null || !retenues[active]) return;
    evenement.preventDefault();
    choisir(retenues[active]);
  };
  const surSaisie = (texte: string) => {
    setSaisie(texte);
    setOuverte(true);
    setActive(0);
  };
  return (
    <CadreChamp id={id} libelle={libelle} libelleMasque={libelleMasque} aide={aide} erreur={erreur} desactive={desactive}>
      <Icone nom="recherche" taille={16} />
      <input id={id} ref={refs.setReference} type="text" autoComplete="off" spellCheck={false} placeholder={option?.libelle ?? placeholder} disabled={desactive} aria-invalid={erreur ? true : undefined} aria-describedby={descriptionDe(id, { libelle, aide, erreur })} {...getReferenceProps({ value: saisie ?? option?.libelle ?? "", onChange: (evenement) => surSaisie(champDe(evenement).value), onClick: () => setOuverte(true), onFocus: (evenement) => champDe(evenement).select(), onKeyDown: surTouche })} />
      <button type="button" tabIndex={-1} className="liste-chevron" aria-label={ouverte ? "Fermer la liste" : "Ouvrir la liste"} disabled={desactive} onClick={() => changerOuverture(!ouverte)}>
        <motion.span animate={{ rotate: ouverte ? 180 : 0 }} transition={transitionFerme}><Icone nom="chevronBas" taille={16} /></motion.span>
      </button>
      <FloatingNode id={nodeId}>
        <FloatingPortal>
          <AnimatePresence>
            {ouverte && (
              <FloatingFocusManager context={context} initialFocus={-1} modal={false}>
                <div ref={refs.setFloating} className="couche" style={floatingStyles} {...getFloatingProps()}>
                  <motion.div className="liste-options" style={{ transformOrigin: origineDe(placement) }} variants={naissance} initial="cache" animate="visible" exit="sortie">
                    {retenues.map((o, i) => (
                      <div key={o.valeur} ref={(noeud) => { elements.current[i] = noeud; }} role="option" className="option" aria-selected={o.valeur === valeur} aria-disabled={o.desactive || undefined} {...getItemProps({ onClick: () => choisir(o) })}>
                        <ContenuOption option={o} active={i === active} choisie={o.valeur === valeur} pastille={pastille} libelle={<Surligne texte={o.libelle} recherche={recherche} />} />
                      </div>
                    ))}
                    {retenues.length === 0 && <p className="liste-aucun">{vide} pour « {recherche} »</p>}
                  </motion.div>
                </div>
              </FloatingFocusManager>
            )}
          </AnimatePresence>
        </FloatingPortal>
      </FloatingNode>
    </CadreChamp>
  );
}
