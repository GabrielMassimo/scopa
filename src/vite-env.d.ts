/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />
interface ImportMetaEnv {
  /** Adresse des Servers für das Spiel zu zweit, leer = gibt es nicht */
  readonly VITE_SERVER?: string
}
