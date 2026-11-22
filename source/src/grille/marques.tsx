// Marques de la revue posées sur le tableau : fond ou coin au ton de la lecture, point d'un commentaire, filet d'une ligne ajoutée ou supprimée et repère de son commentaire, « Justifier » au survol ; flèche au survol ; écart du total dans la bulle de l'en-tête.
import { sensDe } from "../etat";
import type { EtatAncre } from "./donnees";
import { formater } from "../formats";
import type { Ecart, EcartTotal, EtatLigne } from "../types";
import { Bulle, Icone, Infobulle, Tendance, type Sens } from "../ui";

/** Flèche du total d'une colonne de nombres : hausse, baisse ou égalité. */
const sensTotal = (t: EcartTotal): Sens => (t.tendance === "hausse" || t.tendance === "baisse" ? t.tendance : "egal");
const ORIGINES: Record<EcartTotal["origine"], string> = { ligneTotal: "ligne de total d'Excel", somme: "somme des lignes" };

/** Marque d'une cellule : coin au ton de la lecture (gris sous le seuil) ; flèche de tendance montrée par la feuille de style au survol, sur la cellule active ou visée ; repère d'un commentaire (`etat`, null sans commentaire). */
export function Marque({ ecart, etat }: { ecart: Ecart | null; etat: EtatAncre | null }) {
  const sens = ecart ? sensDe(ecart) : null;
  return (
    <span className={`gr-marque${ecart ? ` ${ecart.lecture}${ecart.significatif ? "" : " faible"}` : ""}`} aria-hidden="true">
      {ecart && <span className="gr-coin" />}
      {sens && <Icone nom={sens} taille={10} />}
      {etat && <Repere etat={etat} />}
    </span>
  );
}

/** En-tête d'une colonne : rien au repos hors colonne sans pendant ou ignorée ; l'écart du total et son origine dans la bulle qui s'ouvre au survol de l'en-tête. */
export function MarqueEntete({ total, format, sansPendant, ignoree, principal, compare }: { total: EcartTotal | null; format: string; sansPendant: boolean; ignoree: boolean; principal: string; compare: string }) {
  return (
    <span className={`gr-entete${ignoree ? " ignoree" : ""}`}>
      {total && total.libelle !== "=" && (
        <Bulle libelle={`Total de ${total.colonne}`} placement="bottom-end" contenu={<DetailTotal total={total} format={format} principal={principal} compare={compare} />}>
          <span className="gr-total-zone" tabIndex={-1} data-total={total.colonne} aria-label={`Écart du total : ${total.libelle} (${ORIGINES[total.origine]})`} />
        </Bulle>
      )}
      {ignoree && (
        <Infobulle contenu="Colonne ignorée : ses écarts ne sont pas comparés">
          <span className="gr-ignoree-marque" tabIndex={-1}><Icone nom="oeilBarre" taille={12} /></span>
        </Infobulle>
      )}
      {sansPendant && !ignoree && (
        <Infobulle contenu={`Sans pendant dans ${compare} : à associer ou à ignorer`}>
          <span className="gr-sans-pendant" tabIndex={-1}><Icone nom="avertissement" taille={12} /></span>
        </Infobulle>
      )}
    </span>
  );
}

function DetailTotal({ total, format, principal, compare }: { total: EcartTotal; format: string; principal: string; compare: string }) {
  return (
    <div className="gr-detail-total">
      <h4>Total de « {total.colonne} »</h4>
      <dl>
        <dt>{compare}</dt><dd className="chiffres">{formater(total.comparee, format)}</dd>
        <dt>{principal}</dt><dd className="chiffres">{formater(total.principale, format)}</dd>
        <dt>Écart</dt><dd><Tendance sens={sensTotal(total)} lecture={total.lecture} valeur={`${total.libelle}${total.libelleRelatif ? ` (${total.libelleRelatif})` : ""}`} forme="pastille" /></dd>
      </dl>
      <p className="gr-detail-origine" data-essai="origine-total">Origine : {ORIGINES[total.origine]}.</p>
    </div>
  );
}

/** Repère d'un commentaire : point ; vert s'il est justifié ; drapeau s'il est à suivre. */
function Repere({ etat }: { etat: EtatAncre }) {
  return <span className={`gr-bulle${etat.justifiee ? " justifiee" : ""}${etat.suivie ? " suivie" : ""}`}>{etat.suivie && <Icone nom="drapeau" taille={9} />}</span>;
}

const LIGNES: Record<EtatLigne, string> = { ajoutee: "Ligne ajoutée", supprimee: "Ligne supprimée", nonRapprochee: "Ligne non rapprochée (pivot vide)", commune: "Ligne" };

/** Marques d'une ligne dans la marge : filet de 3 px d'une ligne ajoutée, supprimée ou non rapprochée ; repère de son commentaire (`commentaire`, null sans : point, coche s'il est justifié, drapeau s'il est à suivre) ; « Justifier » au survol de la ligne. Filet et repère ouvrent la carte de la ligne. */
export function MarqueLigne({ etat, nom, commentaire, ouvrir, justifier }: { etat: EtatLigne; nom: string; commentaire: EtatAncre | null; ouvrir(element: HTMLElement): void; justifier: ((element: HTMLElement) => void) | null }) {
  const justifiee = !!commentaire?.justifiee, suivie = !!commentaire?.suivie;
  const libelle = `${LIGNES[etat]} : ${nom}${justifiee ? ", justifiée" : commentaire ? ", commentée" : ""}${suivie ? ", à suivre" : ""}`;
  return (
    <span className="gr-ligne-marques" data-essai="marques-ligne">
      {etat !== "commune" && <button type="button" tabIndex={-1} className={`gr-ligne ${etat}`} aria-label={libelle} title={libelle} onPointerDown={(e) => e.stopPropagation()} onClick={(e) => ouvrir(e.currentTarget)} />}
      {commentaire && <button type="button" tabIndex={-1} className={`gr-ligne-repere${justifiee ? " justifiee" : ""}${suivie ? " suivie" : ""}`} data-essai="repere-ligne" aria-label={libelle} title={libelle} onPointerDown={(e) => e.stopPropagation()} onClick={(e) => ouvrir(e.currentTarget)}>{suivie ? <Icone nom="drapeau" taille={10} /> : justifiee && <Icone nom="coche" taille={10} />}</button>}
      {justifier && !justifiee && <button type="button" tabIndex={-1} className="gr-justifier" data-essai="justifier-ligne" aria-label={`Justifier : ${nom}`} onPointerDown={(e) => e.stopPropagation()} onClick={(e) => justifier(e.currentTarget)}>Justifier</button>}
    </span>
  );
}
