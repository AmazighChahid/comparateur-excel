// Onglets des pages de synthèse : choisir, ajouter, renommer sur place, dupliquer, supprimer, réordonner à la souris (un glisser = une entrée d'annulation) ou au clavier.
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { PageSynthese } from "../types";
import { BoutonIcone, echelleSouleve, MenuContextuel, naissance, transitionFerme, type ElementMenu } from "../ui";

/** Modifications des pages ; absentes en lecture seule, où les onglets ne font que choisir. */
export interface ModificationsPages {
  onAjouter: () => void;
  onRenommer: (id: string, nom: string) => void;
  onDupliquer: (id: string) => void;
  onSupprimer: (id: string) => void;
  onOrdonner: (ordre: string[]) => void;
}

export function Pages({ pages, courante, onChoisir, modifications }: { pages: PageSynthese[]; courante: string; onChoisir: (id: string) => void; modifications?: ModificationsPages }) {
  const lecture = !modifications;
  const [ordre, setOrdre] = useState(pages.map((p) => p.id));
  const [glisse, setGlisse] = useState<string | null>(null);
  const onglets = useRef(new Map<string, HTMLDivElement>());
  // Un glisser se termine sans choisir l'onglet : le clic qui suit le relâchement est ignoré.
  const apresGlisser = useRef(false);
  const [renomme, setRenomme] = useState<string | null>(null);
  const boutons = useRef(new Map<string, HTMLButtonElement>());
  const cle = pages.map((p) => p.id).join("|");
  // Hors d'un glisser, l'ordre affiché suit la revue (annuler, page ajoutée ou retirée).
  useEffect(() => { if (!glisse) setOrdre(pages.map((p) => p.id)); }, [cle, glisse]);
  const ordreCourant = useRef(ordre);
  ordreCourant.current = ordre;
  const parId = new Map(pages.map((p) => [p.id, p]));
  const affichees = ordre.flatMap((id) => (parId.has(id) ? [id] : []));

  const deplacer = (id: string, sens: -1 | 1) => {
    const i = affichees.indexOf(id), j = i + sens;
    if (j < 0 || j >= affichees.length) return;
    const suivant = [...affichees];
    [suivant[i], suivant[j]] = [suivant[j], suivant[i]];
    modifications?.onOrdonner(suivant);
    requestAnimationFrame(() => boutons.current.get(id)?.focus());
  };
  const aller = (i: number) => {
    const id = affichees[(i + affichees.length) % affichees.length];
    onChoisir(id);
    boutons.current.get(id)?.focus();
  };
  const toucher = (e: KeyboardEvent<HTMLButtonElement>, id: string, i: number) => {
    if (e.altKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
      e.preventDefault();
      if (!lecture) deplacer(id, e.key === "ArrowLeft" ? -1 : 1);
      return;
    }
    const cibles: Record<string, number> = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: affichees.length - 1 };
    if (e.key in cibles) {
      e.preventDefault();
      aller(cibles[e.key]);
    } else if (!lecture && e.key === "F2") {
      e.preventDefault();
      setRenomme(id);
    } else if (!lecture && e.key === "Delete" && pages.length > 1) {
      e.preventDefault();
      modifications?.onSupprimer(id);
    }
  };
  /** Glisser un onglet : il se soulève, les autres glissent à leur place à mesure que le pointeur passe leur milieu ; l'ordre s'enregistre au relâchement. */
  const saisir = (e: PointerEvent<HTMLButtonElement>, id: string) => {
    if (lecture || e.button !== 0) return;
    apresGlisser.current = false;
    const depart = e.clientX;
    let bouge = false;
    const suivre = (ev: globalThis.PointerEvent) => {
      if (!bouge && Math.abs(ev.clientX - depart) < 5) return;
      if (!bouge) setGlisse(id);
      bouge = true;
      const autres = ordreCourant.current.filter((x) => x !== id);
      const rang = autres.filter((x) => { const r = onglets.current.get(x)?.getBoundingClientRect(); return !!r && r.left + r.width / 2 < ev.clientX; }).length;
      const suivant = [...autres.slice(0, rang), id, ...autres.slice(rang)];
      if (suivant.join("|") !== ordreCourant.current.join("|")) setOrdre(suivant);
    };
    const finir = () => {
      window.removeEventListener("pointermove", suivre);
      window.removeEventListener("pointerup", finir);
      window.removeEventListener("pointercancel", finir);
      if (!bouge) return;
      apresGlisser.current = true;
      setGlisse(null);
      modifications?.onOrdonner(ordreCourant.current);
    };
    window.addEventListener("pointermove", suivre);
    window.addEventListener("pointerup", finir);
    window.addEventListener("pointercancel", finir);
  };
  const menu = (id: string): ElementMenu[] => [
    { libelle: "Renommer", icone: "modifier", raccourci: "F2", action: () => setRenomme(id) },
    { libelle: "Dupliquer", icone: "copier", action: () => modifications?.onDupliquer(id) },
    { libelle: "Déplacer à gauche", icone: "chevronGauche", raccourci: "Alt+←", desactive: affichees.indexOf(id) === 0, action: () => deplacer(id, -1) },
    { libelle: "Déplacer à droite", icone: "chevronDroite", raccourci: "Alt+→", desactive: affichees.indexOf(id) === affichees.length - 1, action: () => deplacer(id, 1) },
    { type: "separateur" },
    { libelle: "Supprimer", icone: "supprimer", raccourci: "Suppr", danger: true, desactive: pages.length < 2, action: () => modifications?.onSupprimer(id) },
  ];

  return (
    <div className="sy-pages" data-essai="pages">
      <div role="tablist" aria-label="Pages de synthèse" className="sy-pages-liste">
        <AnimatePresence initial={false}>
          {affichees.map((id, i) => {
            const page = parId.get(id);
            if (!page) return null;
            const choisie = id === courante;
            const onglet = (
              <motion.div
                key={id} ref={(d) => { if (d) onglets.current.set(id, d); else onglets.current.delete(id); }} layout className={`sy-page-onglet${choisie ? " choisi" : ""}${glisse === id ? " souleve" : ""}`}
                variants={naissance} initial="cache" animate={glisse === id ? { opacity: 1, scale: echelleSouleve } : "visible"} exit="sortie" transition={transitionFerme}
              >
                {renomme === id ? (
                  <input
                    className="sy-page-nom" aria-label="Nom de la page" defaultValue={page.nom} autoFocus onFocus={(e) => e.currentTarget.select()}
                    onBlur={(e) => { setRenomme(null); if (e.currentTarget.value.trim() && e.currentTarget.value.trim() !== page.nom) modifications?.onRenommer(id, e.currentTarget.value.trim()); }}
                    onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") { e.currentTarget.value = page.nom; e.currentTarget.blur(); } }}
                  />
                ) : (
                  <button
                    ref={(b) => { if (b) boutons.current.set(id, b); else boutons.current.delete(id); }} type="button" role="tab" aria-selected={choisie} tabIndex={choisie ? 0 : -1} data-page={id}
                    onPointerDown={(e) => saisir(e, id)} onClick={() => { if (apresGlisser.current) apresGlisser.current = false; else onChoisir(id); }} onDoubleClick={() => { if (!lecture) setRenomme(id); }} onKeyDown={(e) => toucher(e, id, i)}
                  >
                    {choisie && <motion.span layoutId="sy-page-indicateur" className="sy-page-indicateur" transition={transitionFerme} />}
                    <span className="sy-page-texte">{page.nom}<em className="chiffres">{page.widgets.length}</em></span>
                  </button>
                )}
              </motion.div>
            );
            return lecture ? onglet : <MenuContextuel key={id} elements={() => menu(id)}>{onglet}</MenuContextuel>;
          })}
        </AnimatePresence>
      </div>
      {modifications && <BoutonIcone icone="plus" libelle="Ajouter une page" taille="petit" data-essai="ajouter-page" onClick={modifications.onAjouter} />}
    </div>
  );
}
