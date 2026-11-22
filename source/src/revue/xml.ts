// Outils XML de l'archive : échappement des cellules, lecture d'attributs, contrôle de bonne forme (DOMParser manque sous Node, où tournent les essais).

/** Caractères interdits en XML 1.0 : contrôles hors tabulation et sauts de ligne, U+FFFE, U+FFFF, demi-paire de substitution isolée. */
const INTERDITS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;
const ENTITE = /&(lt|gt|amp|quot|apos|#\d+|#x[0-9A-Fa-f]+);/g;
const ENTITES: Record<string, string> = { lt: "<", gt: ">", amp: "&", quot: "\"", apos: "'" };

export const echapper = (texte: string): string => texte.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const desechapper = (texte: string): string => texte.replace(ENTITE, (_, e: string) => (e[0] === "#" ? String.fromCodePoint(e[1] === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENTITES[e]));

/** Texte d'une cellule : caractères interdits retirés ; un « _xHHHH_ » littéral est protégé, sinon Excel le lit comme un caractère codé. */
export const texteCellule = (texte: string): string => echapper(texte.replace(INTERDITS, "").replace(/_(?=x[0-9A-Fa-f]{4}_)/g, "_x005F_"));

/** Texte relu d'une cellule : entités XML, puis caractères codés « _xHHHH_ » d'Excel. */
export const texteRelu = (xml: string): string => desechapper(xml).replace(/_x([0-9A-Fa-f]{4})_/g, (_, h: string) => String.fromCharCode(parseInt(h, 16)));

/** Valeur d'un attribut dans une balise ou une suite d'attributs ; null s'il est absent. */
export function attribut(balise: string, nom: string): string | null {
  const m = new RegExp(`(?:^|\\s)${nom}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(balise);
  return m ? desechapper(m[1] ?? m[2]) : null;
}

const JETON = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<(\/?)([A-Za-z_][\w.:-]*)((?:\s+[A-Za-z_][\w.:-]*\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*(\/?)>|[^<]+/y;
const ESPERLUETTE = /&(?!(?:lt|gt|amp|quot|apos|#\d+|#x[0-9A-Fa-f]+);)/;

/** Lève une erreur si le texte n'est pas un XML bien formé : balises appariées, une racine, attributs uniques et entre guillemets, « & » échappés, aucun caractère interdit. */
export function verifierXml(texte: string, partie: string): void {
  const faute = (position: number, raison: string) => new Error(`Partie ${partie} mal formée, caractère ${position} : ${raison}. Rien n'a été écrit.`);
  const interdit = texte.search(INTERDITS);
  if (interdit >= 0) throw faute(interdit, `caractère interdit U+${texte.charCodeAt(interdit).toString(16).toUpperCase().padStart(4, "0")}`);
  const pile: string[] = [];
  let racines = 0;
  JETON.lastIndex = 0;
  while (JETON.lastIndex < texte.length) {
    const position = JETON.lastIndex;
    const m = JETON.exec(texte);
    if (!m) throw faute(position, `balise illisible « ${texte.slice(position, position + 40)} »`);
    const [brut, fermante, nom, attributs, vide] = m;
    if (!nom) {
      if (brut[0] === "<") continue;
      if (!pile.length && brut.trim()) throw faute(position, "texte hors de l'élément racine");
      if (ESPERLUETTE.test(brut)) throw faute(position, "« & » non échappé");
      continue;
    }
    if (fermante) {
      const ouverte = pile.pop();
      if (vide || ouverte !== nom) throw faute(position, `</${nom}> ne ferme pas ${ouverte ? `<${ouverte}>` : "d'élément ouvert"}`);
      continue;
    }
    if (!pile.length && racines++) throw faute(position, `second élément racine <${nom}>`);
    const vus = new Set<string>();
    for (const [, cle, valeur] of attributs.matchAll(/([^\s=]+)\s*=\s*("[^"]*"|'[^']*')/g)) {
      if (vus.has(cle)) throw faute(position, `attribut ${cle} en double dans <${nom}>`);
      if (ESPERLUETTE.test(valeur)) throw faute(position, `« & » non échappé dans l'attribut ${cle} de <${nom}>`);
      vus.add(cle);
    }
    if (!vide) pile.push(nom);
  }
  if (pile.length) throw faute(texte.length, `<${pile[pile.length - 1]}> non fermé`);
  if (!racines) throw faute(0, "aucun élément racine");
}
