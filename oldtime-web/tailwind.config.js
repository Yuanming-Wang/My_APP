/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#F7F3EA',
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
        signal: {
          DEFAULT: '#B55436',
          soft: '#F6E7DF',
        },
        moss: {
          DEFAULT: '#3F503C',
          soft: '#E9EDE2',
        },
        danger: {
          DEFAULT: '#B3261E',
          soft: '#F9E5E2',
        },
        paper: {
          DEFAULT: '#FFFCF4',
          ink: '#2B241B',
          muted: '#7E7263',
          line: '#E8DECD',
        },
      },
      fontFamily: {
        serif: ['"Source Serif 4"', '"Noto Serif SC"', '"Songti SC"', 'Georgia', 'serif'],
        sans: ['Inter', '"Noto Sans SC"', 'ui-sans-serif', 'system-ui', '"PingFang SC"', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      letterSpacing: {
        display: '-0.02em',
        heading: '-0.01em',
        label: '0.12em',
      },
      boxShadow: {
        card: '0 1px 2px rgba(43, 36, 27, 0.04), 0 14px 36px -18px rgba(43, 36, 27, 0.16)',
        lift: '0 2px 4px rgba(43, 36, 27, 0.05), 0 32px 64px -24px rgba(43, 36, 27, 0.22)',
        book: '0 24px 60px -24px rgba(43, 36, 27, 0.35), 0 2px 4px rgba(43, 36, 27, 0.06)',
      },
      keyframes: {
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-6px)' },
        },
        fadeUp: {
          '0%': { opacity: '0', transform: 'translateY(12px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        float: 'float 7s ease-in-out infinite',
        'fade-up': 'fadeUp 0.6s cubic-bezier(0.16, 1, 0.3, 1) both',
      },
    },
  },
  plugins: [],
}
