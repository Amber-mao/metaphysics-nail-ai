(function () {
  'use strict'

  const FOCUS_MAP = {
    '财富': 'wealth',
    '爱情': 'love',
    '健康': 'health',
    '事业': 'career',
    '人缘': 'relationship',
    '情绪稳定': 'balance',
  }

  const PILLAR_KEYS = ['year', 'month', 'day', 'hour']
  const WUXING_KEYS = ['wood', 'fire', 'earth', 'metal', 'water']

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;')
  }

  function readInputs() {
    const dateRaw = (document.getElementById('dateValue')?.textContent || '').trim()
    const [y, mo, d] = dateRaw.split('/').map(s => (s || '').trim())
    const timeRaw = (document.getElementById('timeValue')?.textContent || '').trim()
    const [hh, mm] = timeRaw.split(':').map(s => (s || '').trim())
    const birthday = (y && mo && d) ? `${y}-${mo}-${d} ${hh || '12'}:${mm || '00'}` : ''

    const city = (document.getElementById('cityValue')?.textContent || '').trim()

    const selectedChip = document.querySelector('.chip-group .chip.selected')
    const focus = FOCUS_MAP[(selectedChip?.textContent || '').trim()] || 'wealth'

    const selects = document.querySelectorAll('#screen1 .select')
    return {
      birthday,
      focus,
      city,
      nailShape: selects[0]?.value || '',
      accentLevel: selects[1]?.value || '',
      finish: selects[2]?.value || '',
    }
  }

  function fillPillars(pillars) {
    const els = document.querySelectorAll('.pillar-value')
    els.forEach((el, i) => {
      const v = String((pillars && pillars[PILLAR_KEYS[i]]) || '')
      el.innerHTML = v.split('').map(c => `<span class="char">${escapeHtml(c)}</span>`).join('')
    })
  }

  function fillDayMaster(dayMaster, currentMonth) {
    const dmChar = document.querySelector('.dm-char')
    if (dmChar) dmChar.textContent = dayMaster || ''
    const dmFlow = document.querySelector('.dm-flow')
    if (dmFlow) dmFlow.textContent = currentMonth ? `当前流月 · ${currentMonth}` : ''
  }

  // 五行：data-target 用百分比（驱动宽度动画），data-num 用原始值（驱动数字滚动）
  function fillWuxing(wuxing, wuxingPercent) {
    const fills = document.querySelectorAll('.wx-fill')
    const nums = document.querySelectorAll('.wx-num')
    fills.forEach((el, i) => {
      const key = WUXING_KEYS[i]
      const pct = (wuxingPercent && wuxingPercent[key] != null) ? Number(wuxingPercent[key]) : 0
      el.dataset.target = pct
      el.style.width = '0'
    })
    nums.forEach((el, i) => {
      const key = WUXING_KEYS[i]
      const raw = (wuxing && wuxing[key] != null) ? Number(wuxing[key]) : 0
      el.dataset.num = raw
      el.textContent = '0'
    })
  }

  function fillTheme(theme) {
    const tn = document.querySelector('.theme-name')
    if (tn) tn.textContent = (theme && theme.name) || ''
    const td = document.querySelector('.theme-desc')
    if (td) td.textContent = (theme && theme.desc) || ''

    const slots = document.querySelectorAll('.attr-row .attr-tags')
    const data = [
      (theme && theme.colors) || [],
      (theme && theme.motifs) || [],
      (theme && theme.materials) || [],
    ]
    slots.forEach((slot, i) => {
      const items = Array.isArray(data[i]) ? data[i] : []
      slot.innerHTML = items
        .map((item, idx) => {
          const goldClass = (i === 0 && idx < 2) ? ' gold' : ''
          return `<span class="attr-tag${goldClass}">${escapeHtml(item)}</span>`
        })
        .join('')
    })
  }

  function showLoadingState() {
    const tn = document.querySelector('.theme-name')
    const td = document.querySelector('.theme-desc')
    if (tn) tn.textContent = '解读中...'
    if (td) td.textContent = '正在为你计算命盘'
    document.querySelectorAll('.attr-row .attr-tags').forEach(s => s.innerHTML = '')
    document.querySelectorAll('.pillar-value').forEach(el => el.innerHTML = '')
    const dmChar = document.querySelector('.dm-char')
    const dmFlow = document.querySelector('.dm-flow')
    if (dmChar) dmChar.textContent = ''
    if (dmFlow) dmFlow.textContent = ''
  }

  function showErrorState(msg) {
    const tn = document.querySelector('.theme-name')
    const td = document.querySelector('.theme-desc')
    if (tn) tn.textContent = msg || '解读失败'
    if (td) td.textContent = '请检查输入或稍后重试'
  }

  // 缓存最近一次结果 + 用户输入，给图像生成用
  let lastResult = null
  let lastInputs = null

  function populate(result) {
    if (!result) return
    lastResult = result
    fillPillars(result.pillars)
    fillDayMaster(result.dayMaster, result.currentMonth)
    fillWuxing(result.wuxing, result.wuxingPercent)
    fillTheme(result.theme)
    setupImageButton()
  }

  // ── 美甲图生成 ──
  function ensureImageContainer() {
    let c = document.getElementById('nailImageContainer')
    if (c) return c
    c = document.createElement('div')
    c.id = 'nailImageContainer'
    c.style.cssText = `
      margin-top: 16px;
      border-radius: 24px;
      overflow: hidden;
      background: rgba(255,255,255,0.025);
      border: 1px solid rgba(232,200,152,0.2);
      min-height: 60px;
    `
    const btn = document.querySelector('#screen2 .btn-primary')
    if (btn && btn.parentNode) btn.parentNode.insertBefore(c, btn)
    return c
  }

  function showImageLoading() {
    const c = ensureImageContainer()
    c.innerHTML = `
      <div style="padding:40px 20px;text-align:center;color:#9890b0;font-family:var(--font-serif,serif);">
        <div style="display:inline-block;width:48px;height:48px;border-radius:50%;
          background:radial-gradient(circle at 35% 35%, #f0ecff, #c9a97a 70%, transparent 90%);
          box-shadow:0 0 30px rgba(232,200,152,0.6);
          animation:orbBreath 1.4s ease-in-out infinite;margin-bottom:16px;"></div>
        <div style="font-size:14px;letter-spacing:2px;">AI 正在为你绘制美甲图，约需 15-30 秒…</div>
      </div>`
  }

  function showImage(url) {
    const c = ensureImageContainer()
    c.innerHTML = `
      <img src="${url}" alt="AI 生成美甲图" style="display:block;width:100%;height:auto;"
           onerror="this.parentNode.innerHTML='<div style=\\'padding:40px;text-align:center;color:#fca5a5;\\'>图片加载失败</div>'">
      <div style="padding:12px 16px;font-size:11px;color:#9890b0;letter-spacing:2px;text-align:center;">
        AI GENERATED · 长按可保存
      </div>`
  }

  function showImageError(msg) {
    const c = ensureImageContainer()
    c.innerHTML = `
      <div style="padding:30px 20px;text-align:center;color:#fca5a5;font-family:var(--font-serif,serif);">
        <div style="font-size:14px;margin-bottom:6px;">${escapeHtml(msg || '生成失败')}</div>
        <div style="font-size:11px;color:#9890b0;">点击按钮重试</div>
      </div>`
  }

  let imageInFlight = false
  async function generateImage() {
    if (imageInFlight) return
    if (!lastResult || !lastResult.theme) {
      showImageError('请先生成五行美甲建议')
      return
    }
    imageInFlight = true
    const btn = document.querySelector('#screen2 .btn-primary')
    const originalText = btn ? btn.textContent : ''
    if (btn) {
      btn.disabled = true
      btn.style.opacity = '0.6'
      btn.textContent = '生成中…'
    }
    showImageLoading()

    try {
      const res = await fetch('/api/generate-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          theme: lastResult.theme,
          dayMaster: lastResult.dayMaster,
          nailShape: lastInputs?.nailShape || '',
          finish: lastInputs?.finish || '',
        }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data || !data.imageUrl) {
        showImageError((data && data.message) || '生成失败，请重试')
      } else {
        showImage(data.imageUrl)
      }
    } catch (err) {
      console.error('image gen error:', err)
      showImageError('网络错误，请重试')
    } finally {
      imageInFlight = false
      if (btn) {
        btn.disabled = false
        btn.style.opacity = ''
        btn.textContent = '重新生成美甲图'
      }
    }
  }

  function setupImageButton() {
    const btn = document.querySelector('#screen2 .btn-primary')
    if (!btn || btn.dataset.aiBound === '1') return
    btn.removeAttribute('onclick')
    btn.addEventListener('click', generateImage)
    btn.dataset.aiBound = '1'
  }

  async function fetchAnalysis() {
    const inputs = readInputs()
    if (!inputs.birthday) {
      showErrorState('请先选择出生日期')
      return null
    }
    lastInputs = inputs
    const res = await fetch('/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(inputs),
    })
    const data = await res.json().catch(() => null)
    if (!res.ok) {
      showErrorState((data && data.message) || '系统繁忙')
      return null
    }
    return data && data.result
  }

  // ── 包装 window.goScreen2：先填数据，再调原函数（原函数负责切屏 + 触发动画）──
  let inFlight = false
  const originalGoScreen2 = typeof window.goScreen2 === 'function' ? window.goScreen2 : null

  window.goScreen2 = async function () {
    if (inFlight) return
    inFlight = true

    showLoadingState()

    let result = null
    try {
      result = await fetchAnalysis()
    } catch (err) {
      console.error('fetchAnalysis error:', err)
      showErrorState('网络错误，请重试')
    }

    if (result) populate(result)

    if (originalGoScreen2) {
      originalGoScreen2()
    } else {
      const s1 = document.getElementById('screen1')
      const s2 = document.getElementById('screen2')
      if (s1) s1.classList.remove('active')
      if (s2) s2.classList.add('active', 'fade-in')
    }

    inFlight = false
  }
})()
