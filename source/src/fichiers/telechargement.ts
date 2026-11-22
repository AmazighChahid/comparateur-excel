// Fichier remis à l'utilisateur par le téléchargement du navigateur : le nom proposé est gardé.

export function telecharger(nom: string, contenu: Uint8Array | string, type: string): void {
  const url = URL.createObjectURL(new Blob([typeof contenu === "string" ? contenu : new Uint8Array(contenu)], { type }));
  const lien = Object.assign(document.createElement("a"), { href: url, download: nom });
  document.body.appendChild(lien);
  lien.click();
  lien.remove();
  // Révoquée tout de suite, l'URL ne serait plus lisible quand le téléchargement démarre.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
