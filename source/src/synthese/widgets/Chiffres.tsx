// Widgets chiffrés : indicateur (total, écart, tendance, courbe miniature) et jauge des écarts justifiés.
import { STATUTS, SUIVI } from "../../etat";
import { Anneau, Compteur, Icone, Tendance } from "../../ui";
import { indicateur, jauge, relatifEnTexte, signe, tendanceDe } from "../donnees";
import { Etincelle } from "../graphiques";
import type { ReglagesIndicateur, ReglagesJauge } from "../modele";
import { Carte, dependancesDe, Donnees, sourceEnTexte, useContexte } from "./Carte";

export function Indicateur({ r, onReconfigurer }: { r: ReglagesIndicateur; onReconfigurer: (() => void) | null }) {
  const ctx = useContexte();
  const titre = r.titre || `Total ${r.colonne}`;
  return (
    <Donnees titre={titre} calcul={() => indicateur(ctx, r)} deps={dependancesDe(ctx, r)} onReconfigurer={onReconfigurer}>
      {(d) => (
        <Carte titre={titre} source={sourceEnTexte(ctx, r)} classe="sy-indicateur">
          <div className="sy-ind" data-principale={d.principale} data-comparee={d.comparee} data-delta={d.delta}>
            <div className="sy-ind-haut">
              <div className="sy-ind-valeur"><Compteur valeur={d.principale} format={d.format} /></div>
              <div className="sy-ind-etincelle" title={d.libelles.map((l, i) => `${l}\u00a0: ${d.serie[i] === null ? "—" : d.format(d.serie[i] ?? 0)}`).join("\n")}>
                <Etincelle valeurs={d.serie} ton={d.lecture} hauteur={28} />
              </div>
            </div>
            <div className="sy-ind-ecart">
              <Tendance sens={tendanceDe(d.delta)} lecture={d.lecture} valeur={signe(d.format)(d.delta)} forme="pastille" />
              {d.relatif !== null && <span className={`sy-ind-relatif ${d.lecture}`}>{relatifEnTexte(d.relatif)}</span>}
            </div>
            {/* La valeur de référence se lit en entier : la ligne passe à la ligne après les deux-points, jamais au milieu du nombre. */}
            <p className="sy-ind-face" data-essai="valeur-reference">face à {d.version}&nbsp;: <span className="sy-nombre">{d.format(d.comparee)}</span></p>
          </div>
        </Carte>
      )}
    </Donnees>
  );
}

export function Jauge({ r, hauteur, onReconfigurer }: { r: ReglagesJauge; hauteur: number; onReconfigurer: (() => void) | null }) {
  const ctx = useContexte();
  const titre = r.titre || "Écarts justifiés";
  return (
    <Donnees titre={titre} calcul={() => jauge(ctx, r)} deps={[...dependancesDe(ctx, r), hauteur]} onReconfigurer={onReconfigurer}>
      {(d) => {
        const part = d.significatifs ? d.justifies / d.significatifs : 1;
        const taille = Math.max(72, Math.min(168, hauteur - 112));
        return (
          <Carte titre={titre} source={d.portee} classe="sy-jauge">
            <div className="sy-jauge-corps" data-justifies={d.justifies} data-significatifs={d.significatifs}>
              <Anneau valeur={part} libelle={`${d.justifies} écarts justifiés sur ${d.significatifs} significatifs`} taille={taille} epaisseur={Math.round(taille / 11)} ton={part >= 1 ? "favorable" : part >= 0.5 ? "accent" : "avertissement"}>
                <span className="sy-jauge-centre"><b><Compteur valeur={Math.round(part * 100)} unite="%" /></b><small>{d.justifies} / {d.significatifs}</small></span>
              </Anneau>
              <ul className="sy-jauge-legende">
                {STATUTS.map((s) => <li key={s.statut}><span className={`sy-statut ${s.ton}`}><Icone nom={s.icone} taille={14} /></span>{s.libelle} <b className="chiffres">{s.statut === "justifie" ? d.justifies : d.aJustifier}</b></li>)}
                <li className="sy-jauge-suivi"><span className={`sy-statut ${SUIVI.ton}`}><Icone nom={SUIVI.icone} taille={14} /></span>{SUIVI.libelle} <b className="chiffres">{d.aSuivre}</b></li>
              </ul>
            </div>
          </Carte>
        );
      }}
    </Donnees>
  );
}
