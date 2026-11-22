// Fenêtre de tri et de filtre d'une colonne, ancrée à son en-tête, selon son type : sens du tri, valeurs à cocher (arbre des dates) ou filtres de dates, numériques, textuels ; appliqués à la volée.
import { FloatingFocusManager, FloatingNode, FloatingPortal, useDismiss, useFloating, useFloatingNodeId, useInteractions, useRole } from "@floating-ui/react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useRef, useState, type RefObject } from "react";
import { LIBELLES_TYPE } from "../../comparaison";
import type { RegleFiltre, TypeDonnee } from "../../types";
import { Bouton, Champ, formaterNombre, Icone, naissance, origineDe, placementCouche, Segmente, transitionSouple } from "../../ui";
import { ArbreDates } from "./ArbreDates";
import { Conditions } from "./Conditions";
import { normaliser, type Tri } from "./modele";
import { libelleRegle } from "./regles";
import { familleDe, type NoeudDate } from "./valeurs";

export interface ProprietesFiltre {
  /** Cellule d'en-tête où la fenêtre s'ancre ; null la ferme. */
  ancre: HTMLElement | null;
  colonne: string;
  /** Type de la colonne (réglages de la comparaison) : il choisit les filtres ; null : filtres textuels. */
  type: TypeDonnee | null;
  /** Valeurs distinctes, catégories dans leur ordre réglé. */
  valeurs: { texte: string; nombre: number }[];
  /** Arbre année › mois › jour d'une colonne de dates ; null pour un autre type. */
  arbre: NoeudDate[] | null;
  /** Textes cochés : ceux retenus, ou ceux qui passent la règle ; null = aucun filtre. */
  retenus: Set<string> | null;
  regle: RegleFiltre | null;
  tri: Tri["sens"] | null;
  surTri(sens: Tri["sens"] | null): void;
  surFiltre(retenus: Set<string> | null): void;
  surRegle(regle: RegleFiltre | null): void;
  /** Ajout d'un segment pour la colonne ; null quand elle en a déjà un. */
  ajouterSegment: (() => void) | null;
  surFermer(): void;
  /** Élément qui reprend le focus à la fermeture : le tableau, pas la cellule d'en-tête où la fenêtre s'ancre. */
  retour: RefObject<HTMLElement | null>;
}

const HAUTEUR_VALEUR = 30;
const CONDITIONS = { date: "Filtres de dates", nombre: "Filtres numériques", texte: "Filtres textuels" } as const;

/** Valeurs à cocher, avec recherche, virtualisées. */
function ListeValeurs({ valeurs, retenus, appliquer }: { valeurs: ProprietesFiltre["valeurs"]; retenus: Set<string> | null; appliquer(suivants: Set<string>): void }) {
  const [cherche, setCherche] = useState("");
  const liste = useRef<HTMLDivElement>(null);
  const montrees = useMemo(() => (cherche.trim() ? valeurs.filter((v) => normaliser(v.texte || "(Vides)").includes(normaliser(cherche.trim()))) : valeurs), [valeurs, cherche]);
  const virtuel = useVirtualizer({ count: montrees.length, getScrollElement: () => liste.current, estimateSize: () => HAUTEUR_VALEUR, overscan: 6 });
  const coche = (texte: string) => !retenus || retenus.has(texte);
  const toutesCochees = montrees.every((v) => coche(v.texte)), aucune = montrees.every((v) => !coche(v.texte));
  const basculer = (texte: string) => {
    const suivants = new Set(retenus ?? valeurs.map((v) => v.texte));
    if (suivants.has(texte)) suivants.delete(texte);
    else suivants.add(texte);
    appliquer(suivants);
  };
  const toutBasculer = () => {
    const suivants = new Set(retenus ?? valeurs.map((v) => v.texte));
    for (const v of montrees) if (toutesCochees) suivants.delete(v.texte); else suivants.add(v.texte);
    appliquer(suivants);
  };
  return (
    <>
      <Champ libelle="Rechercher une valeur" libelleMasque type="recherche" icone="recherche" placeholder="Rechercher une valeur" valeur={cherche} onChange={setCherche} autoFocus />
      <label className="te-filtre-valeur te-filtre-tout">
        <input type="checkbox" checked={toutesCochees} ref={(e) => { if (e) e.indeterminate = !toutesCochees && !aucune; }} onChange={toutBasculer} />
        <span className="te-filtre-texte">{cherche.trim() ? "Tous les résultats" : "Tout sélectionner"}</span>
        <span className="te-filtre-nombre chiffres">{formaterNombre(montrees.length)}</span>
      </label>
      <div ref={liste} className="te-filtre-liste" style={{ height: Math.min(8, Math.max(1, montrees.length)) * HAUTEUR_VALEUR }}>
        {montrees.length === 0 && <p className="te-filtre-rien">Aucune valeur ne correspond.</p>}
        <div style={{ height: virtuel.getTotalSize(), position: "relative" }}>
          {virtuel.getVirtualItems().map((item) => {
            const v = montrees[item.index];
            return (
              <label key={item.key} className="te-filtre-valeur" style={{ transform: `translateY(${item.start}px)` }}>
                <input type="checkbox" checked={coche(v.texte)} onChange={() => basculer(v.texte)} />
                <span className={`te-filtre-texte${v.texte ? "" : " vide"}`}>{v.texte || "(Vides)"}</span>
                <span className="te-filtre-nombre chiffres">{formaterNombre(v.nombre)}</span>
              </label>
            );
          })}
        </div>
      </div>
    </>
  );
}

