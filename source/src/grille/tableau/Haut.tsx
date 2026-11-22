// Haut figé du tableau : marge du plan des colonnes, lettres de la feuille, bandeau de titres (fusions), en-tête avec tri, filtre et largeur.
import { memo, type PointerEvent as EvenementPointeur, type ReactNode } from "react";
import type { ColonneLue, TableauLu } from "../../types";
import { Icone } from "../../ui";
import { Cellule } from "./Cellule";
import type { Disposition } from "./disposition";
import type { MarquePlan, Tri } from "./modele";
import { MargePlan, Niveaux } from "./Plan";
import type { Palette } from "./rendu";

export interface ProprietesHaut {
  tableau: TableauLu;
  dispo: Disposition;
  palette: Palette;
  /** Marques du plan des colonnes ; null sans groupe de colonnes. */
  plan: MarquePlan<string>[] | null;
  niveauxLignes: number;
  niveauxColonnes: number;
  surNiveau(sens: "lignes" | "colonnes", niveau: number): void;
  surBasculeColonne(id: string, ouvrir: boolean): void;
  /** Numéros de feuille des lignes du bandeau et de l'en-tête. */
  numeros: { bandeau: number[]; entete: number };
  /** Rangées du bandeau montrées (vue lisible : la dernière, familles de colonnes) et hauteurs en px ; hauteur de l'en-tête en px. */
  geometrie: { bandeau: number[]; sousTitre: string | null; hauteurSousTitre: number; hauteursBandeau: number[]; hauteurEntete: number };
  /** Rangs visibles des colonnes sélectionnées, ou null. */
  choisies: [number, number] | null;
  tri: Tri | null;
  filtrees: Set<string>;
  decorEntete?(colonne: ColonneLue): ReactNode;
  surFiltre(colonne: string, ancre: HTMLElement): void;
  surLargeur(colonne: string, largeur: number): void;
  surAjuster(colonne: string): void;
  ombre: boolean;
  toutSelectionner(): void;
}

/** Poignée de largeur au bord droit d'une colonne : glisser pour régler, double-clic pour ajuster au contenu. */
function Poignee({ colonne, largeur, zoom, surLargeur, surAjuster }: { colonne: string; largeur: number; zoom: number; surLargeur(colonne: string, largeur: number): void; surAjuster(colonne: string): void }) {
  const commencer = (evenement: EvenementPointeur<HTMLSpanElement>) => {
    evenement.stopPropagation();
    evenement.preventDefault();
    const poignee = evenement.currentTarget, depart = evenement.clientX;
    poignee.setPointerCapture(evenement.pointerId);
    const suivre = (e: PointerEvent) => surLargeur(colonne, Math.max(8, largeur + (e.clientX - depart) / zoom));
    const finir = () => {
      poignee.removeEventListener("pointermove", suivre);
      poignee.removeEventListener("pointerup", finir);
    };
    poignee.addEventListener("pointermove", suivre);
    poignee.addEventListener("pointerup", finir);
  };
  return <span className="te-poignee" role="separator" aria-orientation="vertical" aria-label={`Largeur de « ${colonne} »`} title="Glisser pour régler la largeur, double-clic pour l'ajuster au contenu" onPointerDown={commencer} onDoubleClick={(e) => { e.stopPropagation(); surAjuster(colonne); }} />;
}

