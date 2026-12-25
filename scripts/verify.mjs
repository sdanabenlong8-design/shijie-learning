import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from 'playwright-core'

const root = path.resolve(import.meta.dirname, '..')
const dist = path.join(root, 'dist', 'index.html')
const shots = path.join(root, 'shots')
fs.mkdirSync(shots, { recursive: true })

const distDir = path.join(root, 'dist')
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
}
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url || '/', 'http://localhost').pathname)
  const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '')
  const filePath = path.join(distDir, rel)
  if (filePath.startsWith(distDir) && fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    const ext = path.extname(filePath).toLowerCase()
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' })
    res.end(fs.readFileSync(filePath))
    return
  }
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
  res.end('not found')
})
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const port = server.address().port
const url = `http://127.0.0.1:${port}/`

const errors = []
const results = []
function log(name, ok, detail = '') {
  results.push({ name, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'} | ${name}${detail ? ' | ' + detail : ''}`)
}

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
})

const state = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('shijie-learning-state-v1') || 'null'))
const idbImages = (page) =>
  page.evaluate(
    () =>
      new Promise((resolve) => {
        try {
          const req = indexedDB.open('shijie-learning-images', 1)
          req.onupgradeneeded = () => {
            try {
              req.result.createObjectStore('images')
            } catch {}
          }
          req.onerror = () => resolve({})
          req.onsuccess = () => {
            const db = req.result
            if (!db.objectStoreNames.contains('images')) {
              resolve({})
              return
            }
            const tx = db.transaction('images', 'readonly')
            const out = {}
            const cur = tx.objectStore('images').openCursor()
            cur.onsuccess = () => {
              const c = cur.result
              if (c) {
                out[String(c.key)] = String(c.value)
                c.continue()
              } else resolve(out)
            }
            cur.onerror = () => resolve({})
          }
        } catch {
          resolve({})
        }
      }),
  )

