// Styles de l'onglet lisible dans `styles.xml` : une police grise ajoutée en fin de `fonts`, quatre formats en fin de `cellXfs` ; indices existants inchangés, rien n'est ajouté deux fois.
import type { Styles } from "./onglets";
import { attribut } from "./xml";

/** Police de la Réf. : petite et grise, sur le nom de la police par défaut du classeur. */
const GRIS = "FF808080";
const TAILLE = "9";

/** Formats voulus : écart en valeur (format intégré 4, `#,##0.00`), écart en % (format intégré 10, `0.00%`), commentaire renvoyé à la ligne et aligné en haut, Réf. en police grise. */
const VOULUS: { cle: keyof Styles; format: string; alignement: boolean; gris: boolean }[] = [{ cle: "valeur", format: "4", alignement: false, gris: false }, { cle: "relatif", format: "10", alignement: false, gris: false }, { cle: "commentaire", format: "0", alignement: true, gris: false }, { cle: "ref", format: "0", alignement: false, gris: true }];

const xfDe = (format: string, alignement: boolean, police: number) => `<xf numFmtId="${format}" fontId="${police}" fillId="0" borderId="0" xfId="0"${format !== "0" ? " applyNumberFormat=\"1\"" : ""}${police ? " applyFont=\"1\"" : ""}${alignement ? " applyAlignment=\"1\"><alignment vertical=\"top\" wrapText=\"1\"/></xf>" : "/>"}`;

/** Un style existant convient s'il a ce format, cette police, les fond et bordure par défaut, et l'alignement voulu ou aucun. */
function convient(xf: string, format: string, alignement: boolean, police: number): boolean {
  const balise = /^<xf\b[^>]*>/.exec(xf)?.[0] ?? "";
  const defaut = ["fillId", "borderId", "xfId"].every((a) => (attribut(balise, a) ?? "0") === "0") && (attribut(balise, "fontId") ?? "0") === String(police);
  const aligne = /<alignment\b[^>]*>/.exec(xf)?.[0];
  const bonAlignement = alignement ? aligne !== undefined && attribut(aligne, "vertical") === "top" && ["1", "true"].includes(attribut(aligne, "wrapText") ?? "") && !/horizontal|indent|textRotation|shrinkToFit/.test(aligne) : aligne === undefined;
  return (attribut(balise, "numFmtId") ?? "0") === format && defaut && bonAlignement && !/<protection\b/.test(xf);
}

/** Bloc `<nom …>…</nom>` : ses éléments et le texte du bloc avec des éléments ajoutés en fin et `count` mis à jour. */
function liste(xml: string, nom: string, element: string, partie: string) {
  const bloc = new RegExp(`<${nom}\\b[^>]*>([\\s\\S]*?)</${nom}>`).exec(xml);
  if (!bloc) throw new Error(`Partie ${partie} : liste ${nom} introuvable.`);
  const elements = [...bloc[1].matchAll(new RegExp(`<${element}\\b[^>]*?(?:/>|>[\\s\\S]*?</${element}>)`, "g"))].map(([x]) => x);
  const completer = (texte: string, ajouts: string[]) => {
    const debut = texte.indexOf(bloc[0]);
    const ouverture = bloc[0].slice(0, bloc[0].indexOf(">") + 1);
    const neuve = /\scount="\d+"/.test(ouverture) ? ouverture.replace(/\scount="\d+"/, ` count="${elements.length + ajouts.length}"`) : ouverture;
    const fin = debut + bloc[0].length - `</${nom}>`.length;
    return texte.slice(0, debut) + neuve + texte.slice(debut + ouverture.length, fin) + ajouts.join("") + texte.slice(fin);
  };
  return { elements, completer };
}

/** Indices des quatre styles, et `styles.xml` complété de ce qui manque (null s'il n'y a rien à ajouter). */
export function stylesRevue(xml: string, partie: string): { styles: Styles; texte: string | null } {
  const polices = liste(xml, "fonts", "font", partie);
  const grise = polices.elements.findIndex((f) => attribut(/<color\b[^>]*>/.exec(f)?.[0] ?? "", "rgb") === GRIS && attribut(/<sz\b[^>]*>/.exec(f)?.[0] ?? "", "val") === TAILLE);
  const nom = attribut(/<name\b[^>]*>/.exec(polices.elements[0] ?? "")?.[0] ?? "", "val");
  const police = grise >= 0 ? grise : polices.elements.length;
  let texte = grise >= 0 ? xml : polices.completer(xml, [`<font><sz val="${TAILLE}"/><color rgb="${GRIS}"/>${nom ? `<name val="${nom}"/>` : ""}</font>`]);
  const formats = liste(texte, "cellXfs", "xf", partie);
  const ajouts: string[] = [];
  const styles: Styles = { valeur: 0, relatif: 0, commentaire: 0, ref: 0 };
  for (const v of VOULUS) {
    const p = v.gris ? police : 0;
    const i = formats.elements.findIndex((xf) => convient(xf, v.format, v.alignement, p));
    styles[v.cle] = i >= 0 ? i : formats.elements.length + ajouts.push(xfDe(v.format, v.alignement, p)) - 1;
  }
  if (ajouts.length) texte = formats.completer(texte, ajouts);
  return { styles, texte: texte === xml ? null : texte };
}
