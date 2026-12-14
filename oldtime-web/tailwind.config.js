/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: {
          DEFAULT: '#F7F3EA',
          deep: '#F1EADB',
        },
        surface: '#FFFCF5',
        soft: '#F0E9DC',
        elevated: '#FFF9EF',
        ink: {
          DEFAULT: '#2B241B',
          soft: '#6B6154',
          muted: 'var(--ink-muted)',
        },
        line: {
          DEFAULT: '#E6DDCC',
          strong: '#D6C9B4',
        },
        /* 陶土红：主操作、焦点、录音状态 */
        signal: {
          DEFAULT: '#B55436',
          soft: '#F6E7DF',
        },
        /* 苔绿：目录、选中态、辅助入口 */
        moss: {
          DEFAULT: '#3F503C',
          soft: '#E9EDE2',
        },
        /* 藏品编号与压边 */
        gold: {
          DEFAULT: '#A8874C',
          soft: '#F2E9D6',
        },
        /* 深色舞台：首屏与页脚的大面积底色。比墨色浅一档、更暖，整屏不发闷。
           颜色只在 tokens.css 里定义一次，这里引用变量。 */
        stage: {
          DEFAULT: 'var(--stage)',
          gold: 'var(--stage-gold)',
        },
        danger: {
          DEFAULT: '#B3261E',
          soft: '#F9E5E2',
        },
        /* 书页：比卡片再亮一档 */
        paper: {
          DEFAULT: '#FFFCF4',
          ink: '#2B241B',
          muted: '#7E7263',
          line: '#E8DECD',
          soft: '#F3ECDD',
          accent: '#8A6A2E',
        },
      },
      fontFamily: {
        serif: ['"Noto Serif SC Variable"', '"Noto Serif SC"', '"Source Han Serif SC"', '"Songti SC"', 'Georgia', 'serif'],
        sans: ['"Noto Sans SC Variable"', '"Noto Sans SC"', 'ui-sans-serif', 'system-ui', '"PingFang SC"', 'sans-serif'],
      },
      fontSize: {
        body: ['17px', { lineHeight: '1.75' }],
        story: ['21px', { lineHeight: '1.9' }],
      },
      letterSpacing: {
        display: '-0.02em',
        heading: '-0.01em',
        label: '0.12em',
      },
      borderRadius: {
        card: '20px',
        module: '28px',
        control: '14px',
      },
      boxShadow: {
        card: '0 1px 2px rgba(43,36,27,0.04), 0 14px 36px -18px rgba(43,36,27,0.16)',
        lift: '0 2px 4px rgba(43,36,27,0.05), 0 32px 64px -24px rgba(43,36,27,0.22)',
        book: '0 24px 60px -24px rgba(43,36,27,0.35), 0 2px 4px rgba(43,36,27,0.06)',
        page: '0 1px 0 rgba(43,36,27,0.03), 0 18px 40px -28px rgba(43,36,27,0.28)',
      },
      keyframes: {
        fadeUp: {
          '0%': { opacity: '0', transform: 'translateY(12px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        'fade-up': 'fadeUp 0.6s cubic-bezier(0.16, 1, 0.3, 1) both',
      },
    },
  },
  plugins: [],
}