function Contenu({ colonne, type, valeurs, arbre, retenus, regle, tri, surTri, surFiltre, surRegle, ajouterSegment }: Omit<ProprietesFiltre, "ancre" | "surFermer" | "retour">) {
  const famille = familleDe(type ?? undefined);
  const [mode, setMode] = useState<"valeurs" | "condition">(regle ? "condition" : "valeurs");
  // Toutes les valeurs cochées : plus de filtre.
  const appliquer = (suivants: Set<string>) => surFiltre(valeurs.every((v) => suivants.has(v.texte)) ? null : suivants);
  return (
    <>
      <div className="te-filtre-tete">
        <span className="te-filtre-titre">{colonne}</span>
        {type && <span className="te-filtre-type">{LIBELLES_TYPE[type]}</span>}
      </div>
      <Segmente libelle="Tri de la colonne" taille="petit" valeur={tri ?? "aucun"} onChange={(v) => surTri(v === "aucun" ? null : v)} options={[{ valeur: "aucun", libelle: "Sans tri" }, { valeur: "croissant", libelle: "Croissant", icone: "chevronHaut" }, { valeur: "decroissant", libelle: "Décroissant", icone: "chevronBas" }]} />
      <Segmente libelle="Façon de filtrer" taille="petit" valeur={mode} onChange={setMode} options={[{ valeur: "valeurs", libelle: "Valeurs" }, { valeur: "condition", libelle: CONDITIONS[famille] }]} />
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.div key={mode} className="te-filtre-corps" initial={{ opacity: 0, x: mode === "condition" ? 16 : -16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={transitionSouple}>
          {mode === "condition" ? <Conditions famille={famille} taux={type === "taux"} regle={regle} poser={surRegle} /> : arbre ? <ArbreDates arbre={arbre} retenus={retenus} appliquer={appliquer} /> : <ListeValeurs valeurs={valeurs} retenus={retenus} appliquer={appliquer} />}
        </motion.div>
      </AnimatePresence>
      <div className="te-filtre-pied">
        <span className="chiffres" data-essai="resume-filtre">{regle ? libelleRegle(regle, type === "taux") : retenus ? `${formaterNombre(retenus.size)} valeur${retenus.size > 1 ? "s" : ""} sur ${formaterNombre(valeurs.length)}` : "Toutes les valeurs"}</span>
        <Bouton taille="petit" variante="discret" icone="fermer" disabled={!regle && !retenus} onClick={() => (regle ? surRegle(null) : surFiltre(null))}>Effacer</Bouton>
      </div>
      {ajouterSegment && <button type="button" className="te-filtre-lien" data-essai="ajouter-segment" onClick={ajouterSegment}><Icone nom="tableauDeBord" taille={14} />{`Ajouter un segment pour « ${colonne} »`}</button>}
    </>
  );
}

export function Filtre({ ancre, surFermer, retour, ...contenu }: ProprietesFiltre) {
  const ouverte = ancre !== null;
  const nodeId = useFloatingNodeId();
  const { refs, floatingStyles, context, placement } = useFloating({ nodeId, open: ouverte, onOpenChange: (etat) => { if (!etat) surFermer(); }, elements: { reference: ancre }, placement: "bottom-start", ...placementCouche(4) });
  const { getFloatingProps } = useInteractions([useDismiss(context), useRole(context, { role: "dialog" })]);
  return (
    <FloatingNode id={nodeId}>
      <FloatingPortal>
        <AnimatePresence>
          {ouverte && (
            <FloatingFocusManager context={context} initialFocus={-1} returnFocus={retour}>
              <div ref={refs.setFloating} className="couche" style={floatingStyles} aria-label={`Trier et filtrer « ${contenu.colonne} »`} {...getFloatingProps()}>
                <motion.div className="te-filtre" data-essai="filtre-colonne" style={{ transformOrigin: origineDe(placement) }} variants={naissance} initial="cache" animate="visible" exit="sortie">
                  <Contenu key={contenu.colonne} {...contenu} />
                </motion.div>
              </div>
            </FloatingFocusManager>
          )}
        </AnimatePresence>
      </FloatingPortal>
    </FloatingNode>
  );
}
