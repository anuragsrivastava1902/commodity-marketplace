/// <reference types="vite/client" />

// The settings we read from frontend/.env (every name must start with VITE_).
// These values are PUBLIC: anyone can read them in the browser. Never put secrets here.
interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
