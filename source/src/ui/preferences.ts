// Préférences retenues d'une session à l'autre dans le stockage du navigateur, partagées par clé entre les composants qui les lisent.
import { useCallback, useSyncExternalStore } from "react";

type Valeur = string | number | boolean;

// Toutes les pages ouvertes en file:/// partagent le même stockage : la clé porte le nom de l'outil.
const prefixe = "comparateur-excel.";
const abonnes = new Map<string, Set<() => void>>();

const estDuType = <T extends Valeur>(lu: unknown, modele: T): lu is T => typeof lu === typeof modele;

/** Préférence retenue (largeur d'un panneau, repli, zoom, auteur…) : rend sa valeur et la fonction qui la change ; même clé = même valeur partout. */
export function usePreference(cle: string, defaut: boolean): [boolean, (valeur: boolean) => void];
export function usePreference(cle: string, defaut: number): [number, (valeur: number) => void];
export function usePreference(cle: string, defaut: string): [string, (valeur: string) => void];
export function usePreference(cle: string, defaut: Valeur): [Valeur, (valeur: never) => void] {
  const abonner = useCallback((rappel: () => void) => {
    const liste = abonnes.get(cle) ?? new Set();
    abonnes.set(cle, liste.add(rappel));
    return () => { liste.delete(rappel); };
  }, [cle]);
  const brut = useSyncExternalStore(abonner, () => localStorage.getItem(prefixe + cle));
  const lu: unknown = brut === null ? null : JSON.parse(brut);
  const changer = useCallback((valeur: Valeur) => {
    localStorage.setItem(prefixe + cle, JSON.stringify(valeur));
    abonnes.get(cle)?.forEach((rappel) => rappel());
  }, [cle]);
  return [estDuType(lu, defaut) ? lu : defaut, changer];
}

const prevenirTous = () => abonnes.forEach((liste) => liste.forEach((rappel) => rappel()));

/** Retire toutes les préférences de l'outil et prévient chaque composant qui en lit une ; rend ce qui était rangé, pour l'annuler. */
export function reinitialiserPreferences(): [string, string][] {
  const gardees = Object.keys(localStorage).filter((cle) => cle.startsWith(prefixe)).map((cle): [string, string] => [cle, localStorage.getItem(cle) ?? ""]);
  gardees.forEach(([cle]) => localStorage.removeItem(cle));
  prevenirTous();
  return gardees;
}

/** Remet les préférences rendues par `reinitialiserPreferences`. */
export function restaurerPreferences(gardees: [string, string][]) {
  gardees.forEach(([cle, valeur]) => localStorage.setItem(cle, valeur));
  prevenirTous();
}
