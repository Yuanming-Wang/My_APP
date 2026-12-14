import { APP_SLOGAN } from '../../lib/constants'
import { BrandMark } from '../ui/BrandMark'

export function SiteFooter() {
  return (
    <footer className="mx-auto max-w-[1200px] px-5 pb-14 sm:px-10">
      <div className="flex flex-col gap-6 border-t border-line pt-10 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <BrandMark size="sm" />
          <p className="mt-3 text-[16px] text-ink-soft">{APP_SLOGAN}。</p>
        </div>
        <div className="text-[15px] leading-relaxed text-ink-muted sm:text-right">
          <p>照片和录音只用来制作你自己的纪念册，不做别的用途。</p>
          <p className="mt-1">© 2026 旧时光</p>
        </div>
      </div>
    </footer>
  )
}
