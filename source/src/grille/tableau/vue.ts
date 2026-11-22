// Vue de tableur (tri, filtres de textes et règles, colonnes masquées) : gardée par l'appelant quand il la fournit, sinon par le tableau ; les changements d'un même geste partent ensemble.
import { useMemo, useRef, useState, type Dispatch, type SetStateAction } from "react";
import type { RegleFiltre } from "../../types";
import type { Tri } from "./modele";

/** Vue de tableur : tri, textes retenus par colonne filtrée, règle par colonne filtrée par condition (jamais les deux sur une colonne), colonnes masquées par l'utilisateur. */
export interface VueTableur { tri: Tri | null; filtres: Record<string, string[]>; regles: Record<string, RegleFiltre>; masquees: string[] }

const VIDE: VueTableur = { tri: null, filtres: {}, regles: {}, masquees: [] };

/** Repère d'une colonne filtrée par une règle dans la carte des filtres : les commandes du tableau la voient filtrée (effacer, compter) ; il ne retient aucun texte. */
export const PAR_REGLE = new Set<string>();

const enMap = (v: VueTableur) => new Map([...Object.entries(v.filtres).map(([colonne, textes]): [string, Set<string>] => [colonne, new Set(textes)]), ...Object.keys(v.regles).map((colonne): [string, Set<string>] => [colonne, PAR_REGLE])]);

/** Vue courante et ses setters au format des commandes ; `vue` fournie : chaque geste rend une seule vue à `surVue`, rien n'est gardé ici. */
export function useVue(vue: VueTableur | undefined, surVue: ((vue: VueTableur) => void) | undefined) {
  const [locale, setLocale] = useState<VueTableur>(VIDE);
  const courante = vue ?? locale;
  const derniere = useRef(courante);
  derniere.current = courante;
  const appelant = useRef({ vue, surVue });
  appelant.current = { vue, surVue };
  // Vue en cours de composition pendant le geste : livrée une fois, à la fin de la tâche courante.
  const enCours = useRef<VueTableur | null>(null);
  const changer = (maj: (v: VueTableur) => VueTableur) => {
    if (enCours.current === null) {
      queueMicrotask(() => {
        const suivante = enCours.current;
        enCours.current = null;
        if (!suivante) return;
        const a = appelant.current;
        if (a.vue && a.surVue) a.surVue(suivante);
        else setLocale(suivante);
      });
    }
    enCours.current = maj(enCours.current ?? derniere.current);
  };
  const filtres = useMemo(() => enMap(courante), [courante.filtres, courante.regles]);
  const regles = useMemo(() => new Map(Object.entries(courante.regles)), [courante.regles]);
  const masquees = useMemo(() => new Set(courante.masquees), [courante.masquees]);
  const setTri: Dispatch<SetStateAction<Tri | null>> = (a) => changer((v) => ({ ...v, tri: typeof a === "function" ? a(v.tri) : a }));
  // Une colonne qui garde son repère garde sa règle ; des textes posés sur elle, ou son retrait, la lui ôtent.
  const setFiltres: Dispatch<SetStateAction<Map<string, Set<string>>>> = (a) => changer((v) => {
    const apres = typeof a === "function" ? a(enMap(v)) : a;
    return { ...v, filtres: Object.fromEntries([...apres].flatMap(([colonne, textes]) => (textes === PAR_REGLE ? [] : [[colonne, [...textes]]]))), regles: Object.fromEntries(Object.entries(v.regles).filter(([colonne]) => apres.get(colonne) === PAR_REGLE)) };
  });
  /** Règle d'une colonne (null : retirée) ; posée, elle remplace les textes retenus de la colonne. */
  const setRegle = (colonne: string, regle: RegleFiltre | null) => changer((v) => ({ ...v, filtres: regle ? Object.fromEntries(Object.entries(v.filtres).filter(([c]) => c !== colonne)) : v.filtres, regles: { ...Object.fromEntries(Object.entries(v.regles).filter(([c]) => c !== colonne)), ...(regle ? { [colonne]: regle } : {}) } }));
  const setMasquees: Dispatch<SetStateAction<Set<string>>> = (a) => changer((v) => ({ ...v, masquees: [...(typeof a === "function" ? a(new Set(v.masquees)) : a)] }));
  /** Autre tableau sans vue fournie : la vue locale repart de zéro. */
  const reinitialiser = () => { if (!appelant.current.vue) setLocale(VIDE); };
  return { tri: courante.tri, filtres, regles, masquees, setTri, setFiltres, setRegle, setMasquees, reinitialiser };
}
