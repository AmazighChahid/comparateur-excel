// Le banc monté est choisi à la construction : vite.banc.config.ts pointe « @banc » sur src/<dossier>/banc.tsx.
declare module "@banc" {
  const Banc: import("react").ComponentType;
  export default Banc;
}
