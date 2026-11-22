// Liste des pas (touche G), virtualisée : recherche, ↑ ↓, Entrée pour aller au pas, Échap pour revenir.
import { useVirtualizer } from "@tanstack/react-virtual";
import { motion } from "motion/react";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { SUIVI } from "../etat";
import { Champ, correspond, Icone, transitionSouple } from "../ui";
import type { Pas } from "./deroule";

/** Hauteur d'un pas dans la liste, en px (deux lignes de texte) ; tenue par `.pr-liste-pas`. */
const HAUTEUR = 52;

const intitule = (p: Pas): string => (p.sorte === "ouverture" ? "Ouverture" : p.sorte === "synthese" ? `Page de synthèse · ${p.nom}` : `${p.nom} · ${p.colonne ?? (p.etat === "ajoutee" ? "Ligne ajoutée" : p.etat === "supprimee" ? "Ligne supprimée" : "Ligne")}`);
const detail = (p: Pas): string => (p.sorte === "ecart" || p.sorte === "ligne" ? [p.tableau, p.ecart?.libelle, p.commentaire?.texte].filter(Boolean).join(" · ") : "");
const sansAccents = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function ListePas({ pas, courant, aller, fermer }: { pas: Pas[]; courant: number; aller: (rang: number) => void; fermer: () => void }) {
  const id = useId();
  const [recherche, setRecherche] = useState("");
  // Texte de recherche de chaque pas, calculé une fois par déroulé.
  const textes = useMemo(() => pas.map((p) => sansAccents(`${intitule(p)} ${detail(p)}`)), [pas]);
  const filtres = useMemo(() => pas.map((p, rang) => ({ p, rang })).filter(({ rang }) => textes[rang].includes(sansAccents(recherche))), [pas, textes, recherche]);
  const [actif, setActif] = useState(Math.max(0, filtres.findIndex((f) => f.rang === courant)));
  const zone = useRef<HTMLDivElement>(null);
  const virtuel = useVirtualizer({ count: filtres.length, getScrollElement: () => zone.current, estimateSize: () => HAUTEUR, overscan: 6 });
  const borne = Math.min(actif, filtres.length - 1);
  useEffect(() => {
    if (borne >= 0) virtuel.scrollToIndex(borne, { align: "auto" });
  }, [borne, recherche]);
  const toucher = (evenement: KeyboardEvent<HTMLElement>) => {
    const e = evenement.nativeEvent;
    const deplacement = correspond(e, "↓") ? 1 : correspond(e, "↑") ? -1 : 0;
    if (deplacement) setActif(Math.max(0, Math.min(filtres.length - 1, borne + deplacement)));
    else if (correspond(e, "Entrée") && filtres[borne]) aller(filtres[borne].rang);
    else if (correspond(e, "Échap")) fermer();
    else return;
    evenement.preventDefault();
  };
  return (
    <motion.aside className="pr-liste" role="dialog" aria-label="Aller à un pas" initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 40 }} transition={transitionSouple} onKeyDown={toucher} data-essai="liste-pas">
      <header>
        <h2>Aller à un pas</h2>
        <Champ libelle="Rechercher un pas" libelleMasque type="recherche" icone="recherche" autoFocus valeur={recherche} onChange={(r) => { setRecherche(r); setActif(0); }} placeholder="Ligne, colonne, commentaire" />
        <p className="pr-liste-compte">{filtres.length} sur {pas.length}</p>
      </header>
      <div ref={zone} className="pr-liste-zone">
        <ul role="listbox" aria-label="Pas de la présentation" aria-activedescendant={filtres[borne] ? `${id}-${filtres[borne].rang}` : undefined} style={{ height: virtuel.getTotalSize() }}>
          {virtuel.getVirtualItems().map((v) => {
            const { p, rang } = filtres[v.index];
            return (
              <li key={p.id} id={`${id}-${rang}`} role="option" aria-selected={v.index === borne} aria-current={rang === courant || undefined} data-rang={rang} className={`pr-liste-pas${v.index === borne ? " actif" : ""}${rang === courant ? " courant" : ""}`} style={{ transform: `translateY(${v.start}px)` }} onClick={() => aller(rang)} onPointerMove={() => setActif(v.index)}>
                <span className="pr-liste-rang chiffres">{rang === 0 ? <Icone nom="presenter" taille={14} /> : rang}</span>
                <span className="pr-liste-texte"><b>{intitule(p)}</b>{detail(p) && <small>{detail(p)}</small>}</span>
                {(p.sorte === "ecart" || p.sorte === "ligne") && p.commentaire?.suivi && <Icone nom={SUIVI.icone} taille={16} />}
                {(p.sorte === "ecart" || p.sorte === "ligne") && p.commentaire?.statut === "justifie" && <Icone nom="coche" taille={16} />}
              </li>
            );
          })}
        </ul>
      </div>
    </motion.aside>
  );
}
