// Widgets graphiques : barres par catégorie (principale contre comparée, ou écarts), pont entre deux totaux, tendance sur les versions.
import { barres, pont, tendance } from "../donnees";
import { Barres, BarresEcart, Courbe, Pont } from "../graphiques";
import type { ReglagesBarres, ReglagesPont, ReglagesTendance } from "../modele";
import { Carte, deA, dependancesDe, Donnees, sourceEnTexte, useContexte } from "./Carte";

type Reconfigurer = (() => void) | null;

export function WidgetBarres({ r, onReconfigurer }: { r: ReglagesBarres; onReconfigurer: Reconfigurer }) {
  const ctx = useContexte();
  const titre = r.titre || (r.mode === "ecarts" ? `${r.colonne}\u00a0: écarts par ${r.regroupement.toLowerCase()}` : `${r.colonne} par ${r.regroupement.toLowerCase()}`);
  return (
    <Donnees titre={titre} calcul={() => barres(ctx, r)} deps={dependancesDe(ctx, r)} onReconfigurer={onReconfigurer}>
      {(d) => (
        <Carte titre={titre} source={sourceEnTexte(ctx, r)}>
          {r.mode === "ecarts" ? <BarresEcart ecarts={d.ecarts} format={d.format} formatAxe={d.formatAxe} /> : <Barres series={d.series.map((nom) => ({ nom }))} categories={d.categories} format={d.format} formatAxe={d.formatAxe} horizontal={r.horizontal} />}
        </Carte>
      )}
    </Donnees>
  );
}

export function WidgetPont({ r, onReconfigurer }: { r: ReglagesPont; onReconfigurer: Reconfigurer }) {
  const ctx = useContexte();
  const deduit = (d: { depart: { libelle: string }; arrivee: { libelle: string } }) => `${r.colonne}\u00a0: ${deA(d.depart.libelle, d.arrivee.libelle)}, ${r.regroupement ? `par ${r.regroupement.toLowerCase()}` : "par ligne"}`;
  return (
    <Donnees titre={r.titre || `${r.colonne}\u00a0: pont`} calcul={() => pont(ctx, r)} deps={dependancesDe(ctx, r)} onReconfigurer={onReconfigurer}>
      {(d) => (
        <Carte titre={r.titre || deduit(d)} source={`${sourceEnTexte(ctx, r)}${d.resserre ? " · échelle resserrée" : ""}`}>
          <div className="sy-graphique" data-depart={d.depart.valeur} data-arrivee={d.arrivee.valeur} data-pas={JSON.stringify(d.pas.map((p) => p.delta))}>
            <Pont depart={d.depart} arrivee={d.arrivee} pas={d.pas} format={d.format} formatAxe={d.formatAxe} resserre={d.resserre} />
          </div>
        </Carte>
      )}
    </Donnees>
  );
}

export function WidgetTendance({ r, onReconfigurer }: { r: ReglagesTendance; onReconfigurer: Reconfigurer }) {
  const ctx = useContexte();
  const titre = r.titre || (r.cle ? `${r.colonne} d'une ligne sur les versions` : `${r.colonne}\u00a0: total sur les versions`);
  return (
    <Donnees titre={titre} calcul={() => tendance(ctx, r)} deps={dependancesDe(ctx, r)} onReconfigurer={onReconfigurer}>
      {(d) => (
        <Carte titre={r.titre || (r.cle ? `${d.nom}\u00a0: ${r.colonne} sur les versions` : titre)} source={sourceEnTexte(ctx, { comparaison: r.comparaison, version: "" })}>
          <Courbe series={[{ nom: d.nom }]} points={d.libelles.map((libelle, i) => ({ libelle, valeurs: [d.valeurs[i]] }))} format={d.format} formatAxe={d.formatAxe} aire={r.aire} />
        </Carte>
      )}
    </Donnees>
  );
}
