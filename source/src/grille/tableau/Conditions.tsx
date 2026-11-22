// Filtres par condition d'une colonne : périodes autour de la date du jour et plages de dates, comparaisons, rangs et moyenne, recherche de texte ; la règle part dès que la saisie est complète.
import { useState } from "react";
import type { RegleFiltre, UnitePeriode } from "../../types";
import { Champ, ChampNombre, Infobulle, Segmente } from "../../ui";
import { bornesPeriode, libelleRegle } from "./regles";
import { etenduePeriode, type Famille } from "./valeurs";

interface ProprietesConditions { regle: RegleFiltre | null; poser(regle: RegleFiltre | null): void }

const memeRegle = (a: RegleFiltre | null, b: RegleFiltre) => JSON.stringify(a) === JSON.stringify(b);

export function Conditions({ famille, taux, ...p }: ProprietesConditions & { famille: Famille; taux: boolean }) {
  if (famille === "date") return <ConditionDate {...p} />;
  if (famille === "nombre") return <ConditionNombre {...p} taux={taux} />;
  return <ConditionTexte {...p} />;
}

const UNITES: [UnitePeriode, string][] = [["jour", "Jour"], ["semaine", "Semaine"], ["mois", "Mois"], ["trimestre", "Trimestre"], ["annee", "Année"]];
const jourCourt = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

function ConditionDate({ regle, poser }: ProprietesConditions) {
  const plage = regle && (regle.op === "avant" || regle.op === "apres" || regle.op === "entreDates") ? regle : null;
  const [sorte, setSorte] = useState<"avant" | "apres" | "entreDates">(plage?.op ?? "entreDates");
  const [de, setDe] = useState(plage ? (plage.op === "entreDates" ? plage.de : plage.date) : "");
  const [a, setA] = useState(plage?.op === "entreDates" ? plage.a : "");
  const appliquer = (s: typeof sorte, d: string, f: string) => {
    if (s === "entreDates" ? d && f : d) poser(s === "entreDates" ? { op: s, de: d, a: f } : { op: s, date: d });
  };
  return (
    <>
      <div className="te-filtre-section">{`Période, par rapport à aujourd'hui (${jourCourt(bornesPeriode("jour", 0)[0])})`}</div>
      <div className="te-periodes" role="group" aria-label="Périodes">
        <span /><span className="te-periode-col">Précédent</span><span className="te-periode-col">En cours</span><span className="te-periode-col">Suivant</span>
        {UNITES.map(([unite, nom]) => [
          <span key={unite} className="te-periode-nom">{nom}</span>,
          ...([-1, 0, 1] as const).map((decalage) => {
            const r: RegleFiltre = { op: "periode", unite, decalage }, etendue = etenduePeriode(unite, decalage), choisie = memeRegle(regle, r);
            return <Infobulle key={`${unite}${decalage}`} contenu={libelleRegle(r)}><button type="button" className={`te-puce${decalage === 0 ? " courante" : ""}`} data-periode={`${unite}${decalage}`} aria-pressed={choisie} aria-label={`${libelleRegle(r)} : ${etendue}`} onClick={() => poser(choisie ? null : r)}>{etendue}</button></Infobulle>;
          }),
        ])}
      </div>
      <div className="te-filtre-section">Plage de dates</div>
      <Segmente libelle="Plage" taille="petit" valeur={sorte} onChange={(s) => { setSorte(s); appliquer(s, de, a); }} options={[{ valeur: "avant", libelle: "Avant" }, { valeur: "apres", libelle: "Après" }, { valeur: "entreDates", libelle: "Entre" }]} />
      <div className="te-champs">
        <input type="date" className="te-date" aria-label={sorte === "entreDates" ? "Du" : "Date"} value={de} onChange={(e) => { setDe(e.target.value); appliquer(sorte, e.target.value, a); }} />
        {sorte === "entreDates" && <><span>au</span><input type="date" className="te-date" aria-label="Au" value={a} onChange={(e) => { setA(e.target.value); appliquer(sorte, de, e.target.value); }} /></>}
      </div>
    </>
  );
}

