// Palette de commandes (Ctrl+K) : née du centre haut en ressort ; recherche tolérante, résultats groupés et virtualisés, clavier complet, commandes récentes retenues.
import { FloatingFocusManager, FloatingNode, FloatingPortal, useDismiss, useFloating, useFloatingNodeId, useInteractions, useRole } from "@floating-ui/react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { AnimatePresence, motion } from "motion/react";
import { useDeferredValue, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { useActions, useSession } from "../etat";
import { duree, fondu, Icone, Touche, transitionFerme, transitionRebond, transitionSortie, usePreference, useRaccourci, Vide } from "../ui";
import { useCommandes } from "./catalogue";
import "./commandes.css";
import type { Passage } from "./recherche";
import { classer, preparerTout, TITRES, type CommandePrete, type Groupe, type Section, type Trouvee } from "./resultats";

const HAUTEUR_TITRE = 30;
const HAUTEUR_COMMANDE = 44;
const PAS_PAGE = 8;
const RECENTES_GARDEES = 8;

// Une commande récente paraît deux fois (Récentes et sa section) : la clé de la rangée porte la section du groupe.
type Rangee = { sorte: "titre"; groupe: Groupe } | { sorte: "commande"; trouvee: Trouvee; rang: number; section: Section };

/** Libellé avec ses passages trouvés surlignés. */
function Surligne({ texte, passages }: { texte: string; passages: Passage[] }) {
  if (!passages.length) return <>{texte}</>;
  const morceaux = [];
  let i = 0;
  for (const [debut, fin] of passages) {
    if (debut > i) morceaux.push(texte.slice(i, debut));
    morceaux.push(<mark key={debut}>{texte.slice(Math.max(debut, i), fin)}</mark>);
    i = Math.max(i, fin);
  }
  morceaux.push(texte.slice(i));
  return <>{morceaux}</>;
}

/** Palette de commandes (Ctrl+K), affichée quand `Session.palette` est vrai. Sans propriété. */
export function Palette() {
  const { palette, presentation } = useSession();
  const actions = useActions();
  const champ = useRef<HTMLInputElement>(null);
  // Élément actif à l'ouverture : il retrouve le focus à la fermeture ; rien d'actif (body) : focus laissé tel quel, sinon Floating UI le donnerait au premier bouton de la page.
  const retour = useRef<HTMLElement | null>(null);
  const etaitOuverte = useRef(false);
  if (palette && !etaitOuverte.current) retour.current = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
  etaitOuverte.current = palette;
  useRaccourci("Ctrl+K", () => actions.ouvrirPalette(!palette), { dansLesChamps: true, actif: !presentation });
  const nodeId = useFloatingNodeId();
  const { refs, context } = useFloating({ nodeId, open: palette, onOpenChange: (ouverte) => { if (!ouverte) actions.ouvrirPalette(false); } });
  const { getFloatingProps } = useInteractions([useDismiss(context, { outsidePressEvent: "mousedown" }), useRole(context, { role: "dialog" })]);
  return (
    <FloatingNode id={nodeId}>
      <FloatingPortal>
        <AnimatePresence>
          {palette && (
            <motion.div key="voile" className="cm-voile" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: fondu }} exit={{ opacity: 0, transition: transitionSortie }}>
              <FloatingFocusManager context={context} initialFocus={champ} returnFocus={retour.current ? retour : false}>
                <motion.div ref={refs.setFloating} className="cm-palette" aria-label="Palette de commandes" data-essai="palette-commandes" style={{ transformOrigin: "50% 0" }} initial={{ opacity: 0, scale: 0.94, y: -18 }} animate={{ opacity: 1, scale: 1, y: 0, transition: transitionRebond }} exit={{ opacity: 0, scale: 0.97, y: -8, transition: transitionSortie }} {...getFloatingProps()}>
                  <Contenu champ={champ} />
                </motion.div>
              </FloatingFocusManager>
            </motion.div>
          )}
        </AnimatePresence>
      </FloatingPortal>
    </FloatingNode>
  );
}

/** Catalogue figé à l'ouverture : la saisie ne le recalcule pas (5 000 écarts préparés une fois). */
function Contenu({ champ }: { champ: RefObject<HTMLInputElement | null> }) {
  const commandes = useCommandes();
  const [pretes] = useState(() => preparerTout(commandes));
  const { ecran } = useSession();
  return <Recherche pretes={pretes} champ={champ} surRevue={ecran === "revue"} />;
}

