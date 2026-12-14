import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { HashRouter } from 'react-router-dom'
import './index.css'
import App from './App'
import { shareHashFromPath } from './lib/share'
import { applyLargeText, isLargeText } from './lib/largeText'

// 大字偏好在首帧之前就挂上：整站生效，不等进阅读器
applyLargeText(isLargeText())

// 断网时从分享卡片链接（/…/s/<token>）进来：外壳是缓存里的首页，地址栏还停在卡片路径上，
// 换成哈希路由，阅读器才能按 token 打开本机保存的那一本。
const shareHash = shareHashFromPath(window.location.pathname, window.location.hash)
if (shareHash) window.history.replaceState(null, '', `${window.location.pathname}${shareHash}`)

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    },
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <HashRouter>
        <App />
      </HashRouter>
    </QueryClientProvider>
  </StrictMode>
)
