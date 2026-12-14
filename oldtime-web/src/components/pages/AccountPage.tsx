import { useId, useState } from 'react'
import type { FormEvent, InputHTMLAttributes } from 'react'
import { LogOut, UserCheck } from 'lucide-react'
import { TopBar } from '../layout/TopBar'
import { PageContainer } from '../layout/PageContainer'
import { PageHeader } from '../layout/PageHeader'
import { ArrowLink } from '../ui/ArrowLink'
import { Button } from '../ui/Button'
import { useAuthActions, useAuthUser } from '../../hooks/useAuth'
import { useStore } from '../../hooks/useStore'
import { ROUTES } from '../../lib/constants'

type Mode = 'login' | 'register' | 'recover'

const TABS: Array<{ mode: Mode; label: string }> = [
  { mode: 'login', label: '登录' },
  { mode: 'register', label: '注册' },
  { mode: 'recover', label: '忘记密码' },
]

const FOOTNOTES: Record<Mode, string> = {
  login: '登录后，这台设备上还没登录时做的书也会并进这个账号。',
  register: '注册后，这台设备上已经做好的书会归到新账号下。',
  recover: '恢复码只能用一次，用过会换一张新的。',
}

function Field({ label, hint, ...props }: { label: string; hint?: string } & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId()
  return (
    <label htmlFor={id} className="block">
      <span className="block text-[17px] font-medium text-ink">
        {label}
        {hint && <span className="ml-2 font-normal text-ink-soft">{hint}</span>}
      </span>
      <input id={id} className="input mt-2" {...props} />
    </label>
  )
}

