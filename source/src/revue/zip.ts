// Archive ZIP du classeur : répertoire central lu, parties décompressées à la demande, réécriture qui copie telles quelles les entrées inchangées et ne compresse que les parties neuves ou modifiées.
import { deflateSync, Inflate, inflateSync, strFromU8, strToU8 } from "fflate";

/** Entrée du répertoire central ; `central` : son enregistrement brut, `local` : position de son en-tête local. */
export interface Entree { nom: string; methode: number; compresse: number; brut: number; local: number; central: Uint8Array }
export interface Archive { octets: Uint8Array; entrees: Entree[]; repertoire: number }

const u16 = (o: Uint8Array, i: number) => o[i] | (o[i + 1] << 8);
const u32 = (o: Uint8Array, i: number) => (o[i] | (o[i + 1] << 8) | (o[i + 2] << 16) | (o[i + 3] << 24)) >>> 0;
const ILLISIBLE = "Le fichier n'est pas un classeur Excel lisible : archive ZIP attendue (un classeur protégé par mot de passe est chiffré et ne se lit pas)";
const ZIP64 = "Classeur au format ZIP64 (plus de 4 Go ou de 65 535 parties) : la revue ne peut pas y être écrite.";

export function lireArchive(octets: Uint8Array): Archive {
  let fin = -1;
  for (let i = octets.length - 22; i >= Math.max(0, octets.length - 65557) && fin < 0; i--) if (u32(octets, i) === 0x06054b50) fin = i;
  if (fin < 0) throw new Error(`${ILLISIBLE}.`);
  const nombre = u16(octets, fin + 10);
  const repertoire = u32(octets, fin + 16);
  if ((fin >= 20 && u32(octets, fin - 20) === 0x07064b50) || nombre === 0xffff || repertoire === 0xffffffff) throw new Error(ZIP64);
  const entrees: Entree[] = [];
  for (let i = repertoire, k = 0; k < nombre; k++) {
    if (u32(octets, i) !== 0x02014b50) throw new Error(`${ILLISIBLE} : répertoire central abîmé.`);
    const [drapeaux, longueurNom] = [u16(octets, i + 8), u16(octets, i + 28)];
    const longueur = 46 + longueurNom + u16(octets, i + 30) + u16(octets, i + 32);
    const nom = strFromU8(octets.subarray(i + 46, i + 46 + longueurNom), !(drapeaux & 0x800));
    if (drapeaux & 1) throw new Error(`Partie ${nom} chiffrée : le classeur ne se lit pas sans son mot de passe.`);
    const entree = { nom, methode: u16(octets, i + 10), compresse: u32(octets, i + 20), brut: u32(octets, i + 24), local: u32(octets, i + 42), central: octets.subarray(i, i + longueur) };
    if (entree.compresse === 0xffffffff || entree.brut === 0xffffffff || entree.local === 0xffffffff) throw new Error(ZIP64);
    entrees.push(entree);
    i += longueur;
  }
  return { octets, entrees, repertoire };
}

/** Données compressées de l'entrée, telles qu'elles sont dans l'archive. */
export function donnees(a: Archive, e: Entree): Uint8Array {
  if (u32(a.octets, e.local) !== 0x04034b50) throw new Error(`Partie ${e.nom} : en-tête local introuvable, archive abîmée.`);
  const debut = e.local + 30 + u16(a.octets, e.local + 26) + u16(a.octets, e.local + 28);
  return a.octets.subarray(debut, debut + e.compresse);
}

export function contenu(a: Archive, e: Entree): Uint8Array {
  if (e.methode === 0) return donnees(a, e);
  if (e.methode === 8) return inflateSync(donnees(a, e), { out: new Uint8Array(e.brut) });
  throw new Error(`Partie ${e.nom} : compression ${e.methode} non prise en charge.`);
}

