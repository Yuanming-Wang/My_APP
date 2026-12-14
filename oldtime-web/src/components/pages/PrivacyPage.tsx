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
    title: '我们保存什么',
    body: [
      '你上传的照片、视频和录音，以及你写下的文字和纪念册主人的名字。',
      '一个随机生成的匿名编号，用来把你的纪念册和别人的区分开。这个编号存在你的浏览器里，不包含你的姓名、手机号或任何联系方式。',
    ],
  },
  {
    title: '我们不保存什么',
    body: [
      '我们不要求注册，不收集手机号、邮箱、身份证号或位置。',
      '我们没有接入任何第三方统计、广告或追踪脚本，也不会把你上传的内容交给第三方。',
      '我们不使用人工智能分析你的照片或录音，纪念册的文字由你写的内容整理而成。',
    ],
  },
  {
    title: '你的内容用在哪里',
    body: [
      '只用来制作和展示你自己的纪念册，以及你主动生成分享链接的那一本。',
      '没有分享链接的纪念册，只有你自己的浏览器能打开。',
    ],
  },
  {
    title: '分享链接',
    body: [
      '分享链接是一串随机字符，无法从链接猜出其他纪念册。',
      '拿到链接的人都能翻阅这一本纪念册，包括其中的照片和录音。请只把链接发给你信任的家人和朋友。',
      '删除这本纪念册后，链接会随之失效；30 天内从回收站恢复，链接会重新可用。',
    ],
  },
  {
    title: '保存多久',
    body: [
      '纪念册会一直保存，直到你删除它。',
      '删除后的纪念册会先进入回收站，30 天内可以恢复；超过 30 天会被彻底删除，照片和录音文件一并清除，无法找回。',
      '家人协作的草稿在 7 天后自动过期，过期后不能再编辑。',
    ],
  },
  {
    title: '怎么删除',
    body: [
      '在「我的书架」里删除纪念册，30 天内可以在回收站恢复。',
      '清空浏览器数据或更换设备后，你将无法再访问原先的纪念册，因为匿名编号只存在原来的浏览器里。',
    ],
  },
  {
    title: '关于这份说明',
    body: [
      '这份说明描述的是产品当前的实际做法。如果做法发生变化，我们会同步更新这一页。',
    ],
  },
]

export function PrivacyPage({ onNavigate }: { onNavigate: (route: string) => void }) {
  return (
    <PageContainer>
      <TopBar title="隐私说明" brand onBack={() => onNavigate(ROUTES.HOME)} />

      <article className="mx-auto w-full max-w-[760px] px-5 pb-20 pt-8 sm:px-10 sm:pt-14">
        <header className="border-b border-line pb-8">
          <BrandMark size="sm" />
          <h1 className="mt-5 font-serif text-4xl font-medium leading-tight text-ink sm:text-5xl">隐私说明</h1>
          <p className="mt-4 text-lg leading-relaxed text-ink-soft">
            照片和录音只用来制作你自己的纪念册。下面写清楚我们保存什么、不保存什么、保留多久。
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