function Recherche({ pretes, champ, surRevue }: { pretes: CommandePrete[]; champ: RefObject<HTMLInputElement | null>; surRevue: boolean }) {
  const actions = useActions();
  const [brut, setRecentes] = usePreference("commandes.recentes.liste", "");
  // Ids des commandes récentes, un par ligne (aucun id ne porte de saut de ligne).
  const recentes = useMemo(() => brut.split("\n").filter(Boolean), [brut]);
  const [saisie, setSaisie] = useState("");
  const differee = useDeferredValue(saisie);
  const [active, setActive] = useState(0);
  const zone = useRef<HTMLDivElement>(null);
  const liste = useId();
  const pastille = useId();
  const groupes = useMemo(() => classer(pretes, differee, recentes), [pretes, differee]);
  const rangees = useMemo(() => {
    const r: Rangee[] = [];
    let rang = 0;
    for (const groupe of groupes) {
      r.push({ sorte: "titre", groupe });
      for (const trouvee of groupe.elements) r.push({ sorte: "commande", trouvee, rang: rang++, section: groupe.section });
    }
    return r;
  }, [groupes]);
  const commandes = useMemo(() => rangees.flatMap((r) => (r.sorte === "commande" ? [r] : [])), [rangees]);
  // Résultats trouvés, au-delà des 50 montrés par section.
  const total = groupes.reduce((somme, g) => somme + g.total, 0);
  const virtuel = useVirtualizer({ count: rangees.length, getScrollElement: () => zone.current, estimateSize: (i) => (rangees[i].sorte === "titre" ? HAUTEUR_TITRE : HAUTEUR_COMMANDE), overscan: 8, paddingStart: 4, paddingEnd: 4 });

  // Chaque frappe remet la meilleure correspondance en tête, liste remontée.
  useEffect(() => {
    setActive(0);
    zone.current?.scrollTo({ top: 0 });
  }, [differee]);

  const aller = (rang: number) => {
    if (!commandes.length) return;
    const borne = (rang + commandes.length) % commandes.length;
    setActive(borne);
    virtuel.scrollToIndex(rangees.indexOf(commandes[borne]), { align: "auto" });
  };
  const executer = (commande: CommandePrete) => {
    setRecentes([commande.id, ...recentes.filter((id) => id !== commande.id)].slice(0, RECENTES_GARDEES).join("\n"));
    actions.ouvrirPalette(false);
    // La palette rend d'abord le focus à l'écran ; ce que la commande ouvre vient ensuite.
    window.setTimeout(commande.executer, duree.rapide * 1000);
  };
  /** Premier élément de la section suivante (ou précédente), en boucle. */
  const sectionVoisine = (pas: 1 | -1) => {
    const sections = rangees.flatMap((r, i) => {
      const suivante = rangees[i + 1];
      return r.sorte === "titre" && suivante?.sorte === "commande" ? [suivante.rang] : [];
    });
    const courante = sections.findLastIndex((debut) => debut <= active);
    aller(sections[(courante + pas + sections.length) % sections.length]);
  };
  const toucher = (e: KeyboardEvent<HTMLInputElement>) => {
    const gestes: Record<string, () => void> = { ArrowDown: () => aller(active + 1), ArrowUp: () => aller(active - 1), PageDown: () => aller(Math.min(active + PAS_PAGE, commandes.length - 1)), PageUp: () => aller(Math.max(active - PAS_PAGE, 0)), Tab: () => sectionVoisine(e.shiftKey ? -1 : 1), Enter: () => { if (commandes[active]) executer(commandes[active].trouvee.commande); } };
    const geste = gestes[e.key];
    if (!geste) return;
    e.preventDefault();
    geste();
  };

  const idOption = (rang: number) => `${liste}-${rang}`;
  return (
    <>
      <div className="cm-saisie">
        <Icone nom="recherche" taille={18} />
        <input ref={champ} type="text" role="combobox" aria-expanded="true" aria-controls={liste} aria-autocomplete="list" aria-activedescendant={commandes[active] ? idOption(active) : undefined} aria-label="Chercher une commande, un tableau, un écart" placeholder={surRevue ? "Chercher une action, un tableau, un écart (clé, colonne, commentaire)…" : "Chercher une action…"} autoComplete="off" spellCheck={false} value={saisie} onChange={(e) => setSaisie(e.target.value)} onKeyDown={toucher} />
        <Touche raccourci="Échap" discret />
      </div>
      <div ref={zone} className="cm-zone" id={liste} role="listbox" aria-label="Résultats">
        {rangees.length > 0 ? (
          <div className="cm-piste" style={{ height: virtuel.getTotalSize() }}>
            {virtuel.getVirtualItems().map((v) => {
              const r = rangees[v.index];
              if (r.sorte === "titre") return <div key={`t-${r.groupe.section}`} role="presentation" className="cm-titre" data-section={r.groupe.section} style={{ transform: `translateY(${v.start}px)` }}>{TITRES[r.groupe.section]}{r.groupe.total > r.groupe.elements.length && <span className="chiffres">{r.groupe.elements.length} sur {r.groupe.total}</span>}</div>;
              const { commande, passages } = r.trouvee;
              const estActive = r.rang === active;
              return (
                <div key={`${r.section}-${commande.id}`} id={idOption(r.rang)} role="option" aria-selected={estActive} className={`cm-commande${estActive ? " active" : ""}`} data-id={commande.id} style={{ transform: `translateY(${v.start}px)` }} onPointerMove={() => { if (!estActive) setActive(r.rang); }} onClick={() => executer(commande)}>
                  {estActive && <motion.span layoutId={pastille} className="cm-pastille" transition={transitionFerme} />}
                  <span className={`cm-icone${commande.ton ? ` ton-${commande.ton}` : ""}`}><Icone nom={commande.icone} taille={16} /></span>
                  <span className="cm-libelle"><Surligne texte={commande.libelle} passages={passages} /></span>
                  {commande.detail && <span className="cm-detail">{commande.detail}</span>}
                  {commande.raccourci && <Touche raccourci={commande.raccourci} discret />}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="cm-vide" data-essai="palette-vide"><Vide compact illustration="recherche" titre="Aucun résultat" texte={`Rien ne répond à «\u00a0${saisie}\u00a0». Essayez un nom de tableau, une clé comme ATL-1.2, une colonne ou une action.`} /></div>
        )}
      </div>
      <footer className="cm-pied">
        <span className="cm-aides"><Touche raccourci="↑" discret /><Touche raccourci="↓" discret /> parcourir <Touche raccourci="Entrée" discret /> exécuter <Touche raccourci="Tab" discret /> section suivante</span>
        <span className="cm-compte chiffres" aria-live="polite">{differee ? (total > commandes.length ? `${total} résultats, ${commandes.length} affichés` : `${total} résultat${total > 1 ? "s" : ""}`) : surRevue ? "Clé, colonne ou commentaire pour trouver un écart" : ""}</span>
      </footer>
    </>
  );
}
