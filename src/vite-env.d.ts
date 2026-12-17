/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_LINEAR_CLIENT_ID?: string
}

// Ambient type declaration for html-to-image since the sandbox can't pull types.
// Real types ship with the package once you run `npm install`.
declare module 'html-to-image' {
  export function toBlob(
    node: HTMLElement,
    opts?: {
      pixelRatio?: number
      cacheBust?: boolean
      backgroundColor?: string | null
    },
  ): Promise<Blob | null>
  export function toPng(node: HTMLElement, opts?: Record<string, unknown>): Promise<string>
  export function toCanvas(node: HTMLElement, opts?: Record<string, unknown>): Promise<HTMLCanvasElement>
}
