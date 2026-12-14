import { TopBar } from '../layout/TopBar'
import { PageContainer } from '../layout/PageContainer'
import { BrandMark } from '../ui/BrandMark'
import { ROUTES } from '../../lib/constants'

interface Section {
  title: string
  body: string[]
}

const SECTIONS: Section[] = [
  {
    title: '这个产品是什么',
    body: [
      '「旧时光」是一个网页工具，帮你把照片、视频、录音和文字整理成一本可以翻阅、聆听、分享和打印的纪念册。',
      '不需要注册，打开就能用。',
    ],
  },
  {
    title: '你的内容归你',
    body: [
      '你上传的照片、视频、录音和写下的文字，版权归你或原权利人所有。',
      '我们只在你使用产品期间保存这些内容，用来生成和展示你的纪念册，不做其他用途。',
    ],
  },
  {
    title: '使用前请确认',
    body: [
      '请确认你有权使用上传的照片、视频和录音。如果内容涉及他人肖像或隐私，请先征得对方同意。',
      '分享链接可以让任何人翻阅这一本纪念册，请只分享给你信任的人。',
    ],
  },
  {
    title: '数量和大小限制',
    body: [
      '每本纪念册最多 12 张照片和 10 个视频。',
      '单个文件有大小上限，超出时页面会提示，请压缩或换一张再试。',
    ],
  },
  {
    title: '数据可能丢失的情况',
    body: [
      '匿名编号只存在你的浏览器里。清除浏览器数据、使用无痕模式或更换设备后，原先的纪念册将无法再访问。',
      '删除超过 30 天的纪念册会被彻底删除，无法恢复。',
      '我们建议定期把重要的纪念册打印成册或导出 PDF 留底。',
    ],
  },
  {
    title: '服务可能中断',
    body: [
      '产品按「现状」提供。我们会尽力保持可用，但不保证服务不会中断，也不保证内容永不丢失。',
      '遇到问题时，请先尝试刷新页面或稍后再试。',
    ],
  },
  {
    title: '关于这份条款',
    body: [
      '这份条款描述的是产品当前的实际做法。如果做法发生变化，我们会同步更新这一页。',
    ],
  },
]

export function TermsPage({ onNavigate }: { onNavigate: (route: string) => void }) {
  return (
    <PageContainer>
      <TopBar title="使用条款" brand onBack={() => onNavigate(ROUTES.HOME)} />

      <article className="mx-auto w-full max-w-[760px] px-5 pb-20 pt-8 sm:px-10 sm:pt-14">
        <header className="border-b border-line pb-8">
          <BrandMark size="sm" />
          <h1 className="mt-5 font-serif text-4xl font-medium leading-tight text-ink sm:text-5xl">使用条款</h1>
          <p className="mt-4 text-lg leading-relaxed text-ink-soft">
            用几句话说明你能做什么、需要注意什么。
          </p>
        </header>

        <div className="mt-10 space-y-10">
          {SECTIONS.map((section) => (
            <section key={section.title}>
              <h2 className="font-serif text-2xl font-medium text-ink">{section.title}</h2>
              <div className="mt-3 space-y-3">
                {section.body.map((paragraph) => (
                  <p key={paragraph} className="text-[17px] leading-[1.9] text-ink-soft">
                    {paragraph}
                  </p>
                ))}
              </div>
            </section>
          ))}
        </div>
      </article>
    </PageContainer>
  )
}
