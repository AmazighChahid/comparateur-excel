// Bilan du montage, à droite de l'écran : pivot et son taux de lignes retrouvées, colonnes à traiter, lignes et cellules, clés des lignes ajoutées et supprimées, avertissements, ce qui manque encore.
import type { CandidatPivot, Correspondance, ResultatComparaison, TableauLu } from "../../types";
import { Compteur, Erreur, formaterNombre, Icone } from "../../ui";

export type Calcul = { resultat: ResultatComparaison } | { erreur: string } | null;

export const pourcent = (part: number) => formaterNombre(part * 100, { decimales: 0, unite: "%" });

/** Valeurs du pivot d'une ligne, telles qu'Excel les affiche (la clé de comparaison, elle, est normalisée). */
const valeursDe = (tableau: TableauLu, colonnes: string[], rang: number) => colonnes.map((nom) => tableau.lignes[rang]?.cellules[tableau.colonnes.findIndex((c) => c.nom === nom)]?.texte ?? "").join(" · ");

/** Taux du pivot courant : celui du candidat s'il en est un, sinon les lignes de la référence retrouvées d'après le bilan. */
export function tauxDe(pivot: string[], candidats: CandidatPivot[], resultat: ResultatComparaison | null): { retrouvees: number; unique: boolean | null } | null {
  const candidat = candidats.find((k) => k.colonnes.join("¦") === pivot.join("¦"));
  if (candidat) return { retrouvees: candidat.recouvrement, unique: candidat.unicitePrincipale === 1 && candidat.uniciteComparee === 1 };
  if (!resultat) return null;
  const { communes, ajoutees } = resultat.bilan;
  return { retrouvees: communes + ajoutees ? communes / (communes + ajoutees) : 0, unique: null };
}

interface Proprietes { principale: TableauLu | null; comparee: TableauLu | null; correspondance: Correspondance | null; pivot: string[]; candidats: CandidatPivot[]; calcul: Calcul; reference: string; version: string; aTraiter: number; manque: string | null; repris: boolean }

export function Bilan({ principale, comparee, correspondance, pivot, candidats, calcul, reference, version, aTraiter, manque, repris }: Proprietes) {
  const resultat = calcul && "resultat" in calcul ? calcul.resultat : null;
  const taux = tauxDe(pivot, candidats, resultat);
  const pendants = pivot.map((p) => correspondance?.liens.find((x) => x.principale === p)?.comparee ?? p);
  const ajoutees = principale ? resultat?.lignes.flatMap((l) => (l.etat === "ajoutee" && l.principale !== null ? [valeursDe(principale, pivot, l.principale)] : [])) ?? [] : [];
  const supprimees = comparee ? resultat?.lignes.flatMap((l) => (l.etat === "supprimee" && l.comparee !== null ? [valeursDe(comparee, pendants, l.comparee)] : [])) ?? [] : [];
  return (
    <aside className="mo-volet" aria-live="polite" data-essai="bilan">
      <h2>Bilan</h2>
      <p className="mo-aide">{reference || "Référence"} face à {version || "…"}</p>
      <p className="mo-volet-ligne"><Icone nom="cle" taille={16} />Pivot <b>{pivot.join(" + ") || "—"}</b>{taux && <span>{pourcent(taux.retrouvees)} retrouvées</span>}{repris && <span>repris de la revue</span>}</p>
      <p className="mo-volet-ligne"><Icone nom="colonnes" taille={16} />Colonnes {aTraiter ? <b className="mo-a-traiter">{aTraiter} à traiter</b> : correspondance ? <b>toutes rapprochées</b> : "—"}</p>
      {calcul && "erreur" in calcul ? <Erreur titre="Pivot inutilisable" message="Choisissez une autre colonne." detail={calcul.erreur} /> : (
        <dl className="mo-bilan-chiffres">
          <div><dt>Lignes communes</dt><dd><Compteur valeur={resultat?.bilan.communes ?? 0} /></dd></div>
          <div className="ajoutees"><dt><Icone nom="ligneAjoutee" taille={16} /> Ajoutées</dt><dd><Compteur valeur={resultat?.bilan.ajoutees ?? 0} /></dd></div>
          <div className="supprimees"><dt><Icone nom="ligneSupprimee" taille={16} /> Supprimées</dt><dd><Compteur valeur={resultat?.bilan.supprimees ?? 0} /></dd></div>
          <div><dt>Cellules modifiées</dt><dd><Compteur valeur={resultat?.bilan.ecarts ?? 0} /></dd></div>
        </dl>
      )}
      {ajoutees.length > 0 && <p className="mo-cles"><b>Ajoutées</b> {ajoutees.slice(0, 8).join(", ")}{ajoutees.length > 8 ? "…" : ""}</p>}
      {supprimees.length > 0 && <p className="mo-cles"><b>Supprimées</b> {supprimees.slice(0, 8).join(", ")}{supprimees.length > 8 ? "…" : ""}</p>}
      {resultat && resultat.avertissements.length > 0 && <ul className="mo-avertissements">{resultat.avertissements.slice(0, 4).map((a, i) => <li key={i}><Icone nom="avertissement" taille={14} />{a.message}</li>)}</ul>}
      {manque && <p className="mo-volet-manque"><Icone nom="info" taille={14} />{manque}</p>}
    </aside>
  );
}
