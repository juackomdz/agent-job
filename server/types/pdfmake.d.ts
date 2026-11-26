declare module 'pdfmake' {
  export interface PdfMakeDocument {
    getBuffer(): Promise<Buffer>;
    getBase64(): Promise<string>;
    write(filename: string): Promise<void>;
  }

  export interface PdfMakeInstance {
    addFonts(fonts: Record<string, Record<string, string | Buffer>>): void;
    setUrlAccessPolicy(policy: (url: string) => boolean): void;
    setLocalAccessPolicy(policy: (path: string) => boolean): void;
    createPdf(docDefinition: unknown, options?: unknown): PdfMakeDocument;
  }

  const pdfmake: PdfMakeInstance;
  export default pdfmake;
}
