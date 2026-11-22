// Plan d'un montage, sans écran : paires (comparaison × version) à rapprocher, contrôle du pivot, revue construite à la fin (nouvelle, complétée, version suivante, ou ajoutée à la revue que porte déjà la référence).
import { proposerReglages } from "../../comparaison";
import { cleTableau, libelleDe, nouvelId, type DemandeMontage } from "../../etat";
import { nouvelleRevue, versionSuivante } from "../../revue";
import type { Affichage, Comparaison, Correspondance, RegleSelection, Revue, TableauLu, VersionRef } from "../../types";

const AFFICHAGE: Affichage = { zoom: 1, ecartsSeuls: false, supprimeesMasquees: false, fidele: false, groupes: null };

/** Version comparée à choisir dans le dossier pendant le montage. */
export interface VersionNeuve { id: string; classeur: string | null; libelle: string; regle: RegleSelection | null }

/** Comparaison concernée par le montage ; `pivot` vide tant qu'il n'est pas fixé. */
export interface ComparaisonPlan { id: string; tableau: string; pivot: string[]; reprise: Comparaison | null }

export interface Lien { tableau: string | null; correspondance: Correspondance | null }

export const clePaire = (comparaison: string, version: string): string => `${comparaison}|${version}`;

/** Versions dont il faut rapprocher les tableaux : la version neuve, ou toutes celles de la revue (tableau ajouté, version suivante). */
export function versionsDuPlan(demande: DemandeMontage, revue: Revue | null, neuve: VersionNeuve | null, principal: VersionRef): VersionRef[] {
  const enRef = (v: VersionNeuve): VersionRef => ({ id: v.id, classeur: v.classeur ?? "", libelle: v.libelle, regle: v.regle });
  if (demande.mode === "suivante" && demande.ancienne) return revueSuivante(demande.ancienne, principal).versions;
  if (demande.mode === "tableau" && revue && revue.versions.length) return revue.versions;
  return neuve ? [enRef(neuve)] : [];
}

/** La revue passe au nouveau principal ; une version retrouvée par règle recule d'un rang, puisqu'un classeur plus récent est arrivé. */
export function revueSuivante(ancienne: Revue, principal: VersionRef): Revue {
  const suivante = versionSuivante(ancienne, principal);
  return { ...suivante, versions: suivante.versions.map((v) => (v.regle ? { ...v, regle: { ...v.regle, rang: v.regle.rang + 1 } } : v)) };
}

export const principalDe = (demande: DemandeMontage, revue: Revue | null): VersionRef => (demande.mode === "nouvelle" || demande.mode === "suivante" ? { id: nouvelId("v"), classeur: demande.principal, libelle: libelleDe(demande.principal), regle: demande.ancienne?.principal.regle ?? null } : revue?.principal ?? { id: nouvelId("v"), classeur: demande.principal, libelle: libelleDe(demande.principal), regle: null });

/** Pivot gardé s'il existe encore dans le tableau principal et a un pendant dans chaque version. */
export const pivotValable = (pivot: string[], principale: TableauLu, liens: Lien[]): boolean => pivot.length > 0 && pivot.every((p) => principale.colonnes.some((c) => c.nom === p) && liens.every((l) => l.correspondance?.liens.some((x) => x.principale === p && x.comparee !== null && !x.ignoree)));

export interface Construit { revue: Revue; tableaux: Record<string, TableauLu>; comparaison: string; version: string | null }

/** Revue montée : nouvelle, complétée d'un tableau ou d'une version, ou passée à la version suivante. `existante` : revue que porte déjà le classeur de référence d'une nouvelle revue ; le tableau s'y ajoute, la version comparée prend l'identifiant de celle du même classeur. */
export function construire(demande: DemandeMontage, revue: Revue | null, principal: VersionRef, auteur: string, versions: VersionRef[], comparaisons: ComparaisonPlan[], liens: Record<string, Lien>, tableau: (classeur: string, nom: string) => TableauLu, existante: Revue | null = null): Construit {
  const tableaux: Record<string, TableauLu> = {};
  const garder = (classeur: string, nom: string) => {
    tableaux[cleTableau(classeur, nom)] = tableau(classeur, nom);
    return tableaux[cleTableau(classeur, nom)];
  };
  const parVersion = (c: ComparaisonPlan) => Object.fromEntries(versions.flatMap((v) => {
    const lien = liens[clePaire(c.id, v.id)];
    if (!lien?.tableau || !lien.correspondance) return [];
    garder(v.classeur, lien.tableau);
    return [[v.id, { tableau: lien.tableau, correspondance: lien.correspondance }]];
  }));
  const comparaison = (c: ComparaisonPlan): Comparaison => {
    const principale = garder(principal.classeur, c.tableau);
    const proposes = proposerReglages(principale, c.pivot);
    const reglages = c.reprise ? Object.fromEntries(Object.entries(proposes).map(([nom, r]) => [nom, c.reprise?.reglages[nom] ?? r])) : proposes;
    return { ...(c.reprise ?? { affichage: AFFICHAGE, annotations: [] }), id: c.id, tableau: c.tableau, pivot: c.pivot, parVersion: parVersion(c), reglages };
  };
  let base: Revue;
  if (demande.mode === "nouvelle" && existante) {
    const memes = new Map(versions.map((v) => [v.id, existante.versions.find((x) => x.classeur === v.classeur)?.id ?? v.id]));
    const ajoutees = comparaisons.map(comparaison).map((c) => ({ ...c, parVersion: Object.fromEntries(Object.entries(c.parVersion).map(([id, x]) => [memes.get(id) ?? id, x])) }));
    base = { ...existante, principal: { ...existante.principal, libelle: principal.libelle }, versions: [...existante.versions, ...versions.filter((v) => memes.get(v.id) === v.id)], comparaisons: [...existante.comparaisons, ...ajoutees] };
  } else if (demande.mode === "nouvelle") base = { ...nouvelleRevue(principal, auteur), versions, comparaisons: comparaisons.map(comparaison) };
  else if (demande.mode === "suivante" && demande.ancienne) base = { ...revueSuivante(demande.ancienne, principal), comparaisons: comparaisons.map(comparaison) };
  else if (!revue) throw new Error("Montage\u00a0: aucune revue ouverte à compléter.");
  else if (demande.mode === "version") base = { ...revue, versions: [...revue.versions, ...versions.filter((v) => !revue.versions.some((r) => r.id === v.id))], comparaisons: revue.comparaisons.map((c) => ({ ...c, parVersion: { ...c.parVersion, ...parVersion({ id: c.id, tableau: c.tableau, pivot: c.pivot, reprise: c }) } })) };
  else base = { ...revue, versions: revue.versions.length ? revue.versions : versions, comparaisons: [...revue.comparaisons, ...comparaisons.map(comparaison)] };
  const affichee = demande.mode === "version" ? base.comparaisons[0]?.id : comparaisons.at(-1)?.id;
  if (!affichee) throw new Error("Montage\u00a0: aucune comparaison à afficher.");
  const version = demande.mode === "version" || (demande.mode === "nouvelle" && existante) ? base.versions.find((v) => v.classeur === versions[0]?.classeur)?.id ?? null : base.versions[0]?.id ?? null;
  return { revue: base, tableaux, comparaison: affichee, version };
}
