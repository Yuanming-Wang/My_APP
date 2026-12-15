// 浏览器验收脚本：起一套干净的本地链路（内存库 + 临时上传目录 + Vite），
// 用无头 Chrome 跑桌面与移动端关键流程，收集控制台错误与失败请求，输出截图和 JSON 报告。
//
// 用法：node scripts/acceptance.mjs            （在 oldtime-web 目录下）
// 产物：../.screenshots/acceptance/*.png、report.json
import { spawn } from 'node:child_process'
import { mkdir, writeFile, rm } from 'node:fs/promises'
import { setTimeout as wait } from 'node:timers/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const outDir = join(root, '..', '.screenshots', 'acceptance')
const workDir = join(outDir, 'work')
const apiPort = Number(process.env.ACCEPT_API_PORT || 3101)
const vitePort = Number(process.env.ACCEPT_VITE_PORT || 5188)
const cdpPort = Number(process.env.ACCEPT_CDP_PORT || 9345)
const base = `http://127.0.0.1:${vitePort}`
const chromePath =
  process.env.CHROME_PATH ||
  'C:/Program Files/Google/Chrome/Application/chrome.exe'

const photos = [
  join(root, 'public', 'demo', 'page-1.jpg'),
  join(root, 'public', 'demo', 'page-2.jpg'),
]

const children = []
function start(command, args, env = {}) {
  const child = spawn(command, args, { cwd: root, windowsHide: true, stdio: 'inherit', env: { ...process.env, ...env } })
  children.push(child)
  return child
}

async function until(fn, label, attempts = 120) {
  let last
  for (let i = 0; i < attempts; i += 1) {
    try {
      const result = await fn()
      if (result) return result
    } catch (error) {
      last = error
    }
    await wait(250)
  }
  throw last || new Error(`超时：${label}`)
}

