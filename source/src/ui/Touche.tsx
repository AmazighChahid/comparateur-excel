// Touche de clavier : un raccourci écrit « Ctrl+K » s'affiche en touches séparées.
import { morceauxRaccourci } from "./raccourci";

export function Touche({ raccourci, discret = false }: { raccourci: string; discret?: boolean }) {
  return (
    <span className={`touches${discret ? " discret" : ""}`}>
      <span className="lecteur">{raccourci}</span>
      {morceauxRaccourci(raccourci).map((morceau, i) => <kbd key={i} className="touche" aria-hidden="true">{morceau}</kbd>)}
    </span>
  );
}
