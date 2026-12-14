import { APP_SLOGAN, ROUTES } from '../../lib/constants'
import { BrandMark } from '../ui/BrandMark'

export function SiteFooter({ onNavigate }: { onNavigate?: (route: string) => void }) {
  return (
    <footer className="mx-auto max-w-[1200px] px-5 pb-14 sm:px-10">
      <div className="flex flex-col gap-6 border-t border-line pt-10 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <BrandMark size="sm" />
          <p className="mt-3 text-[16px] text-ink-soft">{APP_SLOGAN}。</p>
        </div>
        <div className="text-[15px] leading-relaxed text-ink-muted sm:text-right">
          <p>照片和录音只用来制作你自己的纪念册，不做别的用途。</p>
          {onNavigate ? (
            <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1 sm:justify-end">
              <button type="button" onClick={() => onNavigate(ROUTES.PRIVACY)} className="min-h-11 underline underline-offset-4 transition-colors hover:text-ink">
                隐私说明
              </button>
              <button type="button" onClick={() => onNavigate(ROUTES.TERMS)} className="min-h-11 underline underline-offset-4 transition-colors hover:text-ink">
                使用条款
              </button>
            </p>
          ) : null}
          <p className="mt-1">© 2026 旧时光</p>
        </div>
      </div>
    </footer>
  )
}