function HautTableau(p: ProprietesHaut) {
  const { tableau, dispo, palette } = p;
  const colonnes = tableau.colonnes, z = dispo.zoom;
  const coin = (contenu: ReactNode, hauteur: number) => <div className="te-coin" style={{ width: dispo.origine, height: hauteur }}>{contenu}</div>;
  const choisie = (j: number) => p.choisies !== null && dispo.rangs[j] >= p.choisies[0] && dispo.rangs[j] <= p.choisies[1];

  // Bandeau : une case par fusion, à la largeur et à la hauteur qu'elle couvre ; une cale tient la place d'une fusion venue d'au-dessus.
  const { hauteursBandeau, hauteurEntete } = p.geometrie;
  const rangees = p.geometrie.bandeau.map((b) => tableau.bandeau[b]);
  const couvertes = rangees.map(() => new Map<number, number>());
  const bandeau = rangees.map((rangee, b) => {
    const largeurs = rangee.cellules.map((c, j) => (c ? dispo.gauches[j + c.etendue] - dispo.gauches[j] : 0));
    const cases: ReactNode[] = [];
    for (let j = 0; j < colonnes.length; j++) {
      const c = rangee.cellules[j], dessus = couvertes[b].get(j);
      if (dessus !== undefined) {
        cases.push(<div key={j} className="te-cale" style={{ width: dispo.gauches[j + dessus] - dispo.gauches[j] }} />);
        j += dessus - 1;
        continue;
      }
      if (!c) {
        cases.push(<div key={j} className="te-cale" style={{ width: dispo.largeurs[j] }} />);
        continue;
      }
      for (let k = 1; k < c.lignes && b + k < couvertes.length; k++) couvertes[b + k].set(j, c.etendue);
      const hauteur = hauteursBandeau.slice(b, b + c.lignes).reduce((s, h) => s + h, 0);
      // Fusion partie d'une colonne figée : sa case s'arrête au bord du volet, son texte s'y coupe (aucun texte hors de sa case).
      const volets = dispo.collantes.slice(j, j + c.etendue);
      const figee = dispo.collantes[j] === null || volets.every((g) => g !== null) ? largeurs[j] : volets.reduce<number>((s, g, k) => s + (g === null ? 0 : dispo.largeurs[j + k]), 0);
      cases.push(<Cellule key={j} cellule={c} bande={null} palette={palette} largeur={figee} debord={figee} collante={dispo.collantes[j]} classe={c.lignes > 1 ? "te-fusion" : ""} data-x={c.etendue === 1 ? j : undefined} style={c.lignes > 1 ? { height: hauteur } : undefined} />);
      if (figee < largeurs[j]) cases.push(<div key={`reste${j}`} className="te-cale" style={{ width: largeurs[j] - figee }} />);
      j += c.etendue - 1;
    }
    return (
      <div key={b} className="te-rangee te-bandeau" style={{ height: hauteursBandeau[b], width: dispo.largeurTotale }}>
        {coin(dispo.reperes && <span className="te-num-texte">{p.numeros.bandeau[p.geometrie.bandeau[b]]}</span>, hauteursBandeau[b])}
        {cases}
      </div>
    );
  });

  return (
    <div className="te-haut" data-ombre={p.ombre || undefined} role="rowgroup">
      {p.geometrie.sousTitre && <div className="te-rangee te-sous-titre" style={{ height: p.geometrie.hauteurSousTitre, width: dispo.largeurTotale }}><span title={p.geometrie.sousTitre}>{p.geometrie.sousTitre}</span></div>}
      {p.plan && dispo.margeColonnes > 0 && (
        <div className="te-rangee" style={{ height: dispo.margeColonnes, width: dispo.largeurTotale }}>
          {coin(<div className="te-niveaux colonnes" style={{ left: Math.max(0, dispo.origine - dispo.pas) }}><Niveaux nombre={p.niveauxColonnes + 1} sens="colonnes" pas={dispo.pas} surNiveau={(n) => p.surNiveau("colonnes", n)} /></div>, dispo.margeColonnes)}
          {colonnes.map((_, j) => (
            <div key={j} className={`te-plan-case${dispo.collantes[j] === null ? "" : " te-figee"}`} style={{ width: dispo.largeurs[j], left: dispo.collantes[j] ?? undefined }}>
              <MargePlan marque={p.plan?.[j]} sens="colonnes" pas={dispo.pas} surBascule={p.surBasculeColonne} />
            </div>
          ))}
        </div>
      )}
      {dispo.hauteurLettres > 0 && (
        <div className={`te-rangee te-lettres${dispo.reperes ? "" : " te-lettres-vides"}`} style={{ height: dispo.hauteurLettres, width: dispo.largeurTotale }}>
          {coin(
            <>
              {p.niveauxLignes > 0 && <div className="te-niveaux lignes"><Niveaux nombre={p.niveauxLignes + 1} sens="lignes" pas={dispo.pas} surNiveau={(n) => p.surNiveau("lignes", n)} /></div>}
              {dispo.reperes && <button type="button" tabIndex={-1} className="te-tout" style={{ width: dispo.largeurNumeros }} aria-label="Tout sélectionner (Ctrl+A)" title="Tout sélectionner (Ctrl+A)" onPointerDown={(e) => e.stopPropagation()} onClick={p.toutSelectionner} />}
            </>,
            dispo.hauteurLettres,
          )}
          {colonnes.map((c, j) => (
            <div key={j} className={`te-lettre${dispo.collantes[j] === null ? "" : " te-figee"}${choisie(j) ? " te-lettre-sel" : ""}${dispo.largeurs[j] ? "" : " te-cachee"}`} style={{ width: dispo.largeurs[j], left: dispo.collantes[j] ?? undefined }} data-x={j} data-lettre={c.nom}>
              {dispo.reperes && c.lettre}
              {dispo.reperes && dispo.largeurs[j] > 0 && <Poignee colonne={c.nom} largeur={dispo.largeurs[j] / z} zoom={z} surLargeur={p.surLargeur} surAjuster={p.surAjuster} />}
            </div>
          ))}
        </div>
      )}
      {bandeau}
      {hauteurEntete > 0 && (
        <div className="te-rangee te-entetes" role="row" style={{ height: hauteurEntete, width: dispo.largeurTotale }}>
          {coin(dispo.reperes && <span className="te-num-texte">{p.numeros.entete}</span>, hauteurEntete)}
          {colonnes.map((c, j) => {
            const filtree = p.filtrees.has(c.nom), triee = p.tri?.colonne === c.nom ? p.tri.sens : null;
            return (
              <Cellule key={j} cellule={c.entete} bande={null} palette={palette} aligne={dispo.alignements?.[j]} largeur={dispo.largeurs[j]} debord={dispo.largeurs[j]} collante={dispo.collantes[j]} classe={`te-entete${filtree || triee ? " te-entete-active" : ""}${j === dispo.derniereFigee ? " te-derniere-figee" : ""}${dispo.largeurs[j] ? "" : " te-cachee"}`} data-x={j} data-entete={c.nom} role="columnheader" aria-sort={triee === "croissant" ? "ascending" : triee === "decroissant" ? "descending" : undefined}>
                {p.decorEntete && <span className="te-decor-entete">{p.decorEntete(c)}</span>}
                <button type="button" tabIndex={-1} className="te-entete-bouton" aria-label={`Trier et filtrer « ${c.nom} » (Alt+↓)`} title={`Trier et filtrer (Alt+↓)${filtree ? " : filtre posé" : ""}${triee ? ` : tri ${triee}` : ""}`} aria-haspopup="dialog" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { const ancre = e.currentTarget.parentElement; if (ancre) p.surFiltre(c.nom, ancre); }}>
                  {filtree && <Icone nom="filtre" taille={12} />}
                  <Icone nom={triee === "croissant" ? "chevronHaut" : "chevronBas"} taille={12} />
                </button>
                {dispo.largeurs[j] > 0 && <Poignee colonne={c.nom} largeur={dispo.largeurs[j] / z} zoom={z} surLargeur={p.surLargeur} surAjuster={p.surAjuster} />}
              </Cellule>
            );
          })}
        </div>
      )}
    </div>
  );
}

export const Haut = memo(HautTableau);