async function connect(port, onEvent) {
  const target = await until(
    async () => (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((page) => page.type === 'page'),
    '连接浏览器',
  )
  const socket = new WebSocket(target.webSocketDebuggerUrl)
  const pending = new Map()
  let id = 0
  await new Promise((resolve, reject) => {
    socket.onopen = resolve
    socket.onerror = reject
  })
  socket.onmessage = (event) => {
    const data = JSON.parse(event.data)
    if (!data.id) {
      onEvent?.(data)
      return
    }
    const call = pending.get(data.id)
    if (!call) return
    pending.delete(data.id)
    if (data.error) call.reject(new Error(data.error.message))
    else call.resolve(data.result)
  }
  return {
    call: (method, params = {}) =>
      new Promise((resolve, reject) => {
        pending.set(++id, { resolve, reject })
        socket.send(JSON.stringify({ id, method, params }))
      }),
    close: () => socket.close(),
  }
}

const report = { startedAt: new Date().toISOString(), steps: [], consoleErrors: [], consoleWarnings: [], failedRequests: [] }

function record(device, name, ok, detail = '') {
  report.steps.push({ device, name, ok, detail })
  console.log(`${ok ? '✔' : '✘'} [${device}] ${name}${detail ? ` — ${detail}` : ''}`)
}

async function main() {
  await mkdir(workDir, { recursive: true })

  start(process.execPath, ['server/index.js'], {
    PORT: String(apiPort),
    HTTPS_PORT: '7447',
    OLD_TIME_DB_PATH: ':memory:',
    OLD_TIME_UPLOADS_DIR: join(workDir, 'uploads'),
  })
  start(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(vitePort), '--strictPort'], {
    VITE_API_TARGET: `http://127.0.0.1:${apiPort}`,
  })

  await until(async () => (await fetch(`${base}/`, { signal: AbortSignal.timeout(1500) })).ok, 'Vite 启动')
  await until(async () => (await fetch(`http://127.0.0.1:${apiPort}/api/health`, { signal: AbortSignal.timeout(1500) })).ok, 'API 启动')

  start(chromePath, [
    '--headless=new',
    '--disable-gpu',
    '--disable-extensions',
    '--disable-background-networking',
    '--no-first-run',
    `--remote-debugging-port=${cdpPort}`,
    `--user-data-dir=${join(workDir, `cdp-${cdpPort}`)}`,
    'about:blank',
  ])

  const onEvent = (data) => {
    if (data.method === 'Runtime.consoleAPICalled') {
      const text = (data.params.args ?? []).map((arg) => arg.value ?? arg.description ?? '').join(' ')
      if (data.params.type === 'error') report.consoleErrors.push({ source: 'console', text })
      else if (data.params.type === 'warning') report.consoleWarnings.push({ source: 'console', text })
      return
    }
    if (data.method === 'Runtime.exceptionThrown') {
      const details = data.params.exceptionDetails
      report.consoleErrors.push({
        source: 'exception',
        text: details.exception?.description || details.text || 'unknown exception',
      })
      return
    }
    if (data.method === 'Log.entryAdded' && data.params.entry.level === 'error') {
      report.consoleErrors.push({ source: 'log', text: `${data.params.entry.text} ${data.params.entry.url ?? ''}`.trim() })
      return
    }
    if (data.method === 'Network.loadingFailed' && !String(data.params.errorText ?? '').includes('ERR_ABORTED')) {
      report.failedRequests.push({ error: data.params.errorText, type: data.params.type })
    }
  }

  const { call, close } = await connect(cdpPort, onEvent)
  const ev = async (expression) => (await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result.value
  const snap = async (name) => {
    const { data } = await call('Page.captureScreenshot', { format: 'png' })
    await writeFile(join(outDir, `${name}.png`), Buffer.from(data, 'base64'))
  }
  const clickText = (text) =>
    ev(`(() => { const el = [...document.querySelectorAll('button,a')].find((node) => node.textContent.includes(${JSON.stringify(text)})); if (!el) return false; el.click(); return true })()`)
  const setValue = (selector, value) =>
    ev(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return false;
      const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`)
  const setFiles = async (files) => {
    const { root: doc } = await call('DOM.getDocument', { depth: 1 })
    const { nodeId } = await call('DOM.querySelector', { nodeId: doc.nodeId, selector: 'input[type=file]' })
    if (!nodeId) throw new Error('找不到文件选择框')
    await call('DOM.setFileInputFiles', { files, nodeId })
  }

  await call('Runtime.enable')
  await call('Log.enable')
  await call('Network.enable')
  await call('Page.enable')
  await call('DOM.enable')

  await call('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false })

  // ── 桌面流程 ────────────────────────────────────────────────
  await call('Page.navigate', { url: `${base}/#/home` })
  await until(() => ev(`Boolean(document.querySelector('h1'))`), '首页渲染')
  await wait(700)
  await snap('desktop-01-home')
  record('desktop', '首页渲染', await ev(`document.querySelector('h1').textContent.includes('回忆')`))

  await clickText('制作纪念册')
  await until(() => ev(`location.hash.includes('create') && Boolean(document.querySelector('input[type=file]'))`), '进入制作页')
  await setFiles(photos)
  await until(() => ev(`document.querySelectorAll('ol li img').length >= 2`), '照片入列')
  await setValue('#draft-owner', '张奶奶')
  await wait(300)
  await snap('desktop-02-create')
  record('desktop', '选照片 + 填名字', await ev(`document.querySelectorAll('ol li img').length >= 2`))

  await clickText('下一步')
  await until(() => ev(`location.hash.includes('stories')`), '进入讲故事页')
  await until(() => ev(`Boolean(document.querySelector('textarea'))`), '故事输入框')
  await setValue('textarea', '那年夏天，全家人一起在院子里乘凉。')
  await wait(300)
  await snap('desktop-03-stories')
  record('desktop', '写故事', true)

  await clickText('生成纪念册')
  await until(() => ev(`location.hash.includes('reader')`), '生成并进入阅读页', 240)
  // 书页图片是 loading="lazy"，屏幕外的不会加载：只要求非惰性图片加载完，并且至少有一张真的解码出来了
  const pagesLoaded = () =>
    ev(`(() => {
      const imgs = [...document.querySelectorAll('img')];
      return imgs.length > 0 && imgs.every((img) => img.loading === 'lazy' || img.complete) && imgs.some((img) => img.complete && img.naturalWidth > 0);
    })()`)
  await until(pagesLoaded, '书页图片加载')
  await wait(800)
  await snap('desktop-04-reader')
  const bookInfo = await ev(`(() => {
    const owner = localStorage.getItem('oldtime-owner-id');
    return fetch('/api/books', { headers: { 'X-Owner-Id': owner } }).then((res) => res.json()).then((body) => ({
      owner,
      count: body.data.length,
      id: body.data[0]?.id,
      token: body.data[0]?.share_token,
      pages: body.data[0]?.pages?.length ?? 0,
      cover: body.data[0]?.cover_image_url ?? '',
    }));
  })()`)
  record('desktop', '建书成功', bookInfo.count === 1 && bookInfo.pages === 2, `共 ${bookInfo.pages} 页`)

  // 打印视图
  await call('Emulation.setEmulatedMedia', { media: 'print' })
  await wait(400)
  await snap('desktop-05-print')
  const printOk = await ev(`(() => {
    const printRoot = document.querySelector('.book-print');
    return Boolean(printRoot) && printRoot.getBoundingClientRect().height > 0;
  })()`)
  record('desktop', '打印版式可见', printOk)
  await call('Emulation.setEmulatedMedia', { media: 'screen' })

  // 分享页（不带 owner 头）
  await call('Page.navigate', { url: `${base}/#/share/${bookInfo.token}` })
  await until(() => ev(`location.hash.includes('share') && Boolean(document.querySelector('h1'))`), '分享页渲染')
  await wait(800)
  await snap('desktop-06-share')
  const shareOk = await ev(`document.body.textContent.includes('张奶奶')`)
  record('desktop', '分享链接可读', shareOk)

  // 协作：建草稿 → 打开帮助链接 → 写故事 → 完成成书
  const draft = await ev(`(() => {
    const owner = localStorage.getItem('oldtime-owner-id');
    return fetch('/api/drafts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Owner-Id': owner },
      body: JSON.stringify({ ownerName: '李爷爷', photos: [{ imageUrl: ${JSON.stringify(bookInfo.cover)}, story: '' }] }),
    }).then((res) => res.json()).then((body) => body.data);
  })()`)
  record('desktop', '创建协作草稿', Boolean(draft?.id))

  await call('Page.navigate', { url: `${base}/#/help/${draft.id}` })
  await until(() => ev(`location.hash.includes('help') && Boolean(document.querySelector('textarea'))`), '协作页渲染')
  await setValue('textarea', '这是老伴帮我写下的一段故事。')
  await wait(300)
  await clickText('完成并成书')
  await until(() => ev(`document.body.textContent.includes('成书') || location.hash.includes('reader')`), '协作成书', 240)
  await wait(600)
  await snap('desktop-07-collaborate')
  const collabBooks = await ev(`(() => {
    const owner = localStorage.getItem('oldtime-owner-id');
    return fetch('/api/books', { headers: { 'X-Owner-Id': owner } }).then((res) => res.json()).then((body) => body.data.length);
  })()`)
  record('desktop', '协作成书', collabBooks === 2, `书架共 ${collabBooks} 本`)

  // ── 移动流程 ────────────────────────────────────────────────
  await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 3, mobile: true })
  await call('Page.navigate', { url: `${base}/#/home` })
  await until(() => ev(`Boolean(document.querySelector('h1'))`), '移动首页')
  await wait(700)
  await snap('mobile-01-home')
  const overflow = await ev(`document.documentElement.scrollWidth <= window.innerWidth + 1`)
  record('mobile', '首页无横向溢出', overflow)

  await clickText('制作纪念册')
  await until(() => ev(`location.hash.includes('create') && Boolean(document.querySelector('input[type=file]'))`), '移动制作页')
  await setFiles(photos.slice(0, 1))
  await until(() => ev(`document.querySelectorAll('ol li img').length >= 1`), '移动照片入列')
  await setValue('#draft-owner', '王奶奶')
  await wait(300)
  await snap('mobile-02-create')
  const tapTargets = await ev(`(() => {
    const small = [...document.querySelectorAll('button')].filter((el) => {
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && rect.height < 44;
    });
    return small.length;
  })()`)
  record('mobile', '触控目标 ≥44px', tapTargets === 0, `过小按钮 ${tapTargets} 个`)

  await clickText('下一步')
  await until(() => ev(`location.hash.includes('stories') && Boolean(document.querySelector('textarea'))`), '移动讲故事页')
  await setValue('textarea', '移动端写下的一句话。')
  await clickText('生成纪念册')
  await until(() => ev(`location.hash.includes('reader')`), '移动生成', 240)
  await until(pagesLoaded, '移动书页图片')
  await wait(800)
  await snap('mobile-03-reader')
  const mobileOverflow = await ev(`document.documentElement.scrollWidth <= window.innerWidth + 1`)
  record('mobile', '阅读页无横向溢出', mobileOverflow)

  close()
}

try {
  await main()
} catch (error) {
  record('all', '流程中断', false, error instanceof Error ? error.message : String(error))
} finally {
  for (const child of children) child.kill()
  report.finishedAt = new Date().toISOString()
  report.passed = report.steps.every((step) => step.ok)
  await writeFile(join(outDir, 'report.json'), JSON.stringify(report, null, 2))
  console.log(`\n报告：${join(outDir, 'report.json')}`)
  console.log(`控制台错误 ${report.consoleErrors.length} 条，失败请求 ${report.failedRequests.length} 条`)
  await rm(join(workDir, `cdp-${cdpPort}`), { recursive: true, force: true }).catch(() => {})
  process.exit(report.passed && report.consoleErrors.length === 0 ? 0 : 1)
}
