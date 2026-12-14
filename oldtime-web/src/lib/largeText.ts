const KEY = 'oldtime-large-text'

/** 大字偏好：整站生效（首页、制作、阅读器一起放大），不只阅读器。 */
export function isLargeText(): boolean {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

export function applyLargeText(on: boolean): void {
  document.documentElement.classList.toggle('large-text', on)
}

/** 写入偏好并立刻生效。隐私模式下写入失败：仅本次有效。 */
export function saveLargeText(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? '1' : '0')
  } catch {
    /* 隐私模式写入失败时仅本次生效 */
  }
  applyLargeText(on)
}
