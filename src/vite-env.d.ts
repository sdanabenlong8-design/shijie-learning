/// <reference types="vite/client" />

declare module 'tesseract.js/dist/tesseract.esm.min.js' {
  const Tesseract: {
    createWorker: (langs: string, oem?: number, options?: Record<string, unknown>) => Promise<{
      recognize: (image: unknown, opts?: Record<string, unknown>, output?: Record<string, unknown>) => Promise<{ data: Record<string, unknown> }>
      terminate: () => Promise<unknown>
    }>
  }
  export default Tesseract
}
