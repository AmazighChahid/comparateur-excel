// Page figée : l'instantané embarqué dans <script id="instantane" type="application/json"> ouvre la revue en lecture seule, sans dossier.
import { depuisJson } from "../revue";
import type { TableauLu } from "../types";
import type { Instantane } from "./contrat";

const estObjet = (v: unknown): v is object => typeof v === "object" && v !== null && !Array.isArray(v);
const estTableau = (v: unknown): v is TableauLu => estObjet(v) && Array.isArray(Reflect.get(v, "colonnes")) && Array.isArray(Reflect.get(v, "lignes")) && typeof Reflect.get(v, "nom") === "string";

/** Instantané de la page, ou null si elle n'en porte pas ; un instantané illisible lève une erreur qui le dit. */
export function instantaneDeLaPage(): Instantane | null {
  const balise = document.getElementById("instantane");
  if (!balise?.textContent) return null;
  let brut: unknown;
  try {
    brut = JSON.parse(balise.textContent);
  } catch (e) {
    throw new Error(`Page figée illisible\u00a0: instantané JSON invalide (${e instanceof Error ? e.message : String(e)}).`);
  }
  if (!estObjet(brut)) throw new Error("Page figée illisible\u00a0: l'instantané n'est pas un objet.");
  const tableaux: unknown = Reflect.get(brut, "tableaux");
  if (!estObjet(tableaux)) throw new Error("Page figée illisible\u00a0: tableaux absents de l'instantané.");
  const lus = Object.entries(tableaux);
  const faux = lus.filter(([, t]) => !estTableau(t)).map(([cle]) => cle);
  if (faux.length) throw new Error(`Page figée illisible\u00a0: tableaux mal formés (${faux.join(", ")}).`);
  return { revue: depuisJson(JSON.stringify(Reflect.get(brut, "revue"))), tableaux: Object.fromEntries(lus.filter((e): e is [string, TableauLu] => estTableau(e[1]))) };
}
