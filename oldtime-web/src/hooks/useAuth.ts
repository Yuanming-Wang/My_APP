import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { authApi, setSessionToken, type AuthUser } from '../lib/api'
import { useStore } from './useStore'

const AUTH_KEY = ['auth', 'me']

/** 当前登录的账号；没登录是 null。账号表还没建（云端迁移未执行）时接口也返回 null，不影响匿名使用。 */
export function useAuthUser() {
  return useQuery<AuthUser | null>({
    queryKey: AUTH_KEY,
    queryFn: authApi.me,
    staleTime: 60_000,
    retry: false,
  })
}

/** 登录、注册、退出、改密码、找回：成功后书架立刻换成这个账号（或本机）的书。 */
export function useAuthActions() {
  const queryClient = useQueryClient()

  const settle = async (result?: { token?: string }) => {
    if (result?.token !== undefined) setSessionToken(result.token)
    // 书架快照还是上一个身份的：先清空再重新读取，页面不会闪一下别人的书
    useStore.setState({ books: [] })
    await queryClient.invalidateQueries({ queryKey: ['books'] })
    await queryClient.invalidateQueries({ queryKey: ['books-trash'] })
    await queryClient.invalidateQueries({ queryKey: AUTH_KEY })
  }

  return {
    register: useMutation({ mutationFn: authApi.register, onSuccess: settle }),
    login: useMutation({ mutationFn: authApi.login, onSuccess: settle }),
    recover: useMutation({ mutationFn: authApi.recover, onSuccess: settle }),
    changePassword: useMutation({ mutationFn: authApi.changePassword, onSuccess: settle }),
    logout: useMutation({ mutationFn: authApi.logout, onSuccess: () => settle({ token: '' }) }),
  }
}