export function AccountPage({ onNavigate }: { onNavigate: (route: string, bookId?: string) => void }) {
  const { data: user, isPending } = useAuthUser()
  const actions = useAuthActions()
  const showToast = useStore((state) => state.showToast)
  const [mode, setMode] = useState<Mode>('login')
  const [account, setAccount] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [recoveryCode, setRecoveryCode] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [currentPassword, setCurrentPassword] = useState('')
  const [issued, setIssued] = useState('')
  const [passwordOpen, setPasswordOpen] = useState(false)

  const busy = Object.values(actions).some((action) => action.isPending)
  const error = [actions.login, actions.register, actions.recover, actions.changePassword]
    .map((action) => action.error?.message)
    .find(Boolean) ?? ''

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (mode === 'login') {
      actions.login.mutate({ account, password }, { onSuccess: () => showToast('登录成功') })
    } else if (mode === 'register') {
      actions.register.mutate({ account, password, displayName }, { onSuccess: (result) => setIssued(result.recoveryCode ?? '') })
    } else {
      actions.recover.mutate({ account, recoveryCode, newPassword }, { onSuccess: (result) => setIssued(result.recoveryCode ?? '') })
    }
  }

  const submitPassword = (event: FormEvent) => {
    event.preventDefault()
    actions.changePassword.mutate(
      { currentPassword, newPassword },
      {
        onSuccess: () => {
          setPasswordOpen(false)
          setCurrentPassword('')
          setNewPassword('')
          showToast('密码已修改')
        },
      },
    )
  }

  const copyRecovery = async () => {
    try {
      await navigator.clipboard.writeText(issued)
      showToast('恢复码已复制')
    } catch {
      showToast('复制失败，请手动抄下来。')
    }
  }

  return (
    <PageContainer>
      <TopBar title="账号" brand onBack={() => onNavigate(ROUTES.HOME)} />
      <div className="mx-auto w-full max-w-[1200px] px-5 sm:px-10">
        <PageHeader
          label="账号"
          title="我的账号"
          description="不登录也能做书。登录以后，做好的纪念册会跟着账号走：换手机、清理浏览器缓存之后，用同一个账号登录就能找回来。"
        />

        {issued ? (
          <section className="mt-10 max-w-xl rounded-module border border-line bg-surface p-6 sm:p-10" role="status">
            <p className="numeral text-sm">恢复码</p>
            <h2 className="mt-2 font-serif text-2xl font-semibold sm:text-3xl">请把这串恢复码抄下来</h2>
            <p className="mt-3 text-lg leading-relaxed text-ink-soft">忘记密码时用它找回账号。它只显示这一次，用过就会换一张新的。</p>
            <p className="mt-6 select-all break-all rounded-control border border-line-strong bg-canvas px-4 py-5 text-center font-mono text-2xl tracking-[0.12em] text-ink sm:text-3xl">{issued}</p>
            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
              <Button size="lg" onClick={() => void copyRecovery()}>复制恢复码</Button>
              <ArrowLink onClick={() => setIssued('')}>我已保存</ArrowLink>
            </div>
          </section>
        ) : isPending ? (
          <p className="mt-10 text-lg text-ink-soft" role="status">正在读取账号…</p>
        ) : user ? (
          <section className="mt-10 max-w-xl rounded-module border border-line bg-surface p-6 sm:p-10">
            <p className="flex items-center gap-2 text-moss">
              <UserCheck size={20} aria-hidden="true" /> 已登录
            </p>
            <dl className="mt-5 space-y-4 text-lg">
              <div>
                <dt className="text-ink-soft">账号</dt>
                <dd className="mt-0.5 break-all font-medium">{user.account}</dd>
              </div>
              {user.displayName && (
                <div>
                  <dt className="text-ink-soft">昵称</dt>
                  <dd className="mt-0.5 break-words font-medium">{user.displayName}</dd>
                </div>
              )}
            </dl>
            <p className="mt-6 text-[17px] leading-relaxed text-ink-soft">书架里的纪念册现在存在这个账号下。换一部手机，用这个账号登录就能看到。</p>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
              <Button size="lg" variant="secondary" onClick={() => actions.logout.mutate(undefined, { onSuccess: () => { setMode('login'); setPassword(''); showToast('已退出登录') } })} loading={actions.logout.isPending} icon={<LogOut size={18} />}>退出登录</Button>
              <ArrowLink onClick={() => setPasswordOpen(!passwordOpen)}>{passwordOpen ? '收起' : '修改密码'}</ArrowLink>
            </div>
            {passwordOpen && (
              <form onSubmit={submitPassword} className="mt-8 space-y-5 border-t border-line pt-6">
                <Field label="当前密码" type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required />
                <Field label="新密码" hint="8 到 64 位" type="password" autoComplete="new-password" minLength={8} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} required />
                {error && <p role="alert" className="text-[17px] text-danger">{error}</p>}
                <Button size="lg" type="submit" loading={actions.changePassword.isPending}>保存新密码</Button>
              </form>
            )}
          </section>
        ) : (
          <section className="mt-10 max-w-xl">
            <div className="inline-flex overflow-hidden rounded-control border border-line-strong bg-surface" role="group" aria-label="账号操作">
              {TABS.map((tab) => (
                <button
                  key={tab.mode}
                  type="button"
                  aria-pressed={mode === tab.mode}
                  onClick={() => setMode(tab.mode)}
                  className={`min-h-12 px-4 text-[17px] font-medium transition-colors ${mode === tab.mode ? 'bg-ink text-canvas' : 'text-ink-soft hover:text-ink'}`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <form onSubmit={submit} className="mt-7 space-y-5 rounded-module border border-line bg-surface p-6 sm:p-10">
              <Field label="账号" hint="手机号或邮箱" type="text" autoComplete="username" value={account} onChange={(event) => setAccount(event.target.value)} required />
              {mode === 'recover' ? (
                <>
                  <Field label="恢复码" hint="16 位，注册时抄下的那串" type="text" value={recoveryCode} onChange={(event) => setRecoveryCode(event.target.value)} required />
                  <Field label="新密码" hint="8 到 64 位" type="password" autoComplete="new-password" minLength={8} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} required />
                </>
              ) : (
                <Field label="密码" hint={mode === 'register' ? '8 到 64 位' : undefined} type="password" autoComplete={mode === 'register' ? 'new-password' : 'current-password'} minLength={mode === 'register' ? 8 : undefined} value={password} onChange={(event) => setPassword(event.target.value)} required />
              )}
              {mode === 'register' && (
                <Field label="昵称" hint="可不填" type="text" maxLength={20} value={displayName} onChange={(event) => setDisplayName(event.target.value)} />
              )}
              {error && <p role="alert" className="text-[17px] text-danger">{error}</p>}
              <Button size="lg" type="submit" loading={busy}>{mode === 'login' ? '登录' : mode === 'register' ? '注册并登录' : '重设密码'}</Button>
              <p className="text-[16px] leading-relaxed text-ink-soft">{FOOTNOTES[mode]}</p>
            </form>
          </section>
        )}
      </div>
    </PageContainer>
  )
}
