// Réglages proposés pour chaque colonne de la principale : type de donnée tiré des cellules, sens favorable tiré de l'en-tête.
import type { Nature, ReglageColonne, Sens, TableauLu, TypeDonnee } from "../types";
import { nombreDeTexte } from "./cellules";
import { enteteDeCode, mots, normaliserEntete, porteUnType } from "./colonnes";
import { texteNormalise } from "./pivot";

export const LIBELLES_TYPE: Record<TypeDonnee, string> = { nombre: "Nombre", taux: "Taux", date: "Date", duree: "Durée", texte: "Texte court", texteLong: "Texte long", categorie: "Catégorie", booleen: "Oui / non", identifiant: "Identifiant" };

const BAISSE = mots(["cout", "cat", "depense", "risque", "provision", "charge", "retard", "derive", "penalite", "alea"]);
const HAUSSE = mots(["qualite", "avancement", "conformite", "marge", "gain", "economie", "opportunite", "disponibilite", "satisfaction"]);
const ECHEANCE = mots(["fin", "echeance", "jalon", "livraison"]);
const PAIRES_BOOLEENNES = [["oui", "non"], ["vrai", "faux"], ["o", "n"], ["x"]];
/** Textes qui tiennent lieu de valeur absente (« NA », « n.c. », « - ») : ils ne comptent pas dans le type de la colonne. */
const SANS_VALEUR = /^(n\.?\s?a\.?|n\/a|n\.?\s?c\.?|n\.?\s?d\.?|s\.?\s?o\.?|-+|\u2013|\u2014|\?)$/i;

function typeDe(tableau: TableauLu, indice: number, dansPivot: boolean): TypeDonnee {
  const cellules = tableau.lignes.map((l) => l.cellules[indice]).filter((c) => porteUnType(c.nature) && !(c.nature === "texte" && SANS_VALEUR.test(c.texte.trim())));
  const valeurs = new Set(cellules.map((c) => texteNormalise(c.texte)));
  if (dansPivot || (enteteDeCode(tableau.colonnes[indice].nom) && cellules.length > 0 && valeurs.size === cellules.length)) return "identifiant";
  if (!cellules.length) return "texte";
  // Un nombre écrit en texte compte comme un nombre.
  const comptes = new Map<Nature, number>();
  for (const c of cellules) {
    const nature: Nature = c.nature === "texte" && nombreDeTexte(c.texte) !== null ? "nombre" : c.nature;
    comptes.set(nature, (comptes.get(nature) ?? 0) + 1);
  }
  const part = (...natures: Nature[]): number => natures.reduce((somme, n) => somme + (comptes.get(n) ?? 0), 0) / cellules.length;
  if (part("taux") >= 0.8) return "taux";
  if (part("date") >= 0.8) return "date";
  if (part("heure", "duree") >= 0.8) return "duree";
  if (part("bool") >= 0.8 || PAIRES_BOOLEENNES.some((paire) => [...valeurs].every((v) => paire.includes(v)))) return "booleen";
  if (part("nombre") >= 0.8) return "nombre";
  const longueur = cellules.reduce((somme, c) => somme + c.texte.length, 0) / cellules.length;
  const renvoyee = cellules.filter((c) => c.style.renvoi).length / cellules.length >= 0.8;
  if (longueur > 60 || (renvoyee && longueur > 40)) return "texteLong";
  if (part("texte") >= 0.8 && tableau.lignes.length >= 5 && valeurs.size <= Math.max(12, 0.2 * tableau.lignes.length)) return "categorie";
  return "texte";
}

function sensDe(entete: string, type: TypeDonnee): Sens {
  if (BAISSE.test(entete)) return "baisseFavorable";
  if (HAUSSE.test(entete)) return "hausseFavorable";
  return type === "date" && ECHEANCE.test(entete) ? "baisseFavorable" : "neutre";
}

export function proposerReglages(principale: TableauLu, pivot: string[]): Record<string, ReglageColonne> {
  const reglages: Record<string, ReglageColonne> = {};
  principale.colonnes.forEach((colonne, i) => {
    const type = typeDe(principale, i, pivot.includes(colonne.nom));
    reglages[colonne.nom] = { type, relatif: type === "nombre", seuilValeur: null, seuilRelatif: null, tolerance: 1e-9, sens: sensDe(normaliserEntete(colonne.nom), type), unite: "jour", ouvres: false, casse: false, videZero: false, ordre: [] };
  });
  return reglages;
}
