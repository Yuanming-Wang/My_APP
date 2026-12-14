/* ═══════════════════════════════════════════════════════════════
   浏览器端图片处理 — 压缩主图、生成封面缩略图
   Sites 的 Edge 运行时没有 Sharp，缩略图必须在浏览器里做好再上传
   ═══════════════════════════════════════════════════════════════ */

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const source = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(source)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(source)
      reject(new Error('图片加载失败'))
    }
    img.src = source
  })
}

function toJpeg(canvas: HTMLCanvasElement, quality: number, name: string): Promise<File> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('图片压缩失败'))
          return
        }
        resolve(new File([blob], name, { type: 'image/jpeg' }))
      },
      'image/jpeg',
      quality,
    )
  })
}

/** 等比压缩：最长边不超过 maxDimension，输出 JPEG */
export async function compressImage(file: File, maxDimension = 1200, quality = 0.8): Promise<File> {
  const img = await loadImage(file)
  const { naturalWidth: width, naturalHeight: height } = img
  const scale = Math.min(1, maxDimension / Math.max(width, height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width * scale))
  canvas.height = Math.max(1, Math.round(height * scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('图片压缩失败')
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  return toJpeg(canvas, quality, file.name)
}

/** 居中裁切缩略图：用于书架封面与列表，输出 JPEG */
export async function createThumbnail(file: File, size = 400, quality = 0.75): Promise<File> {
  const img = await loadImage(file)
  const { naturalWidth: width, naturalHeight: height } = img
  const side = Math.min(width, height)
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('缩略图生成失败')
  ctx.drawImage(img, (width - side) / 2, (height - side) / 2, side, side, 0, 0, size, size)
  const name = file.name.replace(/\.[^.]+$/, '') || 'photo'
  return toJpeg(canvas, quality, `${name}-thumb.jpg`)
}