/** Début décompressé d'une partie, prolongé par tranches jusqu'à ce que `assez` le juge suffisant : une grande feuille n'est pas décompressée pour lire sa première ligne. */
export function debut(a: Archive, e: Entree, assez: (texte: string) => boolean): string {
  if (e.methode !== 8) return strFromU8(contenu(a, e));
  const morceaux: Uint8Array[] = [];
  const flux = new Inflate((morceau) => {
    morceaux.push(morceau);
  });
  const brut = donnees(a, e);
  let texte = "";
  for (let i = 0; i < brut.length && !assez(texte); i += 16384) {
    flux.push(brut.subarray(i, i + 16384), i + 16384 >= brut.length);
    texte = new TextDecoder().decode(concat(morceaux));
  }
  return texte;
}

function concat(morceaux: Uint8Array[]): Uint8Array {
  const tout = new Uint8Array(morceaux.reduce((n, m) => n + m.length, 0));
  let position = 0;
  for (const m of morceaux) {
    tout.set(m, position);
    position += m.length;
  }
  return tout;
}

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(d: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of d) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Champs binaires en petit-boutiste : [valeur, octets]. */
function champs(valeurs: [number, 2 | 4][]): Uint8Array {
  const t = new Uint8Array(valeurs.reduce((n, [, o]) => n + o, 0));
  const v = new DataView(t.buffer);
  let i = 0;
  for (const [x, o] of valeurs) {
    if (o === 2) v.setUint16(i, x, true);
    else v.setUint32(i, x, true);
    i += o;
  }
  return t;
}

/** En-tête local avec ses données, et enregistrement central (position à poser), d'une partie compressée. */
function compresser(nom: string, d: Uint8Array): [Uint8Array, Uint8Array] {
  const [z, n, crc, maintenant] = [deflateSync(d), strToU8(nom), crc32(d), new Date()];
  const heure = (maintenant.getHours() << 11) | (maintenant.getMinutes() << 5) | (maintenant.getSeconds() >> 1);
  const jour = ((maintenant.getFullYear() - 1980) << 9) | ((maintenant.getMonth() + 1) << 5) | maintenant.getDate();
  const drapeaux = n.some((o) => o > 127) ? 0x800 : 0;
  const commun: [number, 2 | 4][] = [[drapeaux, 2], [8, 2], [heure, 2], [jour, 2], [crc, 4], [z.length, 4], [d.length, 4], [n.length, 2], [0, 2]];
  return [concat([champs([[0x04034b50, 4], [20, 2], ...commun]), n, z]), concat([champs([[0x02014b50, 4], [20, 2], [20, 2], ...commun, [0, 2], [0, 2], [0, 2], [0, 4], [0, 4]]), n])];
}

/** Archive réécrite dans l'ordre du répertoire central : entrées inchangées copiées octet pour octet (en-tête local, données compressées, descripteur), `remplacees` (nom exact → contenu, null = retirée) compressées à leur place, `ajoutees` à la fin. */
export function ecrireArchive(a: Archive, remplacees: Map<string, Uint8Array | null>, ajoutees: [string, Uint8Array][]): Uint8Array {
  const positions = [...a.entrees.map((e) => e.local), a.repertoire].sort((x, y) => x - y);
  const finDe = (local: number) => positions[positions.indexOf(local) + 1];
  const [locaux, centraux]: [Uint8Array[], Uint8Array[]] = [[], []];
  let position = 0;
  const poser = ([local, central]: [Uint8Array, Uint8Array]) => {
    const c = central.slice();
    new DataView(c.buffer).setUint32(42, position, true);
    locaux.push(local);
    centraux.push(c);
    position += local.length;
  };
  for (const e of a.entrees) {
    const neuf = remplacees.get(e.nom);
    if (neuf === undefined) poser([a.octets.subarray(e.local, finDe(e.local)), e.central]);
    else if (neuf !== null) poser(compresser(e.nom, neuf));
  }
  for (const [nom, d] of ajoutees) poser(compresser(nom, d));
  const repertoire = concat(centraux);
  if (centraux.length > 0xfffe || position + repertoire.length > 0xfffffffe) throw new Error(ZIP64);
  return concat([...locaux, repertoire, champs([[0x06054b50, 4], [0, 2], [0, 2], [centraux.length, 2], [centraux.length, 2], [repertoire.length, 4], [position, 4], [0, 2]])]);
}
