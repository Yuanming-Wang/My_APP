import { useMemo } from 'react'
import { generateQrMatrix } from '../../lib/qrcode'

/**
 * 分享二维码：纯 SVG，不依赖图片。
 * 家人用手机相机或微信扫一扫就能打开——老人不会复制链接时，这是最直接的「送出去」方式。
 */
export function ShareQr({ url, label = '分享二维码', className = 'h-48 w-48' }: { url: string; label?: string; className?: string }) {
  const matrix = useMemo(() => generateQrMatrix(url), [url])
  if (matrix.length === 0) return null
  const size = matrix.length + 8
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className={className} shapeRendering="crispEdges" role="img" aria-label={label}>
      <rect width={size} height={size} fill="#fff" />
      <path d={matrix.flatMap((row, y) => row.flatMap((dark, x) => (dark ? `M${x + 4},${y + 4}h1v1h-1z` : []))).join('')} fill="#26251f" />
    </svg>
  )
}
