import qrcode from 'qrcode-generator'

export function generateQrMatrix(text: string): boolean[][] {
  if (!text) return []
  const qr = qrcode(0, 'M')
  qr.addData(text)
  qr.make()
  const size = qr.getModuleCount()
  return Array.from({ length: size }, (_, row) =>
    Array.from({ length: size }, (_, col) => qr.isDark(row, col))
  )
}
