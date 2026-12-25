import type { Stage, SubjectId, WrongQuestion } from '../types'
import { REGION, SUBJECTS, stageLabel } from '../data/subjects'
import { getKpLabel } from '../data/curriculum'

/**
 * 错题练习卷：把当前筛选出的错题整理成可打印的页面（新窗口打开），
 * 支持直接打印或另存为 PDF，默认不显示答案，勾选后可另起一页附参考答案。
 */

export interface WorksheetOptions {
  stage: Stage
  subject: SubjectId | 'all'
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function escapeHtmlWithBreaks(text: string): string {
  return escapeHtml(text).replace(/\r?\n/g, '<br />')
}

function optionLabel(index: number): string {
  return String.fromCharCode(65 + index)
}

function dateStamp(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

export function buildWorksheetHtml(wrongs: WrongQuestion[], options: WorksheetOptions): string {
  const title = options.subject === 'all' ? '错题练习卷' : `${SUBJECTS[options.subject].name}错题练习卷`
  const dateText = dateStamp()
  const region = options.stage === 'senior' ? ` · ${REGION.label}` : ''

  const items = wrongs
    .map((wrong, index) => {
      const kp = getKpLabel(wrong.kpId)
      const optionsHtml =
        wrong.type === 'choice' && wrong.options?.length
          ? `<ol class="options">${wrong.options
              .map((opt, i) => `<li><span class="opt-key">${optionLabel(i)}.</span> ${escapeHtmlWithBreaks(opt)}</li>`)
              .join('')}</ol>`
          : ''
      const imageHtml = wrong.imageDataUrl
        ? `<div class="q-image"><img src="${wrong.imageDataUrl}" alt="原题图片" /></div>`
        : ''
      const answerArea =
        wrong.type === 'choice' ? '<div class="answer-line">答：________</div>' : '<div class="answer-space"></div>'
      return `
      <section class="question">
        <div class="q-head"><span class="q-num">${index + 1}.</span><span class="q-meta">${escapeHtml(kp)}</span></div>
        <div class="q-stem">${escapeHtmlWithBreaks(wrong.stem)}</div>
        ${optionsHtml}
        ${imageHtml}
        ${answerArea}
      </section>`
    })
    .join('\n')

  const hasAnyReflection = wrongs.some((w) => w.reflection?.trim())

  const answersHtml = wrongs
    .map((wrong, index) => {
      const analysis = wrong.analysis
        ? `<div class="a-analysis">解析：${escapeHtmlWithBreaks(wrong.analysis)}</div>`
        : ''
      const reflection = wrong.reflection
        ? `<div class="a-reflection">反思笔记：${escapeHtmlWithBreaks(wrong.reflection)}</div>`
        : ''
      return `<div class="answer-item"><strong>${index + 1}.</strong> ${escapeHtml(wrong.correctAnswer)}${analysis}${reflection}</div>`
    })
    .join('\n')

  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(title)} · ${dateText}</title>
<style>
  * { box-sizing: border-box; }
  body {
    margin: 0;
    background: #f4f1ea;
    color: #1c2a24;
    font-family: "PingFang SC", "Microsoft YaHei", "Noto Sans SC", system-ui, sans-serif;
    font-size: 14px;
    line-height: 1.75;
  }
  .toolbar {
    position: sticky;
    top: 0;
    z-index: 5;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 12px;
    padding: 10px 18px;
    background: #234d3b;
    color: #fff;
  }
  .print-btn {
    padding: 8px 16px;
    border: none;
    border-radius: 999px;
    background: #fff;
    color: #234d3b;
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
  }
  .toggle {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
    cursor: pointer;
  }
  .toolbar-hint { font-size: 12px; opacity: 0.82; }
  .sheet {
    max-width: 800px;
    margin: 20px auto 40px;
    padding: 32px 36px;
    background: #fff;
    box-shadow: 0 8px 30px rgba(0, 0, 0, 0.08);
  }
  .sheet-head { border-bottom: 2px solid #234d3b; padding-bottom: 14px; margin-bottom: 20px; }
  .sheet-head h1 { margin: 0 0 4px; font-size: 22px; }
  .sheet-sub { margin: 0 0 12px; color: #5b6b63; font-size: 12px; }
  .sheet-info { display: flex; flex-wrap: wrap; gap: 18px; font-size: 13px; }
  .question { padding: 14px 0; border-bottom: 1px dashed #d8d2c4; break-inside: avoid; }
  .q-head { display: flex; align-items: baseline; gap: 8px; margin-bottom: 4px; }
  .q-num { font-weight: 700; }
  .q-meta { font-size: 11px; color: #8a948f; }
  .options { list-style: none; margin: 8px 0 0; padding: 0 0 0 18px; }
  .options li { margin: 2px 0; }
  .opt-key { font-weight: 600; }
  .q-image { margin: 10px 0; }
  .q-image img { max-width: 100%; max-height: 300px; border: 1px solid #e5e0d5; border-radius: 8px; }
  .answer-line { margin-top: 10px; color: #5b6b63; }
  .answer-space { height: 70px; margin-top: 8px; border: 1px dashed #d8d2c4; border-radius: 8px; }
  .answers { display: none; margin-top: 28px; padding-top: 16px; border-top: 2px solid #234d3b; break-before: page; }
  .answers h2 { margin: 0 0 12px; font-size: 17px; }
  .answer-item { padding: 8px 0; border-bottom: 1px dashed #e5e0d5; break-inside: avoid; }
  .a-analysis { margin-top: 4px; color: #5b6b63; font-size: 12.5px; }
  .a-reflection { margin-top: 4px; padding: 4px 8px; border-left: 3px solid #234d3b; background: #f3f7f4; color: #234d3b; font-size: 12.5px; }
  .hide-reflections .a-reflection { display: none; }
  .sheet-foot { margin-top: 24px; color: #8a948f; font-size: 11px; text-align: center; }
  @media (max-width: 640px) {
    .sheet { margin: 0; padding: 20px 16px; }
  }
  @page { size: A4; margin: 14mm 12mm; }
  @media print {
    body { background: #fff; font-size: 12.5px; }
    .no-print { display: none !important; }
    .sheet { max-width: none; margin: 0; padding: 0; box-shadow: none; }
    .answer-space { height: 60px; }
  }
</style>
</head>
<body>
  <div class="toolbar no-print">
    <button type="button" class="print-btn" onclick="window.print()">打印 / 另存为 PDF</button>
    <label class="toggle"><input type="checkbox" id="toggle-answers" /> 显示参考答案</label>
    ${hasAnyReflection ? '<label class="toggle"><input type="checkbox" id="toggle-reflections" checked /> 答案附反思笔记</label>' : ''}
    <span class="toolbar-hint">勾选后答案会另起一页；打印前可先关闭“显示参考答案”。</span>
  </div>
  <main class="sheet">
    <header class="sheet-head">
      <h1>${escapeHtml(title)}</h1>
      <p class="sheet-sub">拾阶错题本 · ${escapeHtml(stageLabel(options.stage))}${region} · ${dateText}</p>
      <div class="sheet-info"><span>姓名：____________</span><span>用时：____________</span><span>得分：____________</span></div>
    </header>
    <div class="questions">${items}</div>
    <section class="answers" id="answers">
      <h2>参考答案</h2>
      ${answersHtml}
    </section>
    <footer class="sheet-foot">拾阶错题本 · 把错题变成台阶</footer>
  </main>
  <script>
    (function () {
      var toggle = document.getElementById('toggle-answers');
      var answers = document.getElementById('answers');
      toggle.addEventListener('change', function () {
        answers.style.display = toggle.checked ? 'block' : 'none';
      });
      var refl = document.getElementById('toggle-reflections');
      if (refl) {
        refl.addEventListener('change', function () {
          answers.classList.toggle('hide-reflections', !refl.checked);
        });
      }
    })();
  </script>
</body>
</html>`
}

/** 在新窗口打开练习卷；若弹窗被拦截则改为下载 HTML 文件 */
export function openWorksheet(wrongs: WrongQuestion[], options: WorksheetOptions): boolean {
  if (!wrongs.length) return false
  const html = buildWorksheetHtml(wrongs, options)
  const win = window.open('', '_blank')
  if (win) {
    win.document.open()
    win.document.write(html)
    win.document.close()
    win.focus()
    return true
  }
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `拾阶练习卷-${dateStamp()}.html`
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  return false
}
