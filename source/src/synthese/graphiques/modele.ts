// Données reçues par les graphiques, prêtes à tracer : ils ne connaissent rien du métier.

/** Lecture d'un écart : favorable en vert, défavorable en rouge, neutre en bleu-gris. */
export type Ton = "favorable" | "defavorable" | "neutre";
export interface Serie { nom: string }
/** Une catégorie et sa valeur pour chaque série, dans l'ordre des séries ; null : pas de valeur. */
export interface Categorie { libelle: string; valeurs: (number | null)[] }

export const couleurTon: Record<Ton, string> = { favorable: "var(--favorable)", defavorable: "var(--defavorable)", neutre: "var(--neutre)" };
export const nomTon: Record<Ton, string> = { favorable: "Favorable", defavorable: "Défavorable", neutre: "Neutre" };

/** Valeur signée : le signe plus s'ajoute devant un écart positif que le format n'a pas signé. */
export function signer(format: (n: number) => string): (n: number) => string {
  return (n) => {
    const texte = format(n);
    return n > 0 && !texte.startsWith("+") ? "+" + texte : texte;
  };
}
