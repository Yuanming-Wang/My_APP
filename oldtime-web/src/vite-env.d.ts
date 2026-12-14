/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 后端形态：server = 本地 Express，sites = Qoder Sites Edge Function */
  readonly VITE_BACKEND?: 'server' | 'sites'
  /** API 基址，默认按 VITE_BACKEND 推导 */
  readonly VITE_API_BASE?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
