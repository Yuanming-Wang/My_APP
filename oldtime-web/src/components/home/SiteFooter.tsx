import { Download } from 'lucide-react'
import { APP_NAME, APP_SLOGAN, ROUTES } from '../../lib/constants'
import { useInstallPrompt } from '../../hooks/useInstallPrompt'
import { BrandMark } from '../ui/BrandMark'

/**
 * 页脚用深色收尾：和首屏首尾呼应，整页是「暗 → 亮 → 暗」的完整节奏。
 * 底色是比墨色浅一档的暖深色（stage），不是纯墨色——大面积铺开时墨色太闷。
 */
export function SiteFooter({ onNavigate }: { onNavigate?: (route: string) => void }) {
  const install = useInstallPrompt()
  return (
    <footer className="grain grain-dark bg-stage text-paper">
      <div className="mx-auto max-w-[1280px] px-5 py-16 sm:px-10 sm:py-20">
        <div className="flex flex-col gap-8 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <BrandMark size="sm" inverse />
            <p className="mt-4 max-w-sm text-[16px] leading-relaxed text-paper/70">{APP_SLOGAN}。</p>
          </div>
          <div className="text-[15px] leading-relaxed text-paper/65 sm:text-right">
            <p>照片和录音只用来制作你自己的纪念册，不做别的用途。</p>
            {onNavigate ? (
              <p className="mt-2 flex flex-wrap gap-x-6 gap-y-1 sm:justify-end">
                <button type="button" onClick={() => onNavigate(ROUTES.PRIVACY)} className="min-h-11 underline underline-offset-4 transition-colors hover:text-paper">
                  隐私说明
                </button>
                <button type="button" onClick={() => onNavigate(ROUTES.TERMS)} className="min-h-11 underline underline-offset-4 transition-colors hover:text-paper">
                  使用条款
                </button>
              </p>
            ) : null}
            <p className="mt-1">
              © 2026 {APP_NAME}
              {install.available && (
                <button type="button" onClick={() => void install.install()} className="ml-5 inline-flex min-h-11 items-center gap-1.5 underline underline-offset-4 transition-colors hover:text-paper">
                  <Download size={16} aria-hidden="true" />
                  安装到桌面
                </button>
              )}
            </p>
          </div>
        </div>
      </div>
    </footer>
  )
}
