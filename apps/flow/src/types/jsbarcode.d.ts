declare module 'jsbarcode' {
  interface BarcodeTarget {
    encodings?: Array<{ data: string }>
  }

  export default function JsBarcode(
    target: BarcodeTarget,
    value: string,
    options: { format: 'CODE128'; displayValue: false }
  ): BarcodeTarget
}
