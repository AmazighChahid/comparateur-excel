// Widgets libres : texte modifié sur place, forme (rectangle, ellipse, trait, flèche), image déposée, collée ou choisie.
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Bouton, Icone, varCouleur } from "../../ui";
import { reduireImage } from "../image";
import type { Plat, ReglagesForme, ReglagesImage, ReglagesTexte } from "../modele";

const ALIGNEMENTS = { gauche: "left", centre: "center", droite: "right" } as const;

/** Style d'un texte : taille, graisse, alignement, couleur du thème. */
const styleTexte = (r: ReglagesTexte): CSSProperties => ({ fontSize: r.taille, fontWeight: r.graisse === "forte" ? 650 : 400, textAlign: ALIGNEMENTS[r.alignement], color: varCouleur(r.couleur) });

/** Texte ; en modification, une zone de saisie au même style : Échap annule, Ctrl+Entrée ou un clic ailleurs valide. */
export function Texte({ r, edition, onApercu, onValider }: { r: ReglagesTexte; edition: boolean; onApercu: (texte: string) => void; onValider: (texte: string | null) => void }) {
  const zone = useRef<HTMLTextAreaElement>(null);
  const [saisie, setSaisie] = useState(r.texte);
  // Échap puis la perte du focus valideraient deux fois : seule la première fin compte.
  const fini = useRef(false);
  const finir = (texte: string | null) => {
    if (fini.current) return;
    fini.current = true;
    onValider(texte);
  };
  useEffect(() => {
    if (!edition) return;
    fini.current = false;
    setSaisie(r.texte);
    zone.current?.focus();
    zone.current?.select();
  }, [edition]);
  if (!edition) return <div className="sy-texte" style={styleTexte(r)}>{r.texte || <span className="sy-texte-vide">Double-cliquez pour écrire</span>}</div>;
  return (
    <textarea
      ref={zone} className="sy-texte sy-texte-saisie sy-sans-glisse" style={styleTexte(r)} value={saisie} aria-label="Texte du widget" spellCheck
      onChange={(e) => { setSaisie(e.target.value); onApercu(e.target.value); }}
      onBlur={() => finir(saisie)}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape") finir(null);
        if (e.key === "Enter" && e.ctrlKey) finir(saisie);
      }}
    />
  );
}

const marqueur = (id: string) => `url(#${id})`;

/** Taille d'un élément, suivie pendant un redimensionnement. */
function useTaille(depart: { largeur: number; hauteur: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [taille, setTaille] = useState(depart);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observateur = new ResizeObserver(() => setTaille({ largeur: element.clientWidth, hauteur: element.clientHeight }));
    observateur.observe(element);
    return () => observateur.disconnect();
  }, []);
  return [ref, taille] as const;
}

/** Forme tracée au trait ; un trait ou une flèche suit la plus grande dimension du cadre. */
export function Forme({ r, id, depart }: { r: ReglagesForme; id: string; depart: { largeur: number; hauteur: number } }) {
  const [ref, { largeur, hauteur }] = useTaille(depart);
  const couleur = varCouleur(r.couleur), e = r.epaisseur;
  const fond = r.remplie ? `color-mix(in srgb, ${couleur} 16%, transparent)` : "none";
  const horizontal = largeur >= hauteur;
  const [x1, y1, x2, y2] = horizontal ? [e, hauteur / 2, largeur - e, hauteur / 2] : [largeur / 2, e, largeur / 2, hauteur - e];
  return (
    <div ref={ref} className="sy-forme">
      <svg width={largeur} height={hauteur} viewBox={`0 0 ${largeur} ${hauteur}`} role="img" aria-label={r.forme}>
        {r.forme === "fleche" && (
          <defs>
            <marker id={`fleche-${id}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
              <path d="M0 0L10 5L0 10Z" fill={couleur} />
            </marker>
          </defs>
        )}
        {r.forme === "rectangle" && <rect x={e / 2} y={e / 2} width={Math.max(0, largeur - e)} height={Math.max(0, hauteur - e)} rx={8} fill={fond} stroke={couleur} strokeWidth={e} />}
        {r.forme === "ellipse" && <ellipse cx={largeur / 2} cy={hauteur / 2} rx={Math.max(0, (largeur - e) / 2)} ry={Math.max(0, (hauteur - e) / 2)} fill={fond} stroke={couleur} strokeWidth={e} />}
        {(r.forme === "trait" || r.forme === "fleche") && <line x1={x1} y1={y1} x2={r.forme === "fleche" && horizontal ? x2 - e * 2 : x2} y2={r.forme === "fleche" && !horizontal ? y2 - e * 2 : y2} stroke={couleur} strokeWidth={e} strokeLinecap="round" markerEnd={r.forme === "fleche" ? marqueur(`fleche-${id}`) : undefined} />}
      </svg>
    </div>
  );
}

/** Image ; sans image, de quoi en choisir une (la déposer ou la coller marche aussi). Un refus s'affiche dans le widget. */
export function WidgetImage({ r, lecture, onRegler }: { r: ReglagesImage; lecture: boolean; onRegler: (reglages: Plat) => void }) {
  const champ = useRef<HTMLInputElement>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [lecteur, setLecteur] = useState(false);
  if (r.donnees) return <img className="sy-image" src={r.donnees} alt={r.description} draggable={false} style={{ objectFit: r.ajustement === "couvrir" ? "cover" : "contain" }} />;
  const choisir = async (fichier: File) => {
    setErreur(null);
    setLecteur(true);
    try {
      const image = await reduireImage(fichier, fichier.name);
      onRegler({ donnees: image.donnees, description: r.description || fichier.name.replace(/\.[^.]+$/, "") });
    } catch (raison) {
      setErreur(raison instanceof Error ? raison.message : String(raison));
    } finally {
      setLecteur(false);
    }
  };
  return (
    <div className="sy-w sy-image-vide" data-essai="image-vide">
      <Icone nom="image" taille={28} />
      {lecture ? <p>Aucune image</p> : (
        <>
          <p>Déposez une image ici ou collez-la</p>
          <Bouton taille="petit" icone="televerser" className="sy-sans-glisse" etat={lecteur ? "chargement" : "repos"} onClick={() => champ.current?.click()}>Choisir une image</Bouton>
          <input ref={champ} type="file" accept="image/*" hidden data-essai="choisir-image" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void choisir(f); }} />
          {erreur && <p className="sy-image-erreur" role="alert">{erreur}</p>}
        </>
      )}
    </div>
  );
}
