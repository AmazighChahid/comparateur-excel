// Réglages d'un widget : source (tableau, version, colonne, regroupement), affichage (titre, format, options de la sorte), position ; tout changement se voit aussitôt.
import { useEffect, useState, type ReactNode } from "react";
import type { Widget } from "../types";
import { Bascule, Bouton, Champ, ChampNombre, Liste, ListeRecherche, Segmente, varCouleur, type OptionListe } from "../ui";
import { colonnesExtrait, lignesAuChoix, type Contexte } from "./donnees";
import { reglagesDe, tailleMin, type Couleur, type Plat } from "./modele";
import type { Rappels } from "./widgets/Contenu";

const COULEURS: { valeur: Couleur; libelle: string }[] = [
  { valeur: "encre", libelle: "Texte" }, { valeur: "encre-2", libelle: "Texte discret" }, { valeur: "accent", libelle: "Accent" }, { valeur: "marque", libelle: "Signal" },
  { valeur: "favorable", libelle: "Favorable" }, { valeur: "defavorable", libelle: "Défavorable" }, { valeur: "neutre", libelle: "Neutre" }, { valeur: "info", libelle: "Information" },
];

/** Champ de texte dont la saisie s'affiche aussitôt sur le widget (aperçu) et n'entre dans l'annulation qu'à la validation (Entrée, perte du focus). */
function ChampDiffere({ libelle, valeur, placeholder, multiligne, onApercu, onValider }: { libelle: string; valeur: string; placeholder?: string; multiligne?: boolean; onApercu: (v: string | null) => void; onValider: (v: string) => void }) {
  const [saisie, setSaisie] = useState(valeur);
  useEffect(() => setSaisie(valeur), [valeur]);
  const valider = () => {
    onApercu(null);
    if (saisie !== valeur) onValider(saisie);
  };
  return <Champ libelle={libelle} valeur={saisie} placeholder={placeholder} multiligne={multiligne} onChange={(v) => { setSaisie(v); onApercu(v); }} onBlur={valider} onKeyDown={(e) => { if (e.key === "Enter" && (!multiligne || e.ctrlKey)) valider(); }} />;
}

/** Choix segmenté précédé de son libellé visible. */
function Choix({ libelle, children }: { libelle: string; children: ReactNode }) {
  return (
    <div className="sy-choix">
      <span className="champ-libelle" aria-hidden="true">{libelle}</span>
      {children}
    </div>
  );
}

function Section({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <section className="sy-section">
      <h3>{titre}</h3>
      <div className="sy-section-corps">{children}</div>
    </section>
  );
}


