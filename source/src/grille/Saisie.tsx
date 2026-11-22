// Commentaire d'une ancre dans la carte épinglée : champ d'une ligne qui grandit (six lignes au plus), Entrée ou Ctrl+Entrée enregistre, Maj+Entrée va à la ligne ; cause en pastille et signature en petit (clic : auteur et date modifiables) ; saisie non enregistrée rendue à la carte.
import { useState, type KeyboardEvent } from "react";
import { dateLisible } from "../etat";
import { LIBELLES_CAUSE } from "../revue";
import type { Cause, Commentaire } from "../types";
import { Bouton, BoutonIcone, Champ, Icone, Menu, type ElementMenu } from "../ui";

const estCause = (v: string): v is Cause => v in LIBELLES_CAUSE;
/** Signature d'un commentaire : auteur posé par l'état (nom demandé une fois par la coque), puis date ; sans auteur, la date seule. */
const signature = (c: Commentaire): string => [c.auteur, dateLisible(c.date)].filter(Boolean).join(", ");

/** Texte et cause d'une saisie ; la justification se déduit du texte (ou de la coche « Accepter »). */
export interface Brouillon { texte: string; cause: Cause | null }

/** Date à modifier, « 18/11/2026 14:02 » : forme de saisie, relue par `lireDate`. */
const dateSaisie = (iso: string): string => new Date(iso).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).replace(",", "");

/** « 18/11/2026 14:02 » → ISO ; null si illisible. */
function lireDate(texte: string): string | null {
  const m = /^\s*(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2}))?\s*$/.exec(texte);
  if (!m) return null;
  const d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]), Number(m[4] ?? 0), Number(m[5] ?? 0));
  return d.getDate() === Number(m[1]) && d.getMonth() === Number(m[2]) - 1 ? d.toISOString() : null;
}

export interface ProprietesSaisie {
  courant: Commentaire | undefined;
  lectureSeule: boolean;
  /** Texte d'invite du champ : « Justifier l'écart… », « Justifier la ligne… ». */
  invite: string;
  /** Saisie reprise (carte rouverte par « Annuler » après Échap) : elle remplit les champs à la place du commentaire courant. */
  reprise?: Brouillon;
  /** Enregistrement demandé (Entrée, icône d'envoi, choix de la cause). */
  enregistrer(saisie: Brouillon): void;
  /** Saisie non enregistrée, à chaque changement ; null : rien à garder (inchangée, ou vide sans commentaire). */
  surBrouillon(saisie: Brouillon | null): void;
  modifierAuteurDate(id: string, auteur: string, date: string): void;
}

const champsDe = (courant: Commentaire | undefined): Brouillon => ({ texte: courant?.texte ?? "", cause: courant?.cause ?? null });

export function Saisie({ courant, lectureSeule, invite, reprise, enregistrer, surBrouillon, modifierAuteurDate }: ProprietesSaisie) {
  const [champs, setChamps] = useState<Brouillon>(() => reprise ?? champsDe(courant));
  // Champs modifiés par l'utilisateur : tant qu'ils ne le sont pas, ils suivent le commentaire courant (Ctrl+Z, saisie du volet).
  const [touches, setTouches] = useState(!!reprise);
  const [suivi, setSuivi] = useState(courant);
  if (suivi !== courant) {
    setSuivi(courant);
    if (!touches) setChamps(champsDe(courant));
  }
  const [edition, setEdition] = useState<{ auteur: string; date: string } | null>(null);
  // Une saisie se garde si elle change le commentaire courant ; sans commentaire, il lui faut un texte ou une cause.
  const aGarder = (c: Brouillon): boolean => (courant ? c.texte.trim() !== courant.texte || c.cause !== courant.cause : c.texte.trim() !== "" || c.cause !== null);
  const changer = (maj: Partial<Brouillon>) => {
    const suivants = { ...champs, ...maj };
    setChamps(suivants);
    setTouches(true);
    surBrouillon(aGarder(suivants) ? { texte: suivants.texte.trim(), cause: suivants.cause } : null);
  };
  const valider = (c: Brouillon = champs) => {
    if (!aGarder(c)) return;
    enregistrer({ texte: c.texte.trim(), cause: c.cause });
    surBrouillon(null);
    setTouches(false);
  };
  const toucher = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== "Enter" || e.shiftKey || e.altKey) return;
    e.preventDefault();
    valider();
  };
  // Cause choisie : posée aussitôt, même sans texte (commentaire sans texte, à justifier tant qu'il n'est pas accepté).
  const choisirCause = (cause: Cause | null) => {
    const suivants = { ...champs, cause };
    setChamps(suivants);
    valider(suivants);
  };
  const causes: ElementMenu[] = [{ libelle: "Sans cause", coche: champs.cause === null, action: () => choisirCause(null) }, ...Object.entries(LIBELLES_CAUSE).map(([valeur, libelle]): ElementMenu => ({ libelle, coche: champs.cause === valeur, action: () => choisirCause(estCause(valeur) ? valeur : null) }))];
  const dateLue = edition ? lireDate(edition.date) : null;
  return (
    <section className="gr-saisie" aria-label="Commentaire">
      {lectureSeule ? (
        <p className={courant?.texte ? "gr-saisie-texte" : "gr-saisie-vide"}>{courant?.texte || "Aucun commentaire."}</p>
      ) : (
        <div className="gr-saisie-champ">
          <textarea rows={1} aria-label="Commentaire" placeholder={invite} value={champs.texte} onChange={(e) => changer({ texte: e.target.value })} onKeyDown={toucher} data-essai="champ-commentaire" />
          <BoutonIcone icone="enregistrer" taille="petit" libelle={courant ? "Mettre à jour le commentaire" : "Enregistrer le commentaire"} raccourci="Entrée" onClick={() => valider()} data-essai="enregistrer-commentaire" />
        </div>
      )}
      {!edition && (courant || !lectureSeule) && (
        <p className="gr-saisie-pied">
          {lectureSeule ? courant?.cause && <span className="gr-cause">{LIBELLES_CAUSE[courant.cause]}</span> : (
            <Menu elements={causes}><button type="button" className="gr-cause" data-essai="carte-cause">{champs.cause ? LIBELLES_CAUSE[champs.cause] : "Cause"}<Icone nom="chevronBas" taille={12} /></button></Menu>
          )}
          {courant && (lectureSeule ? <span className="gr-saisie-auteur">{signature(courant)}</span> : <button type="button" className="gr-saisie-auteur" title="Modifier l'auteur et la date" onClick={() => setEdition({ auteur: courant.auteur, date: dateSaisie(courant.date) })}>{signature(courant)}</button>)}
        </p>
      )}
      {courant && edition && (
        <div className="gr-saisie-edition">
          <Champ libelle="Auteur" valeur={edition.auteur} onChange={(auteur) => setEdition({ ...edition, auteur })} />
          <Champ libelle="Date" valeur={edition.date} onChange={(date) => setEdition({ ...edition, date })} erreur={dateLue ? null : "Écrire jj/mm/aaaa hh:mm"} />
          <Bouton taille="petit" disabled={!dateLue} onClick={() => { if (dateLue) modifierAuteurDate(courant.id, edition.auteur.trim(), dateLue); setEdition(null); }}>Valider</Bouton>
        </div>
      )}
    </section>
  );
}
