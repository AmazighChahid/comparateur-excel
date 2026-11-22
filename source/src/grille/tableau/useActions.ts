// Gestes du tableau : souris (sélection, glisser, activation), clavier, clic droit et menu, réticule du survol ; cellule atteinte quand elle s'affiche.
import { useEffect, useMemo, useRef, type KeyboardEvent, type MouseEvent as EvenementSouris, type PointerEvent } from "react";
import { useDire } from "../../ui";
import { commandes, type Attente, type Contexte } from "./commandes";
import type { CibleMenu, Position } from "./contrat";
import { deplacer } from "./selection";

const positionDe = (cellule: HTMLElement): Position => ({ cle: cellule.dataset.cle ?? "", colonne: cellule.dataset.colonne ?? "" });
const memes = (a: Position, b: Position) => a.cle === b.cle && a.colonne === b.colonne;

export function useActions(contexte: Contexte) {
  const c = useRef(contexte);
  c.current = contexte;
  const dire = useDire();
  const direRef = useRef(dire);
  direRef.current = dire;
  const reticule = useRef<HTMLStyleElement>(null);
  const attente: Attente = useRef<{ position: Position; n: number } | null>(null);
  // Fin de défilement attendue avant la pulsation : retirée à la visée suivante et au démontage.
  const finAttendue = useRef<{ element: HTMLElement; pulser: () => void } | null>(null);
  const retirerFin = () => {
    finAttendue.current?.element.removeEventListener("scrollend", finAttendue.current.pulser);
    finAttendue.current = null;
  };
  useEffect(() => retirerFin, []);

  const actions = useMemo(() => {
    const cmd = commandes(c, direRef, attente);
    const { nomVisible, cleAffichee, caseDe, elementDe, choisir, nombre, choisirLigne, choisirColonne, toutSelectionner, montrer, copier, ouvrirFiltre, basculerAuClavier, entreesDeTableur } = cmd;
    // depart : cellule appuyée sans Maj ; etendue : le glissé a quitté la cellule appuyée (plus d'activation au relâché).
    let glisse: "cellules" | "lignes" | "colonnes" | null = null, depart: Position | null = null, etendue = false, survol = "", survolee = "";

    /** Menu au clavier : un clic droit simulé sur la cellule active, pour un seul chemin vers le menu. */
    const menuAuClavier = () => {
      const s = c.current.selection, el = s ? elementDe(s.active) : null;
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.dispatchEvent(new window.MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: r.left + Math.min(12, r.width / 2), clientY: r.bottom - 4 }));
    };

    /** Réticule : ligne et colonne survolées soulignées par une feuille de style réécrite, sans rendu React. */
    const survoler = (sous: Element | null) => {
      const cellule = sous?.closest<HTMLElement>(".te-c, .te-lettre, .te-num") ?? null;
      const r = cellule?.closest<HTMLElement>(".te-l[data-r]")?.dataset.r ?? null, x = cellule?.dataset.x ?? null;
      if (`${r}|${x}` !== survol) {
        survol = `${r}|${x}`;
        const s = `[data-te="${c.current.id}"]`;
        if (reticule.current) reticule.current.textContent = (r === null ? "" : `${s} .te-l[data-r="${r}"] > .te-c::before { background: var(--te-reticule); } ${s} .te-l[data-r="${r}"] > .te-num { background: var(--te-repere-survol); color: var(--encre); } `) + (x === null ? "" : `${s} .te-l > .te-c[data-x="${x}"]::before, ${s} .te-entete[data-x="${x}"]::before { background: var(--te-reticule); } ${s} .te-lettre[data-x="${x}"] { background: var(--te-repere-survol); color: var(--encre); }`);
      }
      const position = cellule?.dataset.cle !== undefined ? positionDe(cellule) : null;
      const cle = position ? `${position.cle}\u0001${position.colonne}` : "";
      if (cle === survolee) return;
      survolee = cle;
      c.current.p.surSurvol?.(position, position ? cellule : null);
    };

    const surAppui = (e: PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 || !(e.target instanceof Element)) return;
      const cellule = e.target.closest<HTMLElement>(".te-c[data-cle]"), ligne = e.target.closest<HTMLElement>("[data-numero]"), colonne = e.target.closest<HTMLElement>("[data-lettre], [data-entete]");
      depart = null;
      etendue = false;
      if (cellule) {
        const pos = positionDe(cellule);
        choisir(pos, e.shiftKey);
        glisse = "cellules";
        if (!e.shiftKey) depart = pos;
      } else if (ligne?.dataset.numero !== undefined) {
        choisirLigne(ligne.dataset.numero, e.shiftKey);
        glisse = "lignes";
      } else if (colonne) {
        choisirColonne(colonne.dataset.lettre ?? colonne.dataset.entete ?? "", e.shiftKey);
        glisse = "colonnes";
      } else return;
      e.currentTarget.setPointerCapture(e.pointerId);
    };
    const surDeplacement = (e: PointerEvent<HTMLDivElement>) => {
      const sous = document.elementFromPoint(e.clientX, e.clientY);
      survoler(sous);
      if (!glisse || !(e.buttons & 1) || !sous) return;
      const s = c.current.selection;
      let bout: Position | null = null;
      if (glisse === "cellules") {
        const cellule = sous.closest<HTMLElement>(".te-c[data-cle]");
        bout = cellule ? positionDe(cellule) : null;
      } else if (glisse === "lignes") {
        const r = sous.closest<HTMLElement>(".te-l[data-r]")?.dataset.r;
        bout = r === undefined ? null : { cle: cleAffichee(Number(r)), colonne: s?.bout.colonne ?? nomVisible(0) };
      } else {
        const x = sous.closest<HTMLElement>("[data-x]")?.dataset.x;
        bout = x === undefined || !c.current.m.dispo.largeurs[Number(x)] ? null : { cle: s?.bout.cle ?? cleAffichee(0), colonne: c.current.m.colonnes[Number(x)].nom };
      }
      if (!bout || !s || memes(bout, s.bout)) return;
      if (!depart || !memes(bout, depart)) etendue = true;
      choisir(bout, true);
    };
    // Relâché sur la cellule appuyée, sans glissé : activation. Lue sur l'appui et le glissé, non sur la sélection rendue : un appui rejoué (transition de vue) envoie l'appui et le relâché dans la même tâche, sans rendu entre eux.
    const surRelache = () => {
      if (glisse === "cellules" && depart && !etendue) {
        const el = elementDe(depart);
        if (el) c.current.p.surActivation?.(depart, el);
      }
      glisse = null;
      depart = null;
    };

    const surTouche = (e: KeyboardEvent<HTMLDivElement>) => {
      if (e.target !== e.currentTarget) return;
      const { p, m, selection } = c.current;
      const ctrl = e.ctrlKey || e.metaKey, touche = e.key;
      if (touche === "ContextMenu" || (e.shiftKey && touche === "F10")) {
        e.preventDefault();
        e.stopPropagation();
        return menuAuClavier();
      }
      const commande = ctrl && !e.altKey ? touche.toLowerCase() : "";
      if (commande === "a" || commande === "c") {
        e.preventDefault();
        return commande === "a" ? toutSelectionner() : copier();
      }
      const n = nombre();
      if (!n.l || !n.c) return;
      const active = selection ? caseDe(selection.active) : null;
      if (e.altKey && touche === "ArrowDown") {
        e.preventDefault();
        return ouvrirFiltre(nomVisible(active?.c ?? 0));
      }
      // Alt et une flèche appartiennent à l'appelant (versions), sauf Alt+↓ ci-dessus.
      if (e.altKey) return;
      if (touche === "Enter" && selection) {
        e.preventDefault();
        const el = elementDe(selection.active);
        if (el) p.surActivation?.(selection.active, el);
        return;
      }
      if ((touche === "+" || touche === "-") && selection) {
        e.preventDefault();
        return basculerAuClavier(selection.active, touche === "+");
      }
      // Sans cellule active (ou si elle n'est plus affichée), la première tient ce rôle, comme A1 dans Excel.
      const depuis = (selection && caseDe(e.shiftKey ? selection.bout : selection.active)) ?? { l: 0, c: 0 };
      const page = Math.max(1, Math.floor(((c.current.defilement.current?.clientHeight ?? 0) - m.hauteurHaut) / (m.hauteurs[0] || 19)));
      const vers = deplacer(depuis, touche, ctrl, page, n);
      if (!vers) return;
      e.preventDefault();
      const pos = { cle: cleAffichee(vers.l), colonne: nomVisible(vers.c) };
      c.current.setSelection((s) => (e.shiftKey && s ? { ...s, bout: pos } : { ancre: pos, bout: pos, active: pos }));
      montrer(vers.l, m.dispo.visibles[vers.c], "auto", false);
    };

    const surMenuContextuel = (e: EvenementSouris<HTMLDivElement>) => {
      if (!(e.target instanceof Element)) return;
      // Clic droit né du clavier (touche Menu) : il vise le tableau entier, il est rejoué sur la cellule active.
      if (e.target === e.currentTarget) {
        e.preventDefault();
        e.stopPropagation();
        return menuAuClavier();
      }
      const cellule = e.target.closest<HTMLElement>(".te-c[data-cle]"), ligne = e.target.closest<HTMLElement>("[data-numero]"), colonne = e.target.closest<HTMLElement>("[data-lettre], [data-entete]");
      let cible: CibleMenu | null = null;
      if (cellule) {
        const pos = positionDe(cellule), k = caseDe(pos), plage = c.current.plage;
        if (!k || !plage || k.l < plage.l1 || k.l > plage.l2 || k.c < plage.c1 || k.c > plage.c2) choisir(pos, false);
        cible = { sorte: "cellule", position: pos };
      } else if (ligne?.dataset.numero !== undefined) cible = { sorte: "ligne", cle: ligne.dataset.numero };
      else if (colonne) cible = { sorte: "entete", colonne: colonne.dataset.lettre ?? colonne.dataset.entete ?? "" };
      if (!cible) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      // L'appelant ouvre son menu ; sans lui, le tableau ouvre celui de ses entrées de tableur.
      if (c.current.p.surMenu) c.current.p.surMenu(cible, e.clientX, e.clientY);
      else c.current.setMenu({ point: { x: e.clientX, y: e.clientY }, entrees: entreesDeTableur(cible) });
    };

    return { ...cmd, surAppui, surDeplacement, surRelache, surSortie: () => survoler(null), surTouche, surMenuContextuel };
  }, []);

  // Cellule atteinte : quand elle est affichée (groupes ouverts par l'appelant), la vue défile en douceur, puis elle pulse.
  useEffect(() => {
    const cible = attente.current;
    if (!cible) return;
    const { m, reduit, setPulsation, defilement } = c.current;
    const k = m.rangDeCle.get(cible.position.cle), j = m.indexColonne.get(cible.position.colonne);
    if (k === undefined || j === undefined || !m.dispo.largeurs[j]) return;
    attente.current = null;
    const pulser = () => {
      finAttendue.current = null;
      setPulsation({ position: cible.position, n: cible.n });
    };
    retirerFin();
    const element = defilement.current;
    if (element && !reduit && actions.montrer(k, j, "smooth", true)) {
      element.addEventListener("scrollend", pulser, { once: true });
      finAttendue.current = { element, pulser };
    }
    else {
      actions.montrer(k, j, "instant", true);
      pulser();
    }
  });

  return { ...actions, reticule };
}
