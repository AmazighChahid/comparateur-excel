// Réglages d'une colonne, carte ancrée à son en-tête : colonne ignorée, type, écart en %, seuils, tolérance, sens favorable, unité d'une date, ordre des catégories, casse, vide = zéro ; une valeur tapée recalcule après une pause, une séance de réglage fait un seul pas d'annulation.
import { FloatingFocusManager, FloatingNode, FloatingPortal, useDismiss, useFloating, useFloatingNodeId, useInteractions, useRole } from "@floating-ui/react";
import { AnimatePresence, motion, Reorder } from "motion/react";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { LIBELLES_TYPE } from "../comparaison";
import { useActions, useSession, type ComparaisonChargee } from "../etat";
import type { Comparaison, ReglageColonne, Revue, Sens, TypeDonnee } from "../types";
import { Bascule, BoutonIcone, ChampNombre, echelleSouleve, Icone, Liste, naissance, origineDe, placementCouche, Segmente } from "../ui";

export interface ProprietesReglages {
  /** Colonne réglée et cellule d'en-tête où la carte s'ancre ; `ancre` null la ferme. */
  colonne: string;
  ancre: HTMLElement | null;
  chargee: ComparaisonChargee;
  lectureSeule: boolean;
  retour: RefObject<HTMLElement | null>;
  surFermer(): void;
}

const TYPES = Object.entries(LIBELLES_TYPE).map(([valeur, libelle]) => ({ valeur, libelle }));
const estType = (v: string): v is TypeDonnee => v in LIBELLES_TYPE;
const NUMERIQUES: TypeDonnee[] = ["nombre", "taux", "date", "duree"];
const PAUSE_FRAPPE = 300;

/** Phrase d'exemple du sens favorable, en clair : « une baisse du CAT est favorable ». */
function exemple(sens: Sens, type: TypeDonnee, colonne: string): string {
  if (sens === "neutre") return `Aucune variation de « ${colonne} » n'est jugée : la tendance s'affiche sans couleur.`;
  if (type === "date") return sens === "baisseFavorable" ? `Une « ${colonne} » qui avance est favorable, un glissement est défavorable.` : `Une « ${colonne} » qui recule est favorable.`;
  return sens === "baisseFavorable" ? `Une baisse de « ${colonne} » est favorable, une hausse défavorable.` : `Une hausse de « ${colonne} » est favorable, une baisse défavorable.`;
}

/** Colonne ignorée, ou comparée de nouveau, face à chaque version : ses modifications ne sont ni comparées ni colorées. */
export const avecColonneIgnoree = (c: Comparaison, colonne: string, ignoree: boolean): Comparaison => ({ ...c, parVersion: Object.fromEntries(Object.entries(c.parVersion).map(([id, pv]) => [id, { ...pv, correspondance: { ...pv.correspondance, liens: pv.correspondance.liens.map((l) => (l.principale === colonne ? { ...l, ignoree } : l)) } }])) });

export function Reglages({ ancre, surFermer, retour, ...contenu }: ProprietesReglages) {
  const ouverte = ancre !== null;
  const nodeId = useFloatingNodeId();
  const { refs, floatingStyles, context, placement } = useFloating({ nodeId, open: ouverte, onOpenChange: (etat) => { if (!etat) surFermer(); }, elements: { reference: ancre }, placement: "bottom-start", ...placementCouche(4) });
  const { getFloatingProps } = useInteractions([useDismiss(context), useRole(context, { role: "dialog" })]);
  return (
    <FloatingNode id={nodeId}>
      <FloatingPortal>
        <AnimatePresence>
          {ouverte && (
            <FloatingFocusManager context={context} returnFocus={retour}>
              <div ref={refs.setFloating} className="couche" style={floatingStyles} aria-label={`Réglages de « ${contenu.colonne} »`} {...getFloatingProps()}>
                <motion.div className="gr-reglages" style={{ transformOrigin: origineDe(placement) }} variants={naissance} initial="cache" animate="visible" exit="sortie" data-essai="reglages-colonne">
                  <Contenu key={contenu.colonne} {...contenu} surFermer={surFermer} />
                </motion.div>
              </div>
            </FloatingFocusManager>
          )}
        </AnimatePresence>
      </FloatingPortal>
    </FloatingNode>
  );
}

