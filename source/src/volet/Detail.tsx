// Détail d'un écart déplié : coche « Accepter », drapeau « à suivre », cause et commentaire modifiables (auteur et date posés par `commenter`), passages d'un texte long, historique de la cellule dans chaque version, commentaires antérieurs.
import { motion } from "motion/react";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { dateLisible, sensDe, STATUTS, SUIVI, useActions, useSession, type ComparaisonChargee } from "../etat";
import { fil, libelleStatut, LIBELLES_CAUSE } from "../revue";
import { apparition, BoutonIcone, Champ, Icone, Liste, Pastille, Tendance } from "../ui";
import { ancreDe, historique, saisieDe, type CauseFiltre, type Element, type Maj } from "./modele";
import { CAUSES, repereDe } from "./reperes";

interface Proprietes { element: Element; chargee: ComparaisonChargee; version: string; saisie: number; onFermer: () => void }

export function Detail({ element: e, chargee, version, saisie, onFermer }: Proprietes) {
  const { revue, lectureSeule } = useSession();
  const actions = useActions();
  const [brouillon, setBrouillon] = useState(e.commentaire?.texte ?? "");
  // Texte déjà posé : le champ retiré du document perd le focus après Ctrl+Entrée, sans second envoi.
  const pose = useRef(e.commentaire?.texte ?? "");
  const cadreTexte = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (saisie) cadreTexte.current?.querySelector("textarea")?.focus();
  }, [saisie]);
  // Commentaire changé ailleurs (Ctrl+Z, action groupée, mini-carte) : le champ le reprend, sauf pendant la frappe.
  const texteCourant = e.commentaire?.texte ?? "";
  useEffect(() => {
    if (document.activeElement === cadreTexte.current?.querySelector("textarea")) return;
    pose.current = texteCourant;
    setBrouillon(texteCourant);
  }, [texteCourant]);
  const etapes = useMemo(() => (e.cle !== null && revue ? historique(chargee, e.cle, e.colonne, revue.principal.libelle) : []), [chargee, e.cle, e.colonne, revue?.principal.libelle]);
  const anterieurs = revue && e.cle !== null ? fil(revue, chargee.comparaison.id, e.cle, e.colonne).filter((c) => c.id !== e.commentaire?.id) : [];
  const poser = (maj: Maj) => actions.commenter(saisieDe(e, chargee.comparaison.id, version, maj));
  const valider = () => {
    const texte = brouillon.trim();
    if (texte === pose.current) return;
    pose.current = texte;
    poser({ texte });
  };
  const toucher = (evenement: KeyboardEvent<HTMLElement>) => {
    if (evenement.key === "Enter" && (evenement.ctrlKey || evenement.metaKey)) {
      evenement.preventDefault();
      valider();
      onFermer();
    } else if (evenement.key === "Escape") {
      evenement.preventDefault();
      evenement.stopPropagation();
      // Le champ retiré perd le focus : la saisie annulée est marquée posée pour que `valider` ne l'envoie pas.
      pose.current = brouillon.trim();
      setBrouillon(e.commentaire?.texte ?? "");
      onFermer();
    }
  };
  const statut = e.statut ?? "aJustifier";
  const sens = e.ecart ? sensDe(e.ecart) : null;
  return (
    <motion.div className="vl-detail" variants={apparition} initial="cache" animate="visible" exit="sortie" data-essai="detail-ecart">
      {e.ecart && (
        <p className="vl-detail-ecart chiffres">
          {e.ecart.delta !== null && <span>{e.ecart.avant || "vide"} → {e.ecart.apres || "vide"}</span>}
          {sens ? <Tendance sens={sens} lecture={e.ecart.lecture} valeur={e.ecart.libelle} /> : <b>{e.ecart.libelle}</b>}
          {e.ecart.libelleRelatif && <span className="vl-relatif">{e.ecart.libelleRelatif}</span>}
        </p>
      )}
      {e.ecart?.diff && (
        <p className="vl-diff" aria-label="Passages ajoutés et retirés">
          {e.ecart.diff.map((s, i) => (s.sorte === "ajout" ? <ins key={i}>{s.texte}</ins> : s.sorte === "retrait" ? <del key={i}>{s.texte}</del> : <span key={i}>{s.texte}</span>))}
        </p>
      )}
      <section className="vl-justification" aria-label="Justification">
        {lectureSeule ? (
          <>
            <div className="vl-lecture-seule"><Pastille ton={repereDe(statut).ton} icone={repereDe(statut).icone}>{e.commentaire ? libelleStatut(e.commentaire) : repereDe(statut).libelle}</Pastille>{e.suivi && <Pastille ton={SUIVI.ton} icone={SUIVI.icone}>{SUIVI.libelle}</Pastille>}{e.commentaire?.cause && <Pastille>{LIBELLES_CAUSE[e.commentaire.cause]}</Pastille>}</div>
            <p className="vl-texte">{e.commentaire?.texte || "Aucun commentaire."}</p>
          </>
        ) : (
          <>
            <div className="vl-etat" role="group" aria-label="État de l'écart">
              <BoutonIcone icone={STATUTS[1].icone} taille="petit" actif={e.commentaire?.accepte ?? false} className={statut === "justifie" ? "favorable" : ""} libelle={e.commentaire?.accepte ? "Lever l'acceptation" : statut === "justifie" ? "Justifié par le commentaire\u00a0; accepter aussi dans l'état" : "Accepter dans l'état (justifié sans commentaire)"} raccourci="A" onClick={() => actions.accepter(ancreDe(e, chargee.comparaison.id, version))} data-essai="accepter" />
              <BoutonIcone icone={SUIVI.icone} taille="petit" actif={e.suivi} libelle={e.suivi ? "Retirer le drapeau «\u00a0à suivre\u00a0»" : "Marquer à suivre"} raccourci="S" onClick={() => actions.marquerSuivi(ancreDe(e, chargee.comparaison.id, version))} data-essai="suivre" />
              <span className="vl-etat-libelle">{e.commentaire ? libelleStatut(e.commentaire) : repereDe(statut).libelle}{e.suivi ? ` · ${SUIVI.libelle}` : ""}</span>
            </div>
            <Liste<CauseFiltre> libelle="Cause" valeur={e.commentaire?.cause ?? "aucune"} options={[{ valeur: "aucune", libelle: "Sans cause" }, ...CAUSES.map((c) => ({ valeur: c, libelle: LIBELLES_CAUSE[c] }))]} onChange={(c) => poser({ cause: c === "aucune" ? null : c })} />
            <div ref={cadreTexte} className="vl-commentaire" data-essai="saisie-commentaire">
              <Champ libelle="Commentaire" multiligne valeur={brouillon} onChange={setBrouillon} onBlur={valider} onKeyDown={toucher} placeholder="Justification de l'écart" aide="Ctrl+Entrée pour valider, Échap pour annuler" />
            </div>
          </>
        )}
        {e.commentaire && (
          <p className="vl-meta">
            <Icone nom="utilisateur" taille={12} />{e.commentaire.auteur || "Auteur non renseigné"} · {dateLisible(e.commentaire.date)}
            {!lectureSeule && <BoutonIcone icone="supprimer" taille="petit" libelle="Supprimer le commentaire" onClick={() => actions.retirerCommentaire(e.commentaire?.id ?? "")} />}
          </p>
        )}
      </section>
      <section className="vl-historique" aria-label="Historique de la cellule" data-essai="historique">
        <h3><Icone nom="historique" taille={14} />Historique</h3>
        <ol className="vl-etapes">
          {etapes.map((etape, i) => (
            <li key={i} className={`${etape.principale ? "principale" : ""}${i > 0 && etape.texte !== etapes[i - 1].texte ? " change" : ""}`}>
              <span className="vl-etape-point" aria-hidden="true" />
              <span className="vl-etape-libelle">{etape.libelle}</span>
              <span className="vl-etape-valeur chiffres">{etape.texte || "vide"}</span>
            </li>
          ))}
        </ol>
        {anterieurs.length === 0 ? <p className="vl-aucun">Aucun commentaire antérieur.</p> : (
          <ul className="vl-anterieurs" data-essai="anterieurs">
            {anterieurs.map((c) => (
              <li key={c.id}>
                <p className="vl-anterieur-tete"><b>{c.libellePrincipal}</b>{c.libelleVersion && <> face à {c.libelleVersion}</>} · {dateLisible(c.date)}{c.auteur && ` · ${c.auteur}`}</p>
                <div className="vl-anterieur-reperes"><Pastille ton={repereDe(c.statut).ton}>{libelleStatut(c)}</Pastille>{c.suivi && <Pastille ton={SUIVI.ton} icone={SUIVI.icone}>{SUIVI.libelle}</Pastille>}{c.cause && <Pastille>{LIBELLES_CAUSE[c.cause]}</Pastille>}{c.ecart && <span className="vl-anterieur-ecart chiffres">{c.avant} → {c.apres} ({c.ecart})</span>}</div>
                {c.texte && <p className="vl-texte">{c.texte}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </motion.div>
  );
}