try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })
  const page = await ctx.newPage()
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push('[console] ' + msg.text()) })
  page.on('pageerror', (err) => errors.push('[pageerror] ' + err.message))
  const heavyRequests = []
  page.on('request', (req) => {
    const u = req.url()
    if (u.includes('pdf.worker') || u.includes('/ocr/')) heavyRequests.push(u)
  })

  await page.goto(url, { waitUntil: 'load' })
  await page.waitForSelector('.app-shell')
  await page.waitForTimeout(400)

  // 0. PWA: manifest + service worker; heavy PDF/OCR assets must not load on first screen
  const manifestHref = await page.evaluate(() => document.querySelector('link[rel="manifest"]')?.getAttribute('href') || '')
  const swState = await page.evaluate(async () => {
    if (!('serviceWorker' in navigator)) return 'unsupported'
    try {
      const reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise((resolve) => setTimeout(() => resolve(null), 5000)),
      ])
      return reg && reg.active ? 'active' : 'pending'
    } catch {
      return 'error'
    }
  })
  log('PWA manifest linked and service worker active', manifestHref.includes('manifest.json') && swState === 'active', `manifest=${manifestHref.slice(0, 60)} sw=${swState}`)
  log('first screen loads no PDF/OCR heavy assets', heavyRequests.length === 0, `requests=${heavyRequests.length}`)

  // 1. Dashboard
  const bodyText = await page.locator('body').innerText()
  log('dashboard renders', bodyText.includes('拾阶') && bodyText.includes('今日学习路线'), `text length ${bodyText.length}`)
  const s0 = await state(page)
  log('seed state loaded', !!s0 && s0.wrongs.length === 13, `wrongs=${s0?.wrongs?.length} attempts=${s0?.attempts?.length} sessions=${s0?.sessions?.length}`)
  await page.screenshot({ path: path.join(shots, '01-dashboard.png'), fullPage: true })

  // 2. Wrong book
  await page.locator('.side-nav-item', { hasText: '错题本' }).click()
  await page.waitForSelector('.wrong-card')
  const cards = await page.locator('.wrong-card').count()
  log('wrong book lists wrongs', cards > 0, `cards=${cards}`)
  await page.screenshot({ path: path.join(shots, '02-wrongbook.png'), fullPage: true })

  // 3. Wrong detail modal + reflection note
  await page.locator('.wrong-card').first().click()
  await page.waitForSelector('.modal, [role="dialog"]', { timeout: 5000 }).catch(() => {})
  await page.waitForTimeout(300)
  const modalVisible = await page.locator('.modal').count()
  log('wrong detail modal opens', modalVisible > 0, `modals=${modalVisible}`)
  await page.locator('.detail-reflection button', { hasText: /写一句避坑提醒|修改笔记/ }).click()
  await page.locator('.detail-reflection textarea').fill('下次见到百分数先圈出单位“1”再列式')
  await page.locator('.detail-reflection button', { hasText: '保存笔记' }).click()
  await page.waitForTimeout(300)
  const reflectionText = await page.locator('.detail-reflection-text').innerText().catch(() => '')
  await page.screenshot({ path: path.join(shots, '03-wrong-detail.png') })
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)
  const cardReflectionCount = await page.locator('.wrong-card .wrong-reflection').count()
  log('wrong reflection note saves and renders on card', reflectionText.includes('单位“1”') && cardReflectionCount >= 1, `cardsWithRefl=${cardReflectionCount}`)

  // 3b. Wrong book filter by reason / difficulty and sort
  const totalBeforeFilter = await page.locator('.wrong-card').count()
  await page.locator('select[aria-label="按错因筛选"]').selectOption('审题失误')
  await page.waitForTimeout(200)
  const reasonFiltered = await page.locator('.wrong-card').count()
  await page.locator('select[aria-label="按错因筛选"]').selectOption('all')
  await page.locator('select[aria-label="按难度筛选"]').selectOption('2')
  await page.waitForTimeout(200)
  const diffFiltered = await page.locator('.wrong-card').count()
  await page.locator('select[aria-label="按难度筛选"]').selectOption('all')
  await page.locator('select[aria-label="排序方式"]').selectOption('difficulty-desc')
  await page.waitForTimeout(200)
  const firstStars = await page.locator('.wrong-card').first().locator('.stars .filled, .stars svg').count()
  await page.locator('select[aria-label="排序方式"]').selectOption('newest')
  await page.waitForTimeout(200)
  log('wrong book filters by reason/difficulty and sorts', reasonFiltered > 0 && reasonFiltered <= totalBeforeFilter && diffFiltered > 0 && diffFiltered <= totalBeforeFilter && firstStars > 0, `total=${totalBeforeFilter} reason=${reasonFiltered} diff2=${diffFiltered}`)

  // 4. Import single
  await page.locator('.side-quick-btn', { hasText: '导入错题' }).click()
  await page.waitForSelector('.import-tabs')
  await page.waitForTimeout(200)
  await page.screenshot({ path: path.join(shots, '04-import-single.png') })
  await page.locator('textarea[placeholder^="例如：一本故事书"]').fill('计算：3/8 + 1/8 = ____（结果化成最简分数）')
  await page.locator('#import-correct').fill('1/2')
  await page.locator('#import-student').fill('4/8')
  await page.getByRole('button', { name: '审题失误' }).first().click().catch(() => {})
  await page.getByRole('button', { name: /保存并分析/ }).click()
  await page.waitForTimeout(600)
  const s1 = await state(page)
  log('single import saved', s1.wrongs.length === 14, `wrongs=${s1.wrongs.length}`)
  await page.screenshot({ path: path.join(shots, '05-after-single-import.png') })

  // 5. Import batch
  await page.locator('.side-quick-btn', { hasText: '导入错题' }).click()
  await page.waitForSelector('.import-tabs')
  await page.getByRole('tab', { name: /批量粘贴/ }).click()
  await page.getByRole('button', { name: /填入示例|先用示例/ }).first().click()
  await page.waitForTimeout(400)
  await page.screenshot({ path: path.join(shots, '06-import-batch.png'), fullPage: false })
  const batchBtn = page.getByRole('button', { name: /导入 \d+ 道错题/ })
  const batchLabel = await batchBtn.innerText().catch(() => '')
  const beforeBatch = (await state(page)).wrongs.length
  if (batchLabel) {
    await batchBtn.click()
    await page.waitForTimeout(700)
  }
  const s2 = await state(page)
  log('batch import saved', s2.wrongs.length > beforeBatch, `before=${beforeBatch} after=${s2.wrongs.length} btn="${batchLabel}"`)
  await page.screenshot({ path: path.join(shots, '07-after-batch-import.png') })

  // 5b. Dedupe detection (single + batch skip)
  await page.locator('.side-quick-btn', { hasText: '导入错题' }).click()
  await page.waitForSelector('.import-tabs')
  await page.locator('#import-stem').fill('计算：3/8 + 1/8 = ____（结果化成最简分数）')
  await page.waitForTimeout(200)
  const singleDupText = await page.locator('.dup-alert').innerText().catch(() => '')
  await page.getByRole('tab', { name: /批量粘贴/ }).click()
  await page.getByRole('button', { name: /填入示例|先用示例/ }).first().click()
  await page.waitForTimeout(300)
  const batchDupCountBefore = await page.locator('.batch-item.is-dup').count()
  const skipDupBtn = page.locator('.dup-skip-btn')
  if (await skipDupBtn.count()) {
    await skipDupBtn.click()
    await page.waitForTimeout(200)
  }
  const batchItemsAfterSkip = await page.locator('.batch-item').count()
  log('import detects duplicates and supports one-click skip', singleDupText.includes('疑似重复') && batchDupCountBefore === 3 && batchItemsAfterSkip === 0, `singleDup=${singleDupText.includes('疑似重复')} batchDup=${batchDupCountBefore} afterSkip=${batchItemsAfterSkip}`)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)

  // 6. Insights
  await page.locator('.side-nav-item', { hasText: '学情分析' }).click()
  await page.waitForTimeout(500)
  const insText = await page.locator('.app-content').innerText()
  log('insights renders', insText.includes('板块掌握地图') && insText.includes('考点诊断'), insText.slice(0, 60).replace(/\n/g, ' / '))
  await page.screenshot({ path: path.join(shots, '08-insights.png'), fullPage: true })
  // switch to chinese and english
  for (const name of ['语文', '英语']) {
    const tab = page.locator('.app-content').getByRole('button', { name: new RegExp(name) }).first()
    await tab.click().catch(() => {})
    await page.waitForTimeout(400)
  }
  await page.screenshot({ path: path.join(shots, '09-insights-english.png'), fullPage: true })

  // 7. Lessons
  await page.locator('.side-nav-item', { hasText: '专项突破' }).click()
  await page.waitForTimeout(500)
  await page.screenshot({ path: path.join(shots, '10-lessons-knowledge.png'), fullPage: true })
  await page.locator('.lesson-tab', { hasText: '例题拆解' }).click()
  await page.waitForTimeout(300)
  await page.screenshot({ path: path.join(shots, '11-lessons-example-before.png'), fullPage: true })
  // reveal steps one by one
  for (let i = 0; i < 8; i++) {
    if (await page.locator('.example-answer').count()) break
    const reveal = page.locator('.example-actions button.btn-primary').first()
    if (await reveal.count()) {
      await reveal.click()
      await page.waitForTimeout(250)
    } else break
  }
  const answerShown = await page.locator('.example-answer').count()
  log('example steps reveal to answer', answerShown > 0, `revealed answer blocks=${answerShown}`)
  await page.screenshot({ path: path.join(shots, '12-lessons-example-revealed.png'), fullPage: true })

  // 8. Start lesson practice
  await page.locator('.lesson-tab', { hasText: '引导练习' }).click()
  await page.waitForTimeout(300)
  await page.screenshot({ path: path.join(shots, '13-lessons-practice-tab.png'), fullPage: true })
  const startBtn = page.getByRole('button', { name: /开始引导练习/ }).first()
  const startLabel = await startBtn.innerText().catch(() => '')
  await startBtn.click()
  await page.waitForTimeout(600)
  const inPractice = await page.locator('.practice-card').count()
  log('lesson practice starts', inPractice > 0, `button="${startLabel.replace(/\n/g, ' ')}"`)
  await page.screenshot({ path: path.join(shots, '14-practice-question.png') })

  if (inPractice > 0) {
    const sBefore = await state(page)
    // First question: deliberately wrong answer -> retry
    const isChoice = (await page.locator('.option-item').count()) > 0
    if (isChoice) {
      const opts = page.locator('.option-item')
      const n = await opts.count()
      // choose option that is not marked correct if possible; just click last
      await opts.nth(n - 1).click()
    } else {
      await page.locator('.answer-input').fill('0')
    }
    await page.waitForTimeout(150)
    // reveal one hint first
    const hintBtn = page.locator('.hint-trigger')
    if (await hintBtn.count()) { await hintBtn.click(); await page.waitForTimeout(150) }
    await page.getByRole('button', { name: /提交批改/ }).click()
    await page.waitForTimeout(400)
    const retry = await page.locator('.retry-box').count()
    const hintBox = await page.locator('.hint-box').count()
    await page.screenshot({ path: path.join(shots, '15-practice-retry.png') })
    log('wrong answer -> retry with hint (no answer shown)', retry > 0 && hintBox > 0, `retry=${retry} hint=${hintBox}`)

    // Then stuck -> explanation
    await page.getByRole('button', { name: /我卡住了，看解析/ }).click()
    await page.waitForTimeout(400)
    const steps = await page.locator('.solution-steps li').count()
    log('skip shows step-by-step solution', steps >= 2, `steps=${steps}`)
    await page.screenshot({ path: path.join(shots, '16-practice-solution.png'), fullPage: true })

    // C: 键盘快捷作答 —— Enter 进入下一题 / H 显示提示 / 数字键选选项
    await page.evaluate(() => (document.activeElement instanceof HTMLElement) && document.activeElement.blur())
    const indexBefore = await page.evaluate(() => document.querySelector('.practice-progress-label span')?.textContent || '')
    await page.keyboard.press('Enter')
    await page.waitForTimeout(450)
    const indexAfter = await page.evaluate(() => document.querySelector('.practice-progress-label span')?.textContent || '')
    log('keyboard Enter advances to next question', indexBefore !== indexAfter && (await page.locator('.feedback-panel').count()) === 0, `${indexBefore} -> ${indexAfter}`)

    const nextIsChoice = (await page.locator('.option-item').count()) > 0
    if (nextIsChoice) {
      await page.evaluate(() => (document.activeElement instanceof HTMLElement) && document.activeElement.blur())
      await page.keyboard.press('2')
      await page.waitForTimeout(150)
      const selected = await page.locator('.option-item.is-selected').count()
      const selectedLetter = selected ? await page.locator('.option-item.is-selected .option-letter').innerText() : ''
      log('keyboard number key selects choice option', selected === 1 && selectedLetter.trim() === 'B', `selected=${selected} letter=${selectedLetter}`)
      await page.keyboard.press('Enter')
      await page.waitForTimeout(450)
      log('keyboard Enter submits choice answer', (await page.locator('.feedback-panel').count()) > 0, '')
      await page.keyboard.press('Enter')
      await page.waitForTimeout(450)
    }

    if ((await page.locator('.hint-trigger').count()) > 0) {
      await page.evaluate(() => (document.activeElement instanceof HTMLElement) && document.activeElement.blur())
      await page.keyboard.press('h')
      await page.waitForTimeout(250)
      const hintAfterKey = await page.locator('.hint-box').count()
      log('keyboard H reveals hint', hintAfterKey > 0, `hintBox=${hintAfterKey}`)
      if (nextIsChoice) {
        // 上一题已答，下一题直接看解析进入反馈，再按 Enter 回到普通题目
        await page.getByRole('button', { name: /我卡住了，看解析/ }).click()
        await page.waitForTimeout(300)
        await page.evaluate(() => (document.activeElement instanceof HTMLElement) && document.activeElement.blur())
        await page.keyboard.press('Enter')
        await page.waitForTimeout(400)
      }
    }

    // Finish remaining questions by skipping
    let keyboardChoiceTested = nextIsChoice
    for (let guard = 0; guard < 12; guard++) {
      if (await page.locator('.result-hero, .result-wrap').count()) break
      // 当前可能处于反馈面板（有“下一题”），也可能已经回到答题区（没有“下一题”按钮）
      const nextBtn = page.locator('.feedback-actions button', { hasText: /下一题|完成练习/ }).first()
      if (await nextBtn.count()) {
        await nextBtn.click()
        await page.waitForTimeout(400)
      }
      if (await page.locator('.result-hero, .result-wrap').count()) break
      // 遇到选择题时，顺便验证数字键选选项 + Enter 提交（引导练习首题不一定是选择题）
      if (!keyboardChoiceTested && (await page.locator('.option-item').count()) > 0 && (await page.locator('.feedback-panel').count()) === 0) {
        await page.evaluate(() => (document.activeElement instanceof HTMLElement) && document.activeElement.blur())
        await page.keyboard.press('2')
        await page.waitForTimeout(150)
        const selected = await page.locator('.option-item.is-selected').count()
        const selectedLetter = selected ? await page.locator('.option-item.is-selected .option-letter').innerText() : ''
        log('keyboard number key selects choice option', selected === 1 && selectedLetter.trim() === 'B', `selected=${selected} letter=${selectedLetter}`)
        await page.keyboard.press('Enter')
        await page.waitForTimeout(450)
        log('keyboard Enter submits choice answer', (await page.locator('.feedback-panel').count()) > 0, '')
        keyboardChoiceTested = true
        continue
      }
      const skip = page.locator('.answer-actions button', { hasText: /看解析/ }).first()
      if (await skip.count()) {
        await skip.click()
        await page.waitForTimeout(350)
      } else {
        break
      }
    }
    await page.waitForTimeout(500)
    const sAfter = await state(page)
    const resultText = await page.locator('.app-content, body').first().innerText()
    log('practice finishes and records session', sAfter.sessions.length === sBefore.sessions.length + 1, `sessions ${sBefore.sessions.length} -> ${sAfter.sessions.length}`)
    log('result view shows mastery change', /掌握度|再练一组|需要再看的题/.test(resultText), '')
    // B: 结果页“下一步建议”卡片
    const nextCard = page.locator('.result-next')
    const nextTitle = (await nextCard.locator('h3').count()) ? await nextCard.locator('h3').innerText().catch(() => '') : ''
    const nextBtnText = (await nextCard.locator('.result-next-btn').count()) ? await nextCard.locator('.result-next-btn').innerText().catch(() => '') : ''
    log('result view shows next-step suggestion', (await nextCard.count()) > 0 && nextTitle.length > 0 && nextBtnText.length > 0, `title=${nextTitle.slice(0, 24)} btn=${nextBtnText.trim()}`)
    await page.screenshot({ path: path.join(shots, '17-practice-result.png'), fullPage: true })
    // expand first "看思路" in result
    const lookBtn = page.getByRole('button', { name: /看思路/ }).first()
    if (await lookBtn.count()) {
      await lookBtn.click()
      await page.waitForTimeout(300)
      await page.screenshot({ path: path.join(shots, '17b-result-expanded.png'), fullPage: true })
    }
    const backBtn = page.getByRole('button', { name: /回到专项突破|回到错题本/ }).first()
    if (await backBtn.count()) {
      await backBtn.click()
      await page.waitForTimeout(500)
    }
  }

  // 8b. Similar practice started from a wrong-question detail (choice questions, try answers)
  await page.locator('.side-nav-item', { hasText: '错题本' }).click()
  await page.waitForSelector('.wrong-card')
  await page.locator('.search-input input, input[placeholder^="搜索题目"]').first().fill('错别字')
  await page.waitForTimeout(400)
  const foundCards = await page.locator('.wrong-card').count()
  if (foundCards > 0) {
    await page.locator('.wrong-card').first().click()
    await page.waitForSelector('.modal')
    await page.waitForTimeout(300)
    const similarBtn = page.locator('.modal').getByRole('button', { name: /练同类题/ }).first()
    const sBeforeSimilar = await state(page)
    await similarBtn.click()
    await page.waitForTimeout(600)
    let correctPhaseSeen = 0
    let firstTrySeen = 0
    let choiceKeyboardChecked = false
    for (let guard = 0; guard < 12; guard++) {
      if (await page.locator('.result-hero').count()) break
      if ((await page.locator('.option-item').count()) > 0) {
        // C: 键盘作答（选择题）——数字键选 B + Enter 提交
        if (!choiceKeyboardChecked) {
          choiceKeyboardChecked = true
          await page.evaluate(() => (document.activeElement instanceof HTMLElement) && document.activeElement.blur())
          await page.keyboard.press('2')
          await page.waitForTimeout(150)
          const sel = await page.locator('.option-item.is-selected').count()
          const selLetter = sel ? await page.locator('.option-item.is-selected .option-letter').innerText() : ''
          log('keyboard number key selects choice option', sel === 1 && selLetter.trim() === 'B', `selected=${sel} letter=${selLetter}`)
          await page.keyboard.press('Enter')
          await page.waitForTimeout(450)
          const feedbackShown = (await page.locator('.feedback-panel').count()) > 0
          const retryShown = (await page.locator('.retry-box').count()) > 0
          log('keyboard Enter submits choice answer', feedbackShown || retryShown, feedbackShown ? 'feedback' : retryShown ? 'retry' : 'none')
          if (feedbackShown) {
            if (await page.locator('.feedback-panel.is-correct').count()) {
              correctPhaseSeen += 1
              if (await page.locator('.feedback-panel').getByText(/一次就答对/).count()) firstTrySeen += 1
            }
            const nextAfterKey = page.locator('.feedback-actions button', { hasText: /下一题|完成练习/ }).first()
            if (await nextAfterKey.count()) { await nextAfterKey.click(); await page.waitForTimeout(400) }
            continue
          }
        }
        // try option A, then option B
        let answered = false
        for (let opt = 0; opt < 2 && !answered; opt++) {
          const options = page.locator('.option-item')
          if (opt >= (await options.count())) break
          await options.nth(opt).click()
          await page.waitForTimeout(100)
          const submitBtn = page.locator('.answer-actions button.btn-primary')
          if (!(await submitBtn.count())) break
          await submitBtn.click()
          await page.waitForTimeout(350)
          if (await page.locator('.feedback-panel.is-correct').count()) {
            correctPhaseSeen += 1
            if (await page.locator('.feedback-panel').getByText(/一次就答对/).count()) firstTrySeen += 1
            answered = true
          } else if (await page.locator('.feedback-panel.is-reviewed').count()) {
            answered = true
          }
        }
        if (!answered) break
        const nextBtn = page.locator('.feedback-actions button', { hasText: /下一题|完成练习/ }).first()
        if (await nextBtn.count()) { await nextBtn.click(); await page.waitForTimeout(400) }
        else break
      } else {
        const skip = page.locator('.answer-actions button', { hasText: /看解析/ }).first()
        if (!(await skip.count())) break
        await skip.click()
        await page.waitForTimeout(350)
        const nextBtn = page.locator('.feedback-actions button', { hasText: /下一题|完成练习/ }).first()
        if (await nextBtn.count()) { await nextBtn.click(); await page.waitForTimeout(400) }
        else break
      }
    }
    await page.waitForTimeout(400)
    await page.screenshot({ path: path.join(shots, '17c-similar-result.png'), fullPage: true })
    const sAfterSimilar = await state(page)
    const changed = sAfterSimilar.wrongs.filter((w) => {
      const before = sBeforeSimilar.wrongs.find((x) => x.id === w.id)
      return before && JSON.stringify(before) !== JSON.stringify(w)
    })
    log('similar practice from wrong detail completes', sAfterSimilar.sessions.length === sBeforeSimilar.sessions.length + 1 && (await page.locator('.result-hero').count()) > 0, `sessions ${sBeforeSimilar.sessions.length} -> ${sAfterSimilar.sessions.length}`)
    log('similar practice updates wrong review progress', changed.length > 0, `changed=${changed.length} ${changed.map((w) => `${w.id}:${w.status}/r${w.reviewCount}`).join(', ')}`)
    log('correct-answer feedback rendered', correctPhaseSeen > 0, `correct phases=${correctPhaseSeen}, firstTry=${firstTrySeen}`)
    const backToWrongs = page.getByRole('button', { name: /回到错题本/ }).first()
    if (await backToWrongs.count()) { await backToWrongs.click(); await page.waitForTimeout(500) }
  } else {
    log('similar practice from wrong detail completes', false, 'no chn-words wrong card found via search')
  }

  // 8c. Review flow from wrong book due banner
  await page.locator('.side-nav-item', { hasText: '错题本' }).click()
  await page.waitForTimeout(500)
  const reviewBtn = page.getByRole('button', { name: /开始复习/ }).first()
  if (await reviewBtn.count()) {
    const sBeforeReview = await state(page)
    await reviewBtn.click()
    await page.waitForTimeout(600)
    const reviewHead = await page.locator('.practice-intro').innerText().catch(() => '')
    log('review practice starts from due banner', /错题复习/.test(reviewHead), reviewHead.replace(/\n/g, ' / ').slice(0, 60))
    await page.screenshot({ path: path.join(shots, '17d-review-question.png') })
    for (let guard = 0; guard < 12; guard++) {
      if (await page.locator('.result-hero').count()) break
      const skip = page.locator('.answer-actions button', { hasText: /看解析/ }).first()
      if (!(await skip.count())) break
      await skip.click()
      await page.waitForTimeout(300)
      const nextBtn = page.locator('.feedback-actions button', { hasText: /下一题|完成练习/ }).first()
      if (!(await nextBtn.count())) break
      await nextBtn.click()
      await page.waitForTimeout(350)
    }
    await page.waitForTimeout(400)
    const sAfterReview = await state(page)
    const changedReview = sAfterReview.wrongs.filter((w) => {
      const before = sBeforeReview.wrongs.find((x) => x.id === w.id)
      return before && JSON.stringify(before) !== JSON.stringify(w)
    })
    log('review session records and updates schedule', sAfterReview.sessions.length === sBeforeReview.sessions.length + 1 && changedReview.length > 0, `sessions ${sBeforeReview.sessions.length} -> ${sAfterReview.sessions.length}, wrongs updated=${changedReview.length}`)
    await page.screenshot({ path: path.join(shots, '17e-review-result.png'), fullPage: true })
    const backToWrongs = page.getByRole('button', { name: /回到错题本/ }).first()
    if (await backToWrongs.count()) { await backToWrongs.click(); await page.waitForTimeout(500) }
  } else {
    log('review practice starts from due banner', false, 'no due banner button')
  }

  // 9. Growth
  await page.locator('.side-nav-item', { hasText: '成长记录' }).click()
  await page.waitForTimeout(500)
  const gText = await page.locator('.app-content').innerText()
  log('growth renders', gText.includes('成长徽章') || gText.includes('徽章'), gText.slice(0, 50).replace(/\n/g, ' / '))
  await page.screenshot({ path: path.join(shots, '18-growth.png'), fullPage: true })

  // 9b. Weekly report card + printable report
  const weeklyText = await page.locator('.weekly-card').innerText()
  const [weeklyPopup] = await Promise.all([
    page.waitForEvent('popup', { timeout: 10000 }),
    page.locator('.weekly-card button', { hasText: '打印周报' }).click(),
  ])
  await weeklyPopup.waitForSelector('.sheet', { timeout: 10000 })
  const weeklySheet = await weeklyPopup.locator('.sheet').innerText()
  await weeklyPopup.screenshot({ path: path.join(shots, '43-weekly-report.png'), fullPage: true })
  await weeklyPopup.close()
  log('weekly report card and printable report work', weeklyText.includes('本周学习报告') && weeklyText.includes('一次答对率') && weeklySheet.includes('本周学习报告') && weeklySheet.includes('下周建议'), weeklyText.slice(0, 60).replace(/\n/g, ' / '))

  // 10. Profile modal
  await page.locator('.profile-btn').first().click()
  await page.waitForTimeout(300)
  await page.screenshot({ path: path.join(shots, '19-profile.png') })
  const profText = await page.locator('.modal').innerText()
  log('profile modal shows local data notice', profText.includes('本地离线版') && profText.includes('清空全部学习数据'), '')
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)

  // 10b. Senior stage (Jiangsu · Nanjing)
  const isSeniorKp = (kpId) => kpId.startsWith('smath-') || kpId.startsWith('schn-') || kpId.startsWith('seng-')
  await page.locator('.side-stage .seg-btn', { hasText: '高中' }).click()
  await page.waitForTimeout(600)
  const sSenior0 = await state(page)
  log('switch to senior stage', sSenior0.profile.stage === 'senior' && sSenior0.profile.grade === '高一', `stage=${sSenior0.profile.stage} grade=${sSenior0.profile.grade}`)
  const seniorHome = await page.locator('body').innerText()
  log('senior dashboard shows region and empty state', seniorHome.includes('江苏 · 南京') && seniorHome.includes('高中') && seniorHome.includes('错题本还是空的'), '')
  await page.screenshot({ path: path.join(shots, '23-senior-dashboard-empty.png'), fullPage: true })

  // senior single import
  await page.locator('.side-quick-btn', { hasText: '导入错题' }).click()
  await page.waitForSelector('.import-tabs')
  await page.waitForTimeout(200)
  const importNote = await page.locator('.import-stage-note').innerText()
  const kpOptionValues = await page.locator('#import-kp option').evaluateAll((els) => els.map((el) => el.value))
  log('senior import modal scoped to senior kps', importNote.includes('高中') && kpOptionValues.includes('smath-set') && !kpOptionValues.includes('math-word'), `options=${kpOptionValues.length}`)
  await page.locator('#import-stem').fill('已知集合 A＝{1,2,3}，B＝{2,3,4}，则 A∩B 中元素的个数为____')
  await page.waitForTimeout(200)
  const autoKp = await page.locator('#import-kp').inputValue()
  log('senior import auto-matches kp', autoKp === 'smath-set', `kp=${autoKp}`)
  await page.locator('#import-correct').fill('2')
  await page.locator('#import-student').fill('3')
  await page.screenshot({ path: path.join(shots, '24-senior-import.png') })
  await page.getByRole('button', { name: /保存并分析/ }).click()
  await page.waitForTimeout(600)
  const sSenior1 = await state(page)
  const seniorWrongs1 = sSenior1.wrongs.filter((w) => isSeniorKp(w.kpId))
  log('senior single import saved', seniorWrongs1.length === 1 && seniorWrongs1[0].kpId === 'smath-set' && sSenior1.wrongs.length === s2.wrongs.length + 1, `senior=${seniorWrongs1.length} total=${sSenior1.wrongs.length}`)

  // senior batch import
  await page.locator('.side-quick-btn', { hasText: '导入错题' }).click()
  await page.waitForSelector('.import-tabs')
  await page.getByRole('tab', { name: /批量粘贴/ }).click()
  const seniorBatch = [
    '【数学】已知椭圆 x²/25＋y²/9＝1，则离心率 e＝____',
    '我的答案：3/5',
    '正确答案：4/5',
    '错误原因：概念不清',
    '---',
    '【英语】The book ____ I borrowed yesterday is interesting.（用定语从句关系词填空）',
    '我的答案：who',
    '正确答案：which',
    '错误原因：概念不清',
  ].join('\n')
  await page.locator('#batch-text').fill(seniorBatch)
  await page.waitForTimeout(400)
  const seniorBatchBtn = page.getByRole('button', { name: /导入 \d+ 道错题/ })
  const seniorBatchLabel = await seniorBatchBtn.innerText().catch(() => '')
  await page.screenshot({ path: path.join(shots, '25-senior-batch.png') })
  if (seniorBatchLabel) { await seniorBatchBtn.click(); await page.waitForTimeout(700) }
  const sSenior2 = await state(page)
  const seniorWrongs2 = sSenior2.wrongs.filter((w) => isSeniorKp(w.kpId))
  log('senior batch import saved', seniorWrongs2.length === 3 && seniorWrongs2.some((w) => w.kpId === 'smath-conic') && seniorWrongs2.some((w) => w.kpId === 'seng-clause'), `btn="${seniorBatchLabel}" senior=${seniorWrongs2.length} kps=${seniorWrongs2.map((w) => w.kpId).join(',')}`)

  // senior insights
  await page.locator('.side-nav-item', { hasText: '学情分析' }).click()
  await page.waitForTimeout(500)
  const senIns = await page.locator('.app-content').innerText()
  log('senior insights renders with region', senIns.includes('江苏 · 南京') && senIns.includes('高中') && senIns.includes('板块掌握地图'), senIns.slice(0, 70).replace(/\n/g, ' / '))
  await page.screenshot({ path: path.join(shots, '26-senior-insights.png'), fullPage: true })

  // senior lessons & practice
  await page.locator('.side-nav-item', { hasText: '专项突破' }).click()
  await page.waitForTimeout(500)
  const senLessonText = await page.locator('.app-content').innerText()
  const lessonHeroTitle = await page.locator('.lesson-hero h2').innerText()
  const senCandidates = await page.locator('.candidate-item').allInnerTexts()
  log('senior lessons show senior kp and textbook', senLessonText.includes('江苏 · 南京') && senLessonText.includes('苏教版（2019）') && senCandidates.length >= 5, `hero="${lessonHeroTitle}" candidates=${senCandidates.length}`)
  await page.screenshot({ path: path.join(shots, '27-senior-lessons.png'), fullPage: true })
  await page.locator('.lesson-tab', { hasText: '例题拆解' }).click()
  await page.waitForTimeout(300)
  for (let i = 0; i < 8; i++) {
    if (await page.locator('.example-answer').count()) break
    const reveal = page.locator('.example-actions button.btn-primary').first()
    if (await reveal.count()) { await reveal.click(); await page.waitForTimeout(250) } else break
  }
  const senAnswerShown = await page.locator('.example-answer').count()
  await page.locator('.lesson-tab', { hasText: '引导练习' }).click()
  await page.waitForTimeout(300)
  const sBeforeSeniorPractice = await state(page)
  await page.getByRole('button', { name: /开始引导练习/ }).first().click()
  await page.waitForTimeout(600)
  const senInPractice = await page.locator('.practice-card').count()
  log('senior lesson example and practice start', senAnswerShown > 0 && senInPractice > 0, `answer=${senAnswerShown} practice=${senInPractice}`)
  await page.screenshot({ path: path.join(shots, '28-senior-practice.png') })
  if (senInPractice > 0) {
    for (let guard = 0; guard < 14; guard++) {
      if (await page.locator('.result-hero').count()) break
      const skip = page.locator('.answer-actions button', { hasText: /看解析/ }).first()
      if (!(await skip.count())) break
      await skip.click()
      await page.waitForTimeout(300)
      const nextBtn = page.locator('.feedback-actions button', { hasText: /下一题|完成练习/ }).first()
      if (!(await nextBtn.count())) break
      await nextBtn.click()
      await page.waitForTimeout(350)
    }
    await page.waitForTimeout(400)
    const sAfterSeniorPractice = await state(page)
    const newAttempts = sAfterSeniorPractice.attempts.slice(sBeforeSeniorPractice.attempts.length)
    const seniorAttempts = newAttempts.filter((a) => isSeniorKp(a.kpId))
    log('senior practice records senior attempts', seniorAttempts.length >= 3 && seniorAttempts.length === newAttempts.length, `attempts=${newAttempts.length} senior=${seniorAttempts.length} kps=${Array.from(new Set(newAttempts.map((a) => a.kpId))).join(',')}`)
    await page.screenshot({ path: path.join(shots, '29-senior-result.png'), fullPage: true })
    const backBtn = page.getByRole('button', { name: /回到专项突破|回到错题本/ }).first()
    if (await backBtn.count()) { await backBtn.click(); await page.waitForTimeout(500) }
  }

  // senior wrong book isolation
  await page.locator('.side-nav-item', { hasText: '错题本' }).click()
  await page.waitForTimeout(500)
  const senCards = await page.locator('.wrong-card').count()
  log('senior wrong book isolates senior data', senCards === 3, `cards=${senCards}`)
  await page.screenshot({ path: path.join(shots, '30-senior-wrongbook.png'), fullPage: true })

  // 10c. File import: image OCR / PDF / Word
  const openFileTab = async () => {
    await page.locator('.side-quick-btn', { hasText: '导入错题' }).click()
    await page.waitForSelector('.import-tabs')
    await page.getByRole('tab', { name: /图片 \/ 文件/ }).click()
    await page.waitForSelector('#file-import-input', { state: 'attached' })
  }
  const waitForImportIdle = async (timeout = 90000) => {
    await page.waitForSelector('.file-draft', { timeout })
    await page.waitForFunction(() => !document.querySelector('.file-progress'), null, { timeout })
    await page.waitForTimeout(300)
  }
  const fillDraft = async (index, { correct, student, type } = {}) => {
    const draft = page.locator('.file-draft').nth(index)
    if (correct != null) {
      if (type === 'choice') await draft.locator('select[aria-label="正确答案"]').selectOption(correct)
      else await draft.locator('input[aria-label="正确答案"]').fill(correct)
    }
    if (student != null) {
      if (type === 'choice') await draft.locator('select[aria-label="孩子的答案"]').selectOption(student)
      else await draft.locator('input[aria-label="孩子的答案"]').fill(student)
    }
  }

  // 10c-1. 图片：离线 OCR
  await openFileTab()
  await page.waitForTimeout(200)
  const fileTabText = await page.locator('.modal').innerText()
  log('file import tab offers image / PDF / Word', fileTabText.includes('图片 / 文件') && fileTabText.includes('选择图片 / PDF / Word') && fileTabText.includes('PDF') && fileTabText.includes('Word'), '')
  await page.screenshot({ path: path.join(shots, '31-file-import-empty.png') })
  await page.setInputFiles('#file-import-input', path.join(root, 'scripts', '.ocr-test.png'))
  await waitForImportIdle()
  const imgDrafts = await page.locator('.file-draft').count()
  const imgKps = await page.locator('.file-draft select[aria-label="考点"]').evaluateAll((els) => els.map((el) => el.value))
  const imgThumbs = await page.locator('.file-draft-thumb img').count()
  const imgDisabled = await page.locator('.file-import .import-footer .btn-primary').isDisabled()
  log('image OCR creates editable drafts with cropped images', imgDrafts === 4 && imgThumbs === 4 && imgKps[0] === 'smath-set' && imgKps[2] === 'seng-grammarfill' && imgKps[3] === 'schn-lang', `drafts=${imgDrafts} thumbs=${imgThumbs} kps=${imgKps.join(',')}`)
  log('file drafts require correct answers before import', imgDisabled, `disabled=${imgDisabled}`)
  // 重新识别图片：替换该图片之前生成的草稿，再重新跑一遍 OCR
  const retryImgBtn = page.locator('.file-drop-actions button', { hasText: '重新识别图片' })
  const retryImgCount = await retryImgBtn.count()
  if (retryImgCount) {
    await retryImgBtn.click()
    await page.waitForSelector('.file-progress', { timeout: 10000 }).catch(() => {})
    await page.waitForFunction(() => !document.querySelector('.file-progress'), null, { timeout: 120000 })
    await page.waitForTimeout(300)
  }
  const imgDraftsAfterRetry = await page.locator('.file-draft').count()
  log('image can be re-recognized', retryImgCount > 0 && imgDraftsAfterRetry === 4, `btn=${retryImgCount} drafts=${imgDraftsAfterRetry}`)
  // 裁剪 / 旋转重识别：打开裁剪面板 → 右转 90° → 左转回 0° → 确认裁剪并识别
  const cropBtn = page.locator('.file-drop-actions button', { hasText: '裁剪 / 旋转重识别' })
  if (await cropBtn.count()) {
    await cropBtn.click()
    await page.waitForSelector('.cropper-panel', { timeout: 10000 })
    await page.locator('.cropper-toolbar button', { hasText: '向右转 90°' }).click()
    await page.waitForTimeout(200)
    const rotatedMeta = await page.locator('.cropper-meta').innerText().catch(() => '')
    await page.screenshot({ path: path.join(shots, '32b-image-cropper.png') })
    await page.locator('.cropper-toolbar button', { hasText: '向左转 90°' }).click()
    await page.waitForTimeout(200)
    await page.locator('.cropper-actions button', { hasText: '确认裁剪并识别' }).click()
    await page.waitForSelector('.file-progress', { timeout: 10000 }).catch(() => {})
    await page.waitForFunction(() => !document.querySelector('.file-progress'), null, { timeout: 120000 })
    await page.waitForTimeout(300)
    const draftsAfterCrop = await page.locator('.file-draft').count()
    log('image cropper rotates and re-recognizes', rotatedMeta.includes('90°') && draftsAfterCrop === 4, `meta="${rotatedMeta}" drafts=${draftsAfterCrop}`)
  } else {
    log('image cropper rotates and re-recognizes', false, 'crop button missing')
  }
  await page.screenshot({ path: path.join(shots, '32-file-import-image.png') })
  await fillDraft(0, { correct: 'A', type: 'choice' })
  await fillDraft(1, { correct: '80' })
  await fillDraft(2, { correct: 'bought' })
  // 第 4 题 OCR 只认出 A、B 两个选项：先补上 C 选项，再选 C
  const d4 = page.locator('.file-draft').nth(3)
  await d4.locator('.file-draft-options-edit summary').click()
  await d4.locator('input[aria-label="选项 C"]').fill('我们要养成认真思考的好习惯。')
  await fillDraft(3, { correct: 'C', type: 'choice' })
  await page.waitForTimeout(200)
  const imgBtnLabel = await page.locator('.file-import .import-footer .btn-primary').innerText().catch(() => '')
  log('image drafts become importable after filling answers', imgBtnLabel.includes('导入 4 道错题'), `btn="${imgBtnLabel.replace(/\n/g, ' ')}"`)
  await page.screenshot({ path: path.join(shots, '33-file-import-image-filled.png') })
  if (imgBtnLabel.includes('导入 4 道错题')) {
    await page.locator('.file-import .import-footer .btn-primary').click()
    await page.waitForTimeout(800)
  }
  const sAfterImage = await state(page)
  const imgWrongs = sAfterImage.wrongs.filter((w) => w.source && w.source.startsWith('图片识别'))
  const imgsAfterImage = await idbImages(page)
  log('image import saves wrongs with attachments', imgWrongs.length === 4 && imgWrongs.every((w) => !w.imageDataUrl) && imgWrongs.every((w) => typeof imgsAfterImage[w.id] === 'string' && imgsAfterImage[w.id].startsWith('data:image/jpeg')) && imgWrongs.some((w) => w.kpId === 'smath-set' && w.type === 'choice' && w.correctAnswer === 'A' && w.studentAnswer === '未作答') && imgWrongs.some((w) => w.kpId === 'schn-lang' && w.options && w.options.length === 3), `count=${imgWrongs.length} idb=${Object.keys(imgsAfterImage).length} kps=${imgWrongs.map((w) => w.kpId).join(',')}`)

  // 10c-2. PDF（文字层）
  await openFileTab()
  await page.setInputFiles('#file-import-input', path.join(root, 'scripts', '.test-text.pdf'))
  await waitForImportIdle(45000)
  const pdfDrafts = await page.locator('.file-draft').count()
  const pdfKps = await page.locator('.file-draft select[aria-label="考点"]').evaluateAll((els) => els.map((el) => el.value))
  log('PDF text layer splits into questions', pdfDrafts === 5 && pdfKps.join(',') === 'smath-set,schn-lang,smath-func,seng-grammarfill,schn-classic', `drafts=${pdfDrafts} kps=${pdfKps.join(',')}`)
  log('PDF worker loaded on demand', heavyRequests.some((u) => u.includes('pdf.worker')), `heavyRequests=${heavyRequests.length}`)
  await fillDraft(0, { correct: 'A', type: 'choice' })
  await fillDraft(1, { correct: 'C', type: 'choice' })
  await fillDraft(2, { correct: '80' })
  await fillDraft(3, { correct: 'bought' })
  await fillDraft(4, { correct: '青，取之于蓝，而青于蓝' })
  await page.waitForTimeout(200)
  await page.screenshot({ path: path.join(shots, '34-file-import-pdf.png') })
  const pdfBtnLabel = await page.locator('.file-import .import-footer .btn-primary').innerText().catch(() => '')
  if (pdfBtnLabel.includes('导入 5 道错题')) {
    await page.locator('.file-import .import-footer .btn-primary').click()
    await page.waitForTimeout(800)
  }
  const sAfterPdf = await state(page)
  const pdfWrongs = sAfterPdf.wrongs.filter((w) => w.source && w.source.startsWith('PDF 导入'))
  log('PDF import saves wrongs', pdfWrongs.length === 5 && pdfWrongs.some((w) => w.kpId === 'smath-func') && pdfWrongs.some((w) => w.kpId === 'schn-classic'), `btn="${pdfBtnLabel.replace(/\n/g, ' ')}" count=${pdfWrongs.length} kps=${pdfWrongs.map((w) => w.kpId).join(',')}`)

  // 10c-3. 扫描版 PDF：没有文字层，渲染后 OCR
  await openFileTab()
  await page.setInputFiles('#file-import-input', path.join(root, 'scripts', '.test-scan.pdf'))
  await waitForImportIdle()
  const scanDrafts = await page.locator('.file-draft').count()
  const scanNotes = await page.locator('.file-alert.is-info').allInnerTexts()
  log('scanned PDF falls back to OCR', scanDrafts === 4 && scanNotes.some((t) => t.includes('扫描图片')), `drafts=${scanDrafts} notes=${scanNotes.join(' / ').slice(0, 70)}`)
  await page.screenshot({ path: path.join(shots, '35-file-import-scanned-pdf.png') })
  await page.locator('.file-import .import-footer').getByRole('button', { name: '取消' }).click()
  await page.waitForTimeout(400)

  // 10c-4. Word（.docx）
  await openFileTab()
  await page.setInputFiles('#file-import-input', path.join(root, 'scripts', '.test.docx'))
  await waitForImportIdle(30000)
  const docxDrafts = await page.locator('.file-draft').count()
  const docxKps = await page.locator('.file-draft select[aria-label="考点"]').evaluateAll((els) => els.map((el) => el.value))
  const docxAnswer3 = await page.locator('.file-draft').nth(2).locator('input[aria-label="正确答案"]').inputValue()
  const docxReady = await page.locator('.file-draft-ready').count()
  log('Word docx parses questions and answer hints', docxDrafts === 4 && docxKps.join(',') === 'smath-ineq,seng-grammarfill,schn-lang,smath-trig' && docxAnswer3 === 'B' && docxReady === 1, `drafts=${docxDrafts} kps=${docxKps.join(',')} answer3=${docxAnswer3} ready=${docxReady}`)
  await fillDraft(0, { correct: '最大值为 3，最小值为 -1' })
  await fillDraft(1, { correct: 'B', type: 'choice' })
  await fillDraft(3, { correct: '1' })
  await page.waitForTimeout(200)
  await page.screenshot({ path: path.join(shots, '36-file-import-docx.png') })
  const docxBtnLabel = await page.locator('.file-import .import-footer .btn-primary').innerText().catch(() => '')
  if (docxBtnLabel.includes('导入 4 道错题')) {
    await page.locator('.file-import .import-footer .btn-primary').click()
    await page.waitForTimeout(800)
  }
  const sAfterDocx = await state(page)
  const docxWrongs = sAfterDocx.wrongs.filter((w) => w.source && w.source.startsWith('Word 导入'))
  log('Word import saves wrongs', docxWrongs.length === 4 && docxWrongs.some((w) => w.kpId === 'schn-lang' && w.correctAnswer === 'B') && docxWrongs.some((w) => w.kpId === 'smath-trig'), `btn="${docxBtnLabel.replace(/\n/g, ' ')}" count=${docxWrongs.length} kps=${docxWrongs.map((w) => w.kpId).join(',')}`)

  // 10c-5. 旧版 .doc 给出明确提示
  await openFileTab()
  await page.setInputFiles('#file-import-input', { name: '旧版错题.doc', mimeType: 'application/msword', buffer: Buffer.from('legacy doc') })
  await page.waitForSelector('.file-alert.is-error', { timeout: 10000 })
  const docErr = await page.locator('.file-alert.is-error').innerText()
  log('legacy .doc shows friendly error', docErr.includes('另存为') && docErr.includes('.docx'), docErr.replace(/\n/g, ' ').slice(0, 60))
  await page.screenshot({ path: path.join(shots, '37-file-import-doc-error.png') })
  await page.locator('.file-import .import-footer').getByRole('button', { name: '取消' }).click()
  await page.waitForTimeout(400)

  const sAfterFiles = await state(page)
  const seniorTotalAfterFiles = sAfterFiles.wrongs.filter((w) => isSeniorKp(w.kpId)).length
  log('file imports keep senior data isolated', seniorTotalAfterFiles === 16 && sAfterFiles.wrongs.length === s2.wrongs.length + 16, `senior=${seniorTotalAfterFiles} total=${sAfterFiles.wrongs.length}`)

  // switch back to primary: both stages preserved
  await page.locator('.side-stage .seg-btn', { hasText: '小学' }).click()
  await page.waitForTimeout(600)
  const sBackPrimary = await state(page)
  const primaryWrongsAfter = sBackPrimary.wrongs.filter((w) => !isSeniorKp(w.kpId))
  log('switch back to primary keeps both stages', sBackPrimary.profile.stage === 'primary' && sBackPrimary.profile.grade === '五年级' && primaryWrongsAfter.length === s2.wrongs.length && sBackPrimary.wrongs.length === s2.wrongs.length + 16, `stage=${sBackPrimary.profile.stage} grade=${sBackPrimary.profile.grade} primary=${primaryWrongsAfter.length} total=${sBackPrimary.wrongs.length}`)
  await page.locator('.side-stage .seg-btn', { hasText: '高中' }).click()
  await page.waitForTimeout(600)
  await page.locator('.side-nav-item', { hasText: '错题本' }).click()
  await page.waitForTimeout(500)
  const sBackSenior = await state(page)
  const seniorBackCards = await page.locator('.wrong-card').count()
  const seniorBackTotal = sBackSenior.wrongs.filter((w) => isSeniorKp(w.kpId)).length
  log('switch back to senior keeps senior data', sBackSenior.profile.stage === 'senior' && seniorBackCards === 8 && seniorBackTotal === 16, `stage=${sBackSenior.profile.stage} cards=${seniorBackCards} seniorTotal=${seniorBackTotal}`)

  // 11. Desktop overflow check
  const overflowDesktop = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }))
  log('no horizontal overflow desktop', overflowDesktop.sw <= overflowDesktop.iw + 1, JSON.stringify(overflowDesktop))

  // 12. Reload persistence
  await page.reload({ waitUntil: 'load' })
  await page.waitForSelector('.app-shell')
  await page.waitForTimeout(300)
  const sReload = await state(page)
  const seniorReload = sReload ? sReload.wrongs.filter((w) => isSeniorKp(w.kpId)).length : -1
  log('state persists after reload', sReload && sReload.wrongs.length === sSenior2.wrongs.length + 13 && sReload.profile.stage === 'senior' && seniorReload === 16, `wrongs=${sReload?.wrongs?.length} stage=${sReload?.profile?.stage} senior=${seniorReload}`)

  // 12b. Images live in IndexedDB (not localStorage) and are restored into the UI after reload
  const imgsReload = await idbImages(page)
  const localImgCount = sReload.wrongs.filter((w) => w.imageDataUrl).length
  log('images persist in IndexedDB not localStorage', Object.keys(imgsReload).length === 4 && localImgCount === 0, `idb=${Object.keys(imgsReload).length} localStorageImages=${localImgCount}`)
  await page.locator('.side-nav-item', { hasText: '错题本' }).click()
  await page.waitForTimeout(500)
  await page.locator('.search-box input').fill('语病')
  await page.waitForTimeout(500)
  let reloadImgSeen = false
  const imgCards = await page.locator('.wrong-card').count()
  for (let i = 0; i < Math.min(imgCards, 4) && !reloadImgSeen; i += 1) {
    await page.locator('.wrong-card').nth(i).click()
    await page.waitForSelector('.modal')
    await page.waitForTimeout(250)
    if (await page.locator('.modal img[alt="原题图片"]').count()) reloadImgSeen = true
    await page.keyboard.press('Escape')
    await page.waitForTimeout(300)
  }
  log('image restored from IndexedDB into wrong detail after reload', reloadImgSeen, `cards=${imgCards}`)

  // 13. Backup export / import
  await page.locator('.profile-btn').first().click()
  await page.waitForSelector('.modal')
  await page.waitForTimeout(300)
  await page.screenshot({ path: path.join(shots, '40-profile-backup.png'), fullPage: true })
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 20000 }),
    page.locator('.backup-zone button', { hasText: '导出备份' }).click(),
  ])
  const backupPath = path.join(shots, 'backup-export.json')
  await download.saveAs(backupPath)
  const backup = JSON.parse(fs.readFileSync(backupPath, 'utf8'))
  const backupWrongs = backup?.data?.wrongs ?? []
  const backupImgCount = backupWrongs.filter((w) => typeof w.imageDataUrl === 'string' && w.imageDataUrl.startsWith('data:image/jpeg')).length
  log('backup export contains both stages and images', backup?.app === 'shijie-learning' && backupWrongs.length === sReload.wrongs.length && backupImgCount === 4 && Array.isArray(backup.data.attempts) && Array.isArray(backup.data.sessions) && backup.data.profile?.stage === 'senior', `wrongs=${backupWrongs.length} imgs=${backupImgCount} attempts=${backup.data?.attempts?.length} sessions=${backup.data?.sessions?.length}`)
  const backupTip = await page.locator('.backup-tip').innerText()
  log('backup section shows migration guidance and last backup time', backupTip.includes('换设备迁移') && backupTip.includes('上次导出'), backupTip.slice(0, 70))

  // clear current (senior) stage data, then restore from backup
  await page.locator('.danger-zone button', { hasText: '清空数据' }).click()
  await page.locator('.danger-zone button', { hasText: '确认清空' }).click()
  await page.waitForTimeout(700)
  const sAfterClear = await state(page)
  const seniorAfterClear = sAfterClear.wrongs.filter((w) => isSeniorKp(w.kpId)).length
  log('clear current stage before restore', seniorAfterClear === 0 && sAfterClear.wrongs.length === sReload.wrongs.length - 16, `senior=${seniorAfterClear} total=${sAfterClear.wrongs.length}`)

  await page.locator('.profile-btn').first().click()
  await page.waitForSelector('.modal')
  await page.setInputFiles('.backup-zone input[type=file]', backupPath)
  await page.waitForSelector('.backup-confirm', { timeout: 10000 })
  const confirmText = await page.locator('.backup-confirm').innerText()
  await page.screenshot({ path: path.join(shots, '41-profile-import-confirm.png'), fullPage: true })
  await page.locator('.backup-confirm button', { hasText: '确认恢复' }).click()
  await page.waitForTimeout(1200)
  const sAfterRestore = await state(page)
  const imgsAfterRestore = await idbImages(page)
  const seniorAfterRestore = sAfterRestore.wrongs.filter((w) => isSeniorKp(w.kpId)).length
  log('backup import restores all data and images', sAfterRestore.wrongs.length === sReload.wrongs.length && seniorAfterRestore === 16 && sAfterRestore.attempts.length === sReload.attempts.length && sAfterRestore.sessions.length === sReload.sessions.length && Object.keys(imgsAfterRestore).length === 4 && confirmText.includes('道错题'), `wrongs=${sAfterRestore.wrongs.length} senior=${seniorAfterRestore} attempts=${sAfterRestore.attempts.length} idb=${Object.keys(imgsAfterRestore).length}`)

  // 14. Worksheet export (printable sheet)
  await page.locator('.side-nav-item', { hasText: '错题本' }).click()
  await page.waitForTimeout(400)
  const searchInput = page.locator('.search-box input')
  if (await searchInput.inputValue()) {
    await searchInput.fill('')
    await page.waitForTimeout(300)
  }
  const [popup] = await Promise.all([
    page.waitForEvent('popup', { timeout: 10000 }),
    page.locator('.filter-right button', { hasText: '导出练习卷' }).click(),
  ])
  await popup.waitForSelector('.question', { timeout: 10000 })
  const wsQuestions = await popup.locator('.question').count()
  const wsTitle = await popup.title()
  const wsAnswersHidden = await popup.locator('#answers').evaluate((el) => getComputedStyle(el).display === 'none')
  await popup.locator('#toggle-answers').check()
  const wsAnswersShown = await popup.locator('#answers').evaluate((el) => getComputedStyle(el).display !== 'none')
  const wsText = await popup.locator('body').innerText()
  await popup.screenshot({ path: path.join(shots, '42-worksheet.png'), fullPage: true })
  await popup.close()
  log('worksheet export opens printable sheet with answers toggle', wsQuestions === 16 && wsAnswersHidden && wsAnswersShown && wsText.includes('参考答案') && wsText.includes('打印 / 另存为 PDF'), `questions=${wsQuestions} title=${wsTitle}`)

  // 15. Retry wrongs (online re-practice from filtered wrongs) + scratchpad + pause timer
  await page.locator('.filter-right button', { hasText: '重练错题' }).click()
  await page.waitForSelector('.practice-card', { timeout: 10000 })
  const retryIntro = await page.locator('.practice-intro').innerText()
  const retryCard = await page.locator('.practice-card').innerText()
  await page.locator('.practice-tool-btn', { hasText: '草稿纸' }).click()
  await page.waitForSelector('.scratchpad-canvas', { timeout: 5000 })
  const padBox = await page.locator('.scratchpad-canvas').boundingBox()
  if (padBox) {
    await page.mouse.move(padBox.x + 40, padBox.y + 40)
    await page.mouse.down()
    await page.mouse.move(padBox.x + 140, padBox.y + 90)
    await page.mouse.up()
    await page.waitForTimeout(150)
  }
  const undoEnabled = !(await page.locator('.scratchpad button', { hasText: '撤销' }).isDisabled())
  await page.screenshot({ path: path.join(shots, '44-retry-practice.png') })
  log('practice scratchpad opens and records strokes', undoEnabled, `undoEnabled=${undoEnabled}`)
  await page.locator('.practice-timer-btn').click()
  await page.waitForSelector('.practice-paused', { timeout: 5000 })
  const pausedHidden = (await page.locator('.question-stem').count()) === 0
  await page.locator('.practice-paused button', { hasText: '继续练习' }).click()
  await page.waitForSelector('.question-stem', { timeout: 5000 })
  const resumedVisible = (await page.locator('.question-stem').count()) > 0
  log('practice pause hides question and resumes cleanly', pausedHidden && resumedVisible, `hidden=${pausedHidden} resumed=${resumedVisible}`)
  await page.locator('.practice-exit').click()
  await page.waitForTimeout(300)
  const leaveBtn = page.locator('.modal button', { hasText: '离开练习' }).first()
  if (await leaveBtn.count()) {
    await leaveBtn.click()
    await page.waitForTimeout(500)
  }
  log('retry wrongs starts practice from filtered wrongs', retryIntro.includes('错题重练') && retryIntro.includes('答对后自动更新复习计划') && retryCard.includes('来自错题重练'), retryIntro.replace(/\n/g, ' / ').slice(0, 70))

  // 16. Bulk manage in wrong book (select 2 -> mark mastered)
  await page.locator('.filter-right button', { hasText: '批量管理' }).click()
  await page.waitForSelector('.bulk-bar', { timeout: 5000 })
  await page.locator('.wrong-card').nth(0).click()
  await page.locator('.wrong-card').nth(1).click()
  await page.waitForTimeout(200)
  const bulkSelectedText = await page.locator('.bulk-count').innerText()
  await page.screenshot({ path: path.join(shots, '45-wrongbook-bulk.png') })
  await page.locator('.bulk-bar-actions button', { hasText: '标记已掌握' }).click()
  await page.waitForTimeout(400)
  const sAfterBulk = await state(page)
  const seniorMasteredAfterBulk = sAfterBulk.wrongs.filter((w) => isSeniorKp(w.kpId) && w.status === 'mastered').length
  log('wrong book bulk mode marks selected wrongs mastered', bulkSelectedText.includes('2') && seniorMasteredAfterBulk >= 2, `selected="${bulkSelectedText}" mastered=${seniorMasteredAfterBulk}`)

  await ctx.close()

  // Mobile
  const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
  const mp = await mctx.newPage()
  mp.on('console', (msg) => { if (msg.type() === 'error') errors.push('[mobile console] ' + msg.text()) })
  mp.on('pageerror', (err) => errors.push('[mobile pageerror] ' + err.message))
  await mp.goto(url, { waitUntil: 'load' })
  await mp.waitForSelector('.app-shell')
  await mp.waitForTimeout(500)
  const mOverflow = await mp.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }))
  log('no horizontal overflow mobile', mOverflow.sw <= mOverflow.iw + 1, JSON.stringify(mOverflow))
  await mp.screenshot({ path: path.join(shots, '20-mobile-dashboard.png'), fullPage: true })
  const mobileStageBtn = mp.locator('.mobile-stage-btn')
  const hasMobileStageBtn = await mobileStageBtn.count()
  if (hasMobileStageBtn) {
    await mobileStageBtn.click()
    await mp.waitForTimeout(600)
    const mSeniorText = await mp.locator('body').innerText()
    const mOverflowSenior = await mp.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }))
    log('mobile stage switch to senior works', mSeniorText.includes('高中 · 江苏 · 南京') && mSeniorText.includes('错题本还是空的') && mOverflowSenior.sw <= mOverflowSenior.iw + 1, JSON.stringify(mOverflowSenior))
    await mp.screenshot({ path: path.join(shots, '23b-mobile-senior.png'), fullPage: true })
  } else {
    log('mobile stage switch to senior works', false, 'mobile stage button missing')
  }
  await mp.locator('.mobile-tabbar button', { hasText: '错题' }).click()
  await mp.waitForTimeout(500)
  await mp.screenshot({ path: path.join(shots, '21-mobile-wrongbook.png'), fullPage: true })
  const mOverflow2 = await mp.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }))
  log('no horizontal overflow mobile wrongbook', mOverflow2.sw <= mOverflow2.iw + 1, JSON.stringify(mOverflow2))

  // mobile file import (empty state -> tab -> OCR drafts)
  const mobileImportBtn = mp.getByRole('button', { name: /导入第一道错题|导入错题/ }).first()
  if (await mobileImportBtn.count()) {
    await mobileImportBtn.click()
    await mp.waitForSelector('.import-tabs')
    await mp.getByRole('tab', { name: /图片 \/ 文件/ }).click()
    await mp.waitForSelector('#file-import-input', { state: 'attached' })
    await mp.waitForTimeout(300)
    const mTabOverflow = await mp.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }))
    const mTabCount = await mp.locator('.import-tab').count()
    log('mobile file import tab fits without overflow', mTabOverflow.sw <= mTabOverflow.iw + 1 && mTabCount === 3, JSON.stringify(mTabOverflow))
    await mp.screenshot({ path: path.join(shots, '38-mobile-file-import.png') })
    await mp.setInputFiles('#file-import-input', path.join(root, 'scripts', '.ocr-test.png'))
    await mp.waitForSelector('.file-draft', { timeout: 60000 })
    await mp.waitForFunction(() => !document.querySelector('.file-progress'), null, { timeout: 60000 })
    await mp.waitForTimeout(300)
    const mDraftCount = await mp.locator('.file-draft').count()
    const mDraftOverflow = await mp.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }))
    log('mobile image OCR drafts fit without overflow', mDraftOverflow.sw <= mDraftOverflow.iw + 1 && mDraftCount === 4, `drafts=${mDraftCount} ${JSON.stringify(mDraftOverflow)}`)
    await mp.screenshot({ path: path.join(shots, '39-mobile-file-drafts.png') })
    await mp.locator('.file-import .import-footer').getByRole('button', { name: '取消' }).click()
    await mp.waitForTimeout(300)
  } else {
    log('mobile file import tab fits without overflow', false, 'no import button on mobile wrong book')
  }
  await mp.locator('.mobile-tabbar button', { hasText: '学情' }).click()
  await mp.waitForTimeout(500)
  await mp.screenshot({ path: path.join(shots, '22-mobile-insights.png'), fullPage: true })
  await mctx.close()

  // E: Service Worker 更新提示（首访不误报；发布新 sw.js 后出现“发现新版本”）
  {
    const uctx = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    const up = await uctx.newPage()
    up.on('console', (msg) => { if (msg.type() === 'error') errors.push('[update console] ' + msg.text()) })
    up.on('pageerror', (err) => errors.push('[update pageerror] ' + err.message))
    await up.goto(url, { waitUntil: 'load' })
    await up.waitForSelector('.app-shell')
    await up.evaluate(() => navigator.serviceWorker.ready)
    await up.waitForTimeout(800)
    const updateAfterFirstVisit = await up.locator('.topbar-update').count()
    log('no update prompt on first visit', updateAfterFirstVisit === 0, `banner=${updateAfterFirstVisit}`)
    // 模拟线上发布了一版新的 sw.js
    const swPath = path.join(distDir, 'sw.js')
    const originalSw = fs.readFileSync(swPath, 'utf8')
    fs.appendFileSync(swPath, '\n// e2e-update-marker ' + Date.now() + '\n')
    try {
      await up.evaluate(async () => {
        const reg = await navigator.serviceWorker.getRegistration()
        await reg.update()
      })
      await up.waitForSelector('.topbar-update', { timeout: 15000 })
      const updateText = await up.locator('.topbar-update').innerText()
      await up.screenshot({ path: path.join(shots, '41-update-banner.png') })
      log('update banner appears when new sw.js is published', /发现新版本/.test(updateText), updateText.trim())
      await Promise.all([
        up.waitForEvent('load', { timeout: 15000 }).catch(() => null),
        up.locator('.topbar-update').click(),
      ])
      await up.waitForSelector('.app-shell')
      await up.waitForTimeout(800)
      const updateAfterReload = await up.locator('.topbar-update').count()
      const activeSwController = await up.evaluate(async () => {
        const reg = await navigator.serviceWorker.getRegistration()
        return Boolean(reg && reg.active && navigator.serviceWorker.controller)
      })
      log('clicking update banner reloads into the new version', updateAfterReload === 0 && activeSwController, `banner=${updateAfterReload} controller=${activeSwController}`)
    } finally {
      fs.writeFileSync(swPath, originalSw)
    }
    await uctx.close()
  }
} catch (err) {
  console.error('SCRIPT ERROR:', err)
  errors.push('[script] ' + err.message)
} finally {
  await browser.close()
  server.close()
}

console.log('\nConsole/page errors:', errors.length ? '\n' + errors.join('\n') : 'none')
const failed = results.filter((r) => !r.ok)
console.log(`\nSUMMARY: ${results.length - failed.length}/${results.length} passed`)
process.exit(failed.length ? 1 : 0)