function Contenu({ colonne, chargee, lectureSeule, surFermer }: Omit<ProprietesReglages, "ancre" | "retour">) {
  const { r, modifier } = useSeance(colonne, chargee);
  const actions = useActions();
  const liens = Object.values(chargee.comparaison.parVersion).map((pv) => pv.correspondance.liens.find((l) => l.principale === colonne));
  const ignoree = liens.length > 0 && liens.every((l) => l?.ignoree);
  const ignorer = (valeur: boolean) => actions.modifierComparaison(chargee.comparaison.id, (c) => avecColonneIgnoree(c, colonne, valeur));
  if (!r) return <p className="gr-reglages-vide">Colonne sans réglage : elle n'est pas comparée.</p>;
  const unite = r.type === "taux" ? "pts" : r.type === "date" || r.type === "duree" ? "j" : undefined;
  // Seuils et tolérance sont dans l'unité de l'écart : un taux se règle en points (0,02 = 2 pts).
  const echelle = r.type === "taux" ? 100 : 1;
  return (
    <fieldset className="gr-reglages-champs" disabled={lectureSeule}>
      <header className="gr-reglages-tete">
        <h3>{colonne}</h3>
        <BoutonIcone icone="fermer" taille="petit" libelle="Fermer les réglages" raccourci="Échap" onClick={surFermer} />
      </header>
      {!chargee.comparaison.pivot.includes(colonne) && <Bascule libelle="Ignorer la colonne" aide="Ses modifications ne sont ni comparées ni colorées : une colonne de mise à jour, par exemple." active={ignoree} onChange={ignorer} />}
      {ignoree ? null : <>
      <Liste libelle="Type de donnée" valeur={r.type} options={TYPES} onChange={(v) => { if (estType(v)) modifier({ type: v }); }} />
      {(r.type === "nombre" || r.type === "taux") && <Bascule libelle="Afficher l'écart en %" active={r.relatif} onChange={(relatif) => modifier({ relatif })} />}
      {NUMERIQUES.includes(r.type) && (
        <div className="gr-reglages-ligne">
          <ChampNombre libelle="Seuil en valeur" unite={unite} decimales={2} min={0} valeur={r.seuilValeur === null ? null : r.seuilValeur * echelle} onChange={(v) => modifier({ seuilValeur: v === null ? null : v / echelle }, true)} placeholder="Sans seuil" />
          {r.type !== "date" && r.type !== "duree" && <ChampNombre libelle="Seuil en %" unite="%" decimales={1} min={0} valeur={r.seuilRelatif === null ? null : r.seuilRelatif * 100} onChange={(v) => modifier({ seuilRelatif: v === null ? null : v / 100 }, true)} placeholder="Sans seuil" />}
          <ChampNombre libelle="Tolérance d'arrondi" unite={unite} decimales={3} min={0} valeur={r.tolerance * echelle} onChange={(v) => modifier({ tolerance: (v ?? 0) / echelle }, true)} />
        </div>
      )}
      {(NUMERIQUES.includes(r.type) || r.type === "categorie") && (
        <div className="gr-reglages-sens">
          <Segmente libelle="Sens favorable" taille="petit" valeur={r.sens} options={[{ valeur: "baisseFavorable", libelle: r.type === "date" ? "Plus tôt" : "Baisse", icone: r.type === "date" ? "plusTot" : "baisse" }, { valeur: "hausseFavorable", libelle: r.type === "date" ? "Plus tard" : "Hausse", icone: r.type === "date" ? "plusTard" : "hausse" }, { valeur: "neutre", libelle: "Neutre", icone: "egal" }]} onChange={(sens) => modifier({ sens })} />
          <p className="gr-reglages-exemple" data-essai="exemple-sens">{exemple(r.sens, r.type, colonne)}</p>
        </div>
      )}
      {r.type === "date" && (
        <div className="gr-reglages-ligne">
          <Segmente libelle="Unité du glissement" taille="petit" valeur={r.unite} options={[{ valeur: "jour", libelle: "Jours" }, { valeur: "semaine", libelle: "Semaines" }, { valeur: "mois", libelle: "Mois" }]} onChange={(unite) => modifier({ unite })} />
          <Bascule libelle="Jours ouvrés" active={r.ouvres} onChange={(ouvres) => modifier({ ouvres })} />
        </div>
      )}
      {r.type === "categorie" && <Ordre colonne={colonne} chargee={chargee} ordre={r.ordre} modifier={(ordre) => modifier({ ordre })} />}
      {(r.type === "texte" || r.type === "texteLong" || r.type === "categorie") && <Bascule libelle="La casse et les espaces comptent" active={r.casse} onChange={(casse) => modifier({ casse })} />}
      {r.type === "nombre" && <Bascule libelle="Une cellule vide vaut zéro" active={r.videZero} onChange={(videZero) => modifier({ videZero })} />}
      </>}
    </fieldset>
  );
}

