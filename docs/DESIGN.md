# 旧时光 · 视觉规范

本文记录界面的色彩、字体、版式与交互。产品目标见 [WEB_STRATEGY.md](WEB_STRATEGY.md)，能力现状见 [ENGINEERING.md](ENGINEERING.md)。

## 方向

以照片和故事为主。页面采用暖米白底、自然留白、细分隔线和衬线标题。每个功能状态提供一个清楚的主操作，辅助信息靠近相关控件。照片保留原有色彩，标题与说明排在照片外。

首页使用一张家庭纪实摄影，样书复用同一组照片。摄影为 Angela Roma，素材经过尺寸与格式优化，样书故事为虚构示例。[包饺子](https://www.pexels.com/photo/smiling-asian-grandmother-with-granddaughter-filling-dim-sum-in-kitchen-7363946/) · [一起吃饭](https://www.pexels.com/photo/smiling-asian-grandmother-and-unrecognizable-granddaughter-at-table-with-food-7363746/) · [Pexels 许可](https://www.pexels.com/license/)

## 色彩与字体

| Token | 色值 | 用途 |
|---|---|---|
| `canvas` | `#F7F3EA` | 应用底色 |
| `surface` | `#FFFCF5` | 表单、弹窗和操作区 |
| `paper` | `#FFFCF4` | 纪念册页面 |
| `ink` | `#2B241B` | 主要文字和主按钮底色 |
| `ink-soft` / `ink-muted` | `#6B6154` / `#756A5A` | 正文、说明、占位 |
| `line` / `line-strong` | `#E6DDCC` / `#D6C9B4` | 分隔线与表单边框 |
| `moss` / `moss-soft` | `#3F503C` / `#E9EDE2` | 当前选择、目录、辅助操作 |
| `signal` | `#B55436` | 键盘聚焦与录音状态 |
| `danger` | `#B3261E` | 错误和危险操作 |

- 书封、章节和主要标题使用 `Source Serif 4` / `Noto Serif SC`。控件和说明使用 `Inter` / `Noto Sans SC`。
- 界面正文至少 16px，故事正文 20px 并支持放大。普通操作至少 44px，制作、保存等主操作至少 56px。
- 图标用 `lucide-react`，配文字或无障碍名称。主按钮用深棕底，次要入口用文字或细描边。浏览器缩放与减少动态效果设置可用。

## 页面版式

- **首页**用一张照片、一个制作按钮和样书入口。书架紧随其后，封面、书名和管理操作分开。
- **制作**按选照片、讲故事、成册推进。先呈现当前任务和下一步，章节预览提供可触控的切换入口。
- **阅读**把目录、正文、翻页和输出工具摆在固定顺序。桌面目录在侧边，手机可展开。读者可以点按、用方向键或滑动翻页。
- **分享与协作**用简短标题、明确的权限提示和可见反馈，提供链接、二维码和保存状态。
- **打印**使用 A4 纸张排版，按顺序显示封面、各篇回忆和收藏证书，隐去浏览器操作控件。