export function ReglagesWidget({ widget, ctx, rappels, onPosition }: { widget: Widget; ctx: Contexte; rappels: Rappels; onPosition: (changement: Partial<Widget>) => void }) {
  const r = widget.reglages;
  const regler = (plat: Plat) => rappels.regler(widget.id, plat);
  const apercu = (cle: string) => (v: string | null) => rappels.apercu(widget.id, v === null ? null : { [cle]: v });
  const s = reglagesDe("tableau", r);
  const c = ctx.comparaisons.find((x) => x.comparaison.id === s.comparaison);
  const v = c?.versions.find((x) => x.ref.id === s.version);
  const numeriques: OptionListe<string>[] = (c?.principale.colonnes ?? []).filter((col) => c?.comparaison.reglages[col.nom]?.type === "nombre").map((col) => ({ valeur: col.nom, libelle: col.nom }));
  const toutes: OptionListe<string>[] = (c?.principale.colonnes ?? []).map((col) => ({ valeur: col.nom, libelle: col.nom, detail: c?.comparaison.reglages[col.nom]?.type }));
  const categories = toutes.filter((o) => c && !c.comparaison.pivot.includes(o.valeur) && (o.detail === "texte" || o.detail === "categorie" || o.detail === "booleen"));
  const sorte = widget.sorte;
  const minimum = tailleMin(sorte, r);
  const donnees = sorte !== "texte" && sorte !== "forme" && sorte !== "image";

  const source = donnees && (
    <Section titre="Source">
      <Liste<string>
        libelle="Tableau" valeur={sorte === "jauge" && !s.comparaison ? "*" : s.comparaison || null}
        options={[...(sorte === "jauge" ? [{ valeur: "*", libelle: "Toute la revue" }] : []), ...ctx.comparaisons.map((x) => ({ valeur: x.comparaison.id, libelle: x.comparaison.tableau }))]}
        onChange={(id) => {
          const suivante = ctx.comparaisons.find((x) => x.comparaison.id === id);
          regler({ comparaison: id === "*" ? "" : id, version: suivante && !suivante.versions.some((x) => x.ref.id === s.version) ? suivante.versions[0]?.ref.id ?? "" : s.version });
        }}
      />
      {(sorte !== "jauge" || s.comparaison) && <Liste<string> libelle="Version comparée" valeur={s.version || null} options={(c?.versions ?? ctx.comparaisons[0]?.versions ?? []).map((x) => ({ valeur: x.ref.id, libelle: x.ref.libelle }))} onChange={(id) => regler({ version: id })} />}
      {(sorte === "indicateur" || sorte === "barres" || sorte === "pont" || sorte === "tendance") && <ListeRecherche<string> libelle="Colonne" valeur={s.colonne || null} options={numeriques} onChange={(nom) => regler({ colonne: nom })} vide="Aucune colonne numérique" />}
      {sorte === "principaux" && <ListeRecherche<string> libelle="Colonne" valeur={s.colonne || "*"} options={[{ valeur: "*", libelle: "Tout le tableau" }, ...toutes]} onChange={(nom) => regler({ colonne: nom === "*" ? "" : nom })} />}
      {(sorte === "barres" || sorte === "pont") && <Liste<string> libelle="Regroupement" valeur={reglagesDe("barres", r).regroupement || (sorte === "pont" ? "*" : null)} options={[...(sorte === "pont" ? [{ valeur: "*", libelle: "Par ligne" }] : []), ...categories]} onChange={(nom) => regler({ regroupement: nom === "*" ? "" : nom })} />}
      {sorte === "tendance" && <ListeRecherche<string> libelle="Ligne suivie" valeur={reglagesDe("tendance", r).cle || "*"} options={[{ valeur: "*", libelle: "Total de la colonne" }, ...lignesAuChoix(ctx, s.comparaison).map((l) => ({ valeur: l.cle, libelle: l.texte }))]} onChange={(cle) => regler({ cle: cle === "*" ? "" : cle })} />}
    </Section>
  );

  return (
    <div className="sy-reglages-widget" data-essai="reglages-widget" data-widget={widget.id}>
      {source}
      <Section titre="Affichage">
        {donnees && <ChampDiffere libelle="Titre" valeur={s.titre} placeholder="Titre déduit de la source" onApercu={apercu("titre")} onValider={(titre) => regler({ titre })} />}
        {(sorte === "indicateur" || sorte === "barres" || sorte === "pont" || sorte === "tendance") && <Choix libelle="Format des nombres"><Segmente libelle="Format des nombres" taille="petit" valeur={s.format} options={[{ valeur: "colonne", libelle: "Comme Excel" }, { valeur: "abrege", libelle: "Abrégé" }]} onChange={(format) => regler({ format })} /></Choix>}
        {sorte === "barres" && (() => {
          const b = reglagesDe("barres", r);
          return <>
            <Choix libelle="Barres"><Segmente libelle="Barres" taille="petit" valeur={b.mode} options={[{ valeur: "comparaison", libelle: "Face à la version" }, { valeur: "ecarts", libelle: "Écarts" }]} onChange={(mode) => regler({ mode })} /></Choix>
            {b.mode === "comparaison" && <Bascule libelle="Barres horizontales" active={b.horizontal} onChange={(horizontal) => regler({ horizontal })} />}
            <ChampNombre libelle="Catégories au plus" valeur={b.nombre} min={2} max={12} onChange={(n) => { if (n !== null) regler({ nombre: n }); }} aide="Les autres sont regroupées en « Autres »." />
          </>;
        })()}
        {sorte === "pont" && (() => {
          const p = reglagesDe("pont", r);
          return <>
            <ChampNombre libelle="Contributions au plus" valeur={p.nombre} min={2} max={12} onChange={(n) => { if (n !== null) regler({ nombre: n }); }} aide="Les autres sont regroupées en « Autres »." />
            <Choix libelle="Échelle"><Segmente libelle="Échelle" taille="petit" valeur={p.echelle} options={[{ valeur: "auto", libelle: "Auto" }, { valeur: "zero", libelle: "Depuis zéro" }, { valeur: "resserree", libelle: "Resserrée" }]} onChange={(echelle) => regler({ echelle })} /></Choix>
          </>;
        })()}
        {sorte === "tendance" && <Bascule libelle="Aire sous la courbe" active={reglagesDe("tendance", r).aire} onChange={(aire) => regler({ aire })} />}
        {sorte === "principaux" && <>
          <ChampNombre libelle="Écarts montrés" valeur={reglagesDe("principaux", r).nombre} min={1} max={12} onChange={(n) => { if (n !== null) regler({ nombre: n }); }} />
          <Bascule libelle="Significatifs seulement" active={reglagesDe("principaux", r).significatifs} onChange={(significatifs) => regler({ significatifs })} />
        </>}
        {sorte === "tableau" && c && <>
          <Choix libelle="Lignes"><Segmente libelle="Lignes" taille="petit" valeur={s.filtre} options={[{ valeur: "ecarts", libelle: "En écart" }, { valeur: "toutes", libelle: "Toutes" }]} onChange={(filtre) => regler({ filtre })} /></Choix>
          <ChampNombre libelle="Lignes au plus" valeur={s.nombre} min={1} max={40} onChange={(n) => { if (n !== null) regler({ nombre: n }); }} />
          <fieldset className="sy-colonnes">
            <legend>Colonnes</legend>
            {c.principale.colonnes.map((col) => {
              const choisies = colonnesExtrait(c, v, s.colonnes);
              return (
                <label key={col.nom}>
                  <input type="checkbox" checked={choisies.includes(col.nom)} onChange={(e) => regler({ colonnes: JSON.stringify(c.principale.colonnes.map((x) => x.nom).filter((nom) => (nom === col.nom ? e.target.checked : choisies.includes(nom)))) })} />
                  {col.nom}
                </label>
              );
            })}
          </fieldset>
        </>}
        {sorte === "texte" && (() => {
          const t = reglagesDe("texte", r);
          return <>
            <ChampDiffere libelle="Texte" multiligne valeur={t.texte} onApercu={apercu("texte")} onValider={(texte) => regler({ texte })} />
            <ChampNombre libelle="Taille" valeur={t.taille} min={10} max={96} unite="px" onChange={(n) => { if (n !== null) regler({ taille: n }); }} />
            <Choix libelle="Graisse"><Segmente libelle="Graisse" taille="petit" valeur={t.graisse} options={[{ valeur: "normale", libelle: "Normale" }, { valeur: "forte", libelle: "Forte" }]} onChange={(graisse) => regler({ graisse })} /></Choix>
            <Choix libelle="Alignement"><Segmente libelle="Alignement" taille="petit" valeur={t.alignement} options={[{ valeur: "gauche", libelle: "Gauche" }, { valeur: "centre", libelle: "Centre" }, { valeur: "droite", libelle: "Droite" }]} onChange={(alignement) => regler({ alignement })} /></Choix>
            <Nuancier valeur={t.couleur} onChange={(couleur) => regler({ couleur })} />
          </>;
        })()}
        {sorte === "forme" && (() => {
          const f = reglagesDe("forme", r);
          return <>
            <Choix libelle="Forme"><Segmente libelle="Forme" taille="petit" valeur={f.forme} options={[{ valeur: "rectangle", libelle: "Rectangle", icone: "rectangle" }, { valeur: "ellipse", libelle: "Ellipse", icone: "ellipse" }, { valeur: "trait", libelle: "Trait", icone: "trait" }, { valeur: "fleche", libelle: "Flèche", icone: "fleche" }]} onChange={(forme) => regler({ forme })} /></Choix>
            <Nuancier valeur={f.couleur} onChange={(couleur) => regler({ couleur })} />
            <ChampNombre libelle="Épaisseur" valeur={f.epaisseur} min={1} max={16} unite="px" onChange={(n) => { if (n !== null) regler({ epaisseur: n }); }} />
            {(f.forme === "rectangle" || f.forme === "ellipse") && <Bascule libelle="Remplie" active={f.remplie} onChange={(remplie) => regler({ remplie })} />}
          </>;
        })()}
        {sorte === "image" && (() => {
          const i = reglagesDe("image", r);
          return <>
            <ChampDiffere libelle="Description" valeur={i.description} placeholder="Ce que montre l'image" onApercu={apercu("description")} onValider={(description) => regler({ description })} />
            <Choix libelle="Ajustement"><Segmente libelle="Ajustement" taille="petit" valeur={i.ajustement} options={[{ valeur: "contenir", libelle: "Entière" }, { valeur: "couvrir", libelle: "Remplir le cadre" }]} onChange={(ajustement) => regler({ ajustement })} /></Choix>
            {i.donnees && <Bouton taille="petit" icone="supprimer" onClick={() => regler({ donnees: "" })}>Retirer l'image</Bouton>}
          </>;
        })()}
      </Section>
      <Section titre="Position">
        <div className="sy-position">
          <ChampNombre libelle="X" valeur={widget.x} min={0} max={1280} unite="px" onChange={(n) => { if (n !== null) onPosition({ x: n }); }} />
          <ChampNombre libelle="Y" valeur={widget.y} min={0} max={720} unite="px" onChange={(n) => { if (n !== null) onPosition({ y: n }); }} />
          <ChampNombre libelle="Largeur" valeur={widget.largeur} min={minimum[0]} max={1280} unite="px" onChange={(n) => { if (n !== null) onPosition({ largeur: n }); }} />
          <ChampNombre libelle="Hauteur" valeur={widget.hauteur} min={minimum[1]} max={720} unite="px" onChange={(n) => { if (n !== null) onPosition({ hauteur: n }); }} />
        </div>
      </Section>
    </div>
  );
}

/** Couleurs du thème, en pastilles à choix unique. */
function Nuancier({ valeur, onChange }: { valeur: Couleur; onChange: (c: Couleur) => void }) {
  return (
    <div className="sy-nuancier" role="radiogroup" aria-label="Couleur">
      {COULEURS.map((c) => (
        <button key={c.valeur} type="button" role="radio" aria-checked={c.valeur === valeur} aria-label={c.libelle} title={c.libelle} className={c.valeur === valeur ? "choisie" : undefined} style={{ color: varCouleur(c.valeur) }} onClick={() => onChange(c.valeur)} />
      ))}
    </div>
  );
}