/** Séance de réglage d'une colonne, le temps que la carte reste ouverte : valeurs en attente montrées aussitôt, posées après une pause (`differe`) ou sur-le-champ ; chaque pose remplace la précédente dans la pile d'annulation tant que la revue n'a pas changé entre-temps. */
function useSeance(colonne: string, chargee: ComparaisonChargee) {
  const actions = useActions();
  const { revue } = useSession();
  const id = chargee.comparaison.id;
  const [attente, setAttente] = useState<Partial<ReglageColonne>>({});
  const enAttente = useRef<Partial<ReglageColonne>>({});
  const minuterie = useRef(0);
  // Réglages posés depuis l'ouverture et revue qu'ils ont rendue (connue au rendu suivant).
  const seance = useRef<{ cumul: Partial<ReglageColonne>; apres: Revue | null } | null>(null);
  const actuelle = useRef(revue);
  actuelle.current = revue;
  useEffect(() => {
    const s = seance.current;
    if (s && s.apres === null) s.apres = revue;
  }, [revue]);
  const poser = () => {
    window.clearTimeout(minuterie.current);
    const patch = enAttente.current;
    enAttente.current = {};
    if (!Object.keys(patch).length) return;
    const s = seance.current, suite = s !== null && s.apres !== null && s.apres === actuelle.current;
    if (suite) actions.annuler();
    const cumul = suite ? { ...s.cumul, ...patch } : patch;
    seance.current = { cumul, apres: null };
    actions.modifierComparaison(id, (c) => ({ ...c, reglages: { ...c.reglages, [colonne]: { ...c.reglages[colonne], ...cumul } } }));
    setAttente({});
  };
  const derniere = useRef(poser);
  derniere.current = poser;
  // Carte fermée pendant la pause : la valeur tapée est posée.
  useEffect(() => () => derniere.current(), []);
  const modifier = (patch: Partial<ReglageColonne>, differe = false) => {
    enAttente.current = { ...enAttente.current, ...patch };
    setAttente(enAttente.current);
    window.clearTimeout(minuterie.current);
    if (differe) minuterie.current = window.setTimeout(() => derniere.current(), PAUSE_FRAPPE);
    else poser();
  };
  const base = chargee.comparaison.reglages[colonne];
  return { r: base && { ...base, ...attente }, modifier };
}

/** Ordre des catégories, de la moins avancée à la plus avancée : glisser, ou ↑ ↓ au clavier ; posé à la fin du geste. */
function Ordre({ colonne, chargee, ordre, modifier }: { colonne: string; chargee: ComparaisonChargee; ordre: string[]; modifier(ordre: string[]): void }) {
  const valeurs = useMemo(() => {
    const j = chargee.principale.colonnes.findIndex((c) => c.nom === colonne);
    const textes = [...chargee.principale.lignes.map((l) => l.cellules[j]?.texte ?? ""), ...chargee.versions.flatMap((v) => v.resultat.lignes.map((l) => l.avant[j]?.texte ?? ""))];
    return [...new Set(textes.filter(Boolean))];
  }, [chargee, colonne]);
  const [liste, setListe] = useState(ordre);
  useEffect(() => { setListe(ordre); }, [ordre]);
  const deplacer = (i: number, pas: -1 | 1) => {
    const suivante = [...liste];
    [suivante[i], suivante[i + pas]] = [suivante[i + pas], suivante[i]];
    setListe(suivante);
    modifier(suivante);
  };
  if (!ordre.length) {
    return (
      <div className="gr-ordre-vide">
        <span>Catégories sans ordre : un changement d'état n'est ni progression ni régression.</span>
        <button type="button" className="gr-lien" onClick={() => modifier(valeurs)}>Ordonner les {valeurs.length} valeurs</button>
      </div>
    );
  }
  return (
    <div className="gr-ordre">
      <div className="gr-ordre-tete"><span>Ordre, de la moins à la plus avancée</span><button type="button" className="gr-lien" onClick={() => modifier([])}>Sans ordre</button></div>
      <Reorder.Group axis="y" values={liste} onReorder={setListe} className="gr-ordre-liste">
        {liste.map((v, i) => (
          <Reorder.Item key={v} value={v} className="gr-ordre-valeur" onDragEnd={() => modifier(liste)} whileDrag={{ scale: echelleSouleve, boxShadow: "var(--elevation-2)" }}>
            <Icone nom="poignee" taille={14} />
            <span>{v}</span>
            <BoutonIcone icone="chevronHaut" taille="petit" libelle={`Monter « ${v} »`} disabled={i === 0} onClick={() => deplacer(i, -1)} />
            <BoutonIcone icone="chevronBas" taille="petit" libelle={`Descendre « ${v} »`} disabled={i === liste.length - 1} onClick={() => deplacer(i, 1)} />
          </Reorder.Item>
        ))}
      </Reorder.Group>
    </div>
  );
}
