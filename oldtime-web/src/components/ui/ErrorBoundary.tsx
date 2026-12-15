import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Button } from './Button'

interface Props { children: ReactNode }
interface State { hasError: boolean }

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) { super(props); this.state = { hasError: false } }
  static getDerivedStateFromError(): State { return { hasError: true } }
  componentDidCatch(error: Error, info: ErrorInfo) { console.error('[ErrorBoundary]', error, info) }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-canvas flex items-center justify-center px-6">
          <div className="text-center">
            <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-danger-soft flex items-center justify-center text-danger">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
            </div>
            <h3 className="text-[18px] font-semibold text-ink mb-2 tracking-heading">出了点小问题</h3>
            <p className="text-[15px] text-ink-muted mb-6">别担心，刷新页面就能恢复。</p>
            <Button variant="primary" onClick={() => window.location.reload()}>刷新页面</Button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
