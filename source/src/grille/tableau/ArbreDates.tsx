// Valeurs d'une colonne de dates à cocher : arbre année › mois › jour, cases à trois états, nombre de lignes par nœud ; un nœud coche les textes affichés des cellules de ses jours.
import { useState } from "react";
import { formaterNombre, Icone } from "../../ui";
import type { NoeudDate } from "./valeurs";

type EtatCase = boolean | "partiel";
const etatDe = (textes: string[], retenus: Set<string> | null): EtatCase => {
  const n = retenus ? textes.filter((t) => retenus.has(t)).length : textes.length;
  return n === textes.length ? true : n === 0 ? false : "partiel";
};

function Case({ etat, onChange, libelle }: { etat: EtatCase; onChange(): void; libelle: string }) {
  return <input type="checkbox" aria-label={libelle} checked={etat === true} ref={(e) => { if (e) e.indeterminate = etat === "partiel"; }} onChange={onChange} />;
}

export function ArbreDates({ arbre, retenus, appliquer }: { arbre: NoeudDate[]; retenus: Set<string> | null; appliquer(suivants: Set<string>): void }) {
  // L'année du jour s'ouvre d'elle-même.
  const [ouverts, setOuverts] = useState<Set<string>>(() => new Set([String(new Date().getFullYear())]));
  const tous = arbre.flatMap((n) => n.textes);
  const basculer = (textes: string[]) => {
    const suivants = new Set(retenus ?? tous), ajouter = etatDe(textes, retenus) !== true;
    for (const t of textes) if (ajouter) suivants.add(t); else suivants.delete(t);
    appliquer(suivants);
  };
  const plier = (cle: string) => setOuverts((s) => new Set(s.has(cle) ? [...s].filter((x) => x !== cle) : [...s, cle]));
  const noeud = (n: NoeudDate, niveau: number) => {
    const ouvert = ouverts.has(n.cle);
    return (
      <div key={n.cle} role="treeitem" aria-expanded={n.enfants.length ? ouvert : undefined} aria-level={niveau + 1}>
        <div className="te-filtre-valeur te-noeud" data-noeud={n.cle} style={{ paddingLeft: 4 + niveau * 18 }}>
          {n.enfants.length ? <button type="button" className="te-pli" aria-label={ouvert ? `Replier ${n.libelle}` : `Déplier ${n.libelle}`} onClick={() => plier(n.cle)}><Icone nom={ouvert ? "chevronBas" : "chevronDroite"} taille={12} /></button> : <span className="te-pli" />}
          <label>
            <Case etat={etatDe(n.textes, retenus)} onChange={() => basculer(n.textes)} libelle={n.libelle} />
            <span className={`te-filtre-texte${n.libelle === "(Vides)" ? " vide" : ""}`}>{n.libelle}</span>
          </label>
          <span className="te-filtre-nombre chiffres">{formaterNombre(n.nombre)}</span>
        </div>
        {ouvert && n.enfants.map((e) => noeud(e, niveau + 1))}
      </div>
    );
  };
  return (
    <div className="te-filtre-arbre" role="tree" aria-label="Dates">
      <label className="te-filtre-valeur te-filtre-tout">
        <Case etat={etatDe(tous, retenus)} onChange={() => basculer(tous)} libelle="Tout sélectionner" />
        <span className="te-filtre-texte">Tout sélectionner</span>
      </label>
      {arbre.map((n) => noeud(n, 0))}
    </div>
  );
}