type OpNombre = "egal" | "superieur" | "inferieur" | "entre" | "premiers" | "derniers" | "auDessus" | "auDessous";
const OPS_NOMBRE: [OpNombre, string][] = [["egal", "Égal à"], ["superieur", "Supérieur à"], ["inferieur", "Inférieur à"], ["entre", "Entre"], ["premiers", "premiers"], ["derniers", "derniers"], ["auDessus", "Au-dessus de la moyenne"], ["auDessous", "Au-dessous de la moyenne"]];
const estOpNombre = (op: string): op is OpNombre => OPS_NOMBRE.some(([o]) => o === op);

/** Un taux se saisit en % (50 pour 0,5), comme il s'affiche. */
function ConditionNombre({ regle, poser, taux }: ProprietesConditions & { taux: boolean }) {
  const echelle = taux ? 100 : 1;
  const [op, setOp] = useState<OpNombre>(regle && estOpNombre(regle.op) ? regle.op : "superieur");
  const [x, setX] = useState<number | null>(regle?.op === "egal" || regle?.op === "superieur" || regle?.op === "inferieur" ? regle.valeur * echelle : regle?.op === "entre" ? regle.de * echelle : null);
  const [y, setY] = useState<number | null>(regle?.op === "entre" ? regle.a * echelle : null);
  const [n, setN] = useState<number | null>(regle?.op === "premiers" || regle?.op === "derniers" ? regle.n : 10);
  const appliquer = (o: OpNombre, vx: number | null, vy: number | null, vn: number | null) => {
    if (o === "auDessus" || o === "auDessous") poser({ op: o });
    else if (o === "premiers" || o === "derniers") { if (vn) poser({ op: o, n: vn }); }
    else if (o === "entre") { if (vx !== null && vy !== null) poser({ op: o, de: vx / echelle, a: vy / echelle }); }
    else if (vx !== null) poser({ op: o, valeur: vx / echelle });
  };
  const unite = taux ? "%" : undefined;
  return (
    <>
      <div className="te-ops" role="radiogroup" aria-label="Condition">
        {OPS_NOMBRE.map(([o, libelle]) => <button key={o} type="button" role="radio" aria-checked={op === o} className="te-puce" onClick={() => { setOp(o); appliquer(o, x, y, n); }}>{o === "premiers" || o === "derniers" ? `${n ?? 10} ${libelle}` : libelle}</button>)}
      </div>
      <div className="te-champs">
        {(op === "egal" || op === "superieur" || op === "inferieur" || op === "entre") && <ChampNombre libelle={op === "entre" ? "De" : "Valeur"} libelleMasque valeur={x} decimales={2} unite={unite} onChange={(v) => { setX(v); appliquer(op, v, y, n); }} placeholder={op === "entre" ? "De" : "Valeur"} autoFocus />}
        {op === "entre" && <><span>et</span><ChampNombre libelle="À" libelleMasque valeur={y} decimales={2} unite={unite} onChange={(v) => { setY(v); appliquer(op, x, v, n); }} placeholder="À" /></>}
        {(op === "premiers" || op === "derniers") && <ChampNombre libelle="Nombre de lignes" valeur={n} min={1} max={500} onChange={(v) => { setN(v); appliquer(op, x, y, v); }} />}
      </div>
    </>
  );
}

type OpTexte = "contient" | "sansContenir" | "commence" | "termine";
const OPS_TEXTE: [OpTexte, string][] = [["contient", "Contient"], ["sansContenir", "Ne contient pas"], ["commence", "Commence par"], ["termine", "Se termine par"]];

function ConditionTexte({ regle, poser }: ProprietesConditions) {
  const [op, setOp] = useState<OpTexte>(regle?.op === "contient" || regle?.op === "sansContenir" || regle?.op === "commence" || regle?.op === "termine" ? regle.op : "contient");
  const [texte, setTexte] = useState(regle && "texte" in regle ? regle.texte : "");
  const appliquer = (o: OpTexte, t: string) => poser(t.trim() ? { op: o, texte: t.trim() } : null);
  return (
    <>
      <div className="te-ops" role="radiogroup" aria-label="Condition">
        {OPS_TEXTE.map(([o, libelle]) => <button key={o} type="button" role="radio" aria-checked={op === o} className="te-puce" onClick={() => { setOp(o); appliquer(o, texte); }}>{libelle}</button>)}
      </div>
      <Champ libelle="Texte cherché" libelleMasque placeholder="Texte" valeur={texte} onChange={(t) => { setTexte(t); appliquer(op, t); }} autoFocus />
    </>
  );
}
