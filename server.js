import express from 'express'
import lunarPkg from 'lunar-javascript'
import path from 'path'
import { fileURLToPath } from 'url'
import { chatComplete, generateNailDesign, generateNailImage } from './ai.js'

const { Solar } = lunarPkg
const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const app = express()

app.use(express.json())
app.use(express.static(__dirname))

// ── 配置 ──
// 输入契约：birthday = "YYYY-MM-DD HH:mm"，按"客户出生当地时间"解释（无时区）。
// 服务端解释 = lunar-javascript 的本地（壁钟）解释，与 process.env.TZ 无关。
// 部署提示：海外服务器请显式设置 TZ=Asia/Shanghai 以保持壁钟一致。

const REQUEST_TIMEOUT_MS = 20000
const USE_MOCK_BAZI = process.env.USE_MOCK_BAZI === 'true'

// ── 字典 ──
const FOCUS_LABEL = {
  wealth: '财富', love: '爱情', health: '健康',
  career: '事业', relationship: '人缘', balance: '情绪稳定',
}

const ELEMENT_LABEL = { wood: '木', fire: '火', earth: '土', metal: '金', water: '水' }

const STEM_ELEMENT = {
  甲: 'wood', 乙: 'wood', 丙: 'fire', 丁: 'fire',
  戊: 'earth', 己: 'earth', 庚: 'metal', 辛: 'metal',
  壬: 'water', 癸: 'water',
}

const BRANCH_ELEMENTS = {
  子: ['water'], 丑: ['earth', 'water', 'metal'], 寅: ['wood', 'fire', 'earth'],
  卯: ['wood'],  辰: ['earth', 'wood', 'water'],  巳: ['fire', 'metal', 'earth'],
  午: ['fire', 'earth'], 未: ['earth', 'fire', 'wood'], 申: ['metal', 'water', 'earth'],
  酉: ['metal'], 戌: ['earth', 'metal', 'fire'], 亥: ['water', 'wood'],
}

const DAY_MASTERS = ['甲木','乙木','丙火','丁火','戊土','己土','庚金','辛金','壬水','癸水']
const SAMPLE_PILLARS = ['丙子','甲午','丙戌','乙未','戊辰','己卯','庚申','辛酉','壬寅','癸亥']

const FOCUS_ELEMENT = {
  wealth: ['metal', 'water'],
  love: ['fire', 'wood'],
  health: ['earth', 'wood'],
  career: ['water', 'metal'],
  relationship: ['fire', 'earth'],
  balance: ['water', 'earth'],
}

const ELEMENT_PALETTE = {
  wood:  { colors: ['青绿', '松石绿', '清透豆沙', '嫩芽黄', '苔绿'], keywords: ['绿', '青', '苔', '豆沙', '芽'] },
  fire:  { colors: ['朱砂红', '暖橘', '玫瑰金', '蜜桃粉', '霞红'],   keywords: ['红', '橘', '橙', '桃', '玫瑰', '霞', '焰'] },
  earth: { colors: ['奶茶棕', '陶土色', '燕麦灰', '暖裸粉', '驼色'], keywords: ['棕', '土', '裸', '驼', '燕麦', '咖啡', '茶'] },
  metal: { colors: ['银白', '香槟金', '冷灰', '珍珠白', '镜银'],     keywords: ['银', '金', '白', '灰', '珍珠', '香槟', '镜'] },
  water: { colors: ['深海蓝', '冰透蓝', '黑茶色', '月光银', '雾蓝'], keywords: ['蓝', '黑', '雾', '月', '海', '冰'] },
}

const SYSTEM_PROMPT = `你是一个专业命理分析师 + 美甲设计顾问，要求：
- 输出结构清晰
- 不编造术语
- 提供可执行建议
- 最终必须输出严格 JSON`

// ── Bazi 计算 ──
function getRealBazi(birthday) {
  const m = String(birthday).match(/^(\d{4})-(\d{1,2})-(\d{1,2})\s+(\d{1,2}):(\d{1,2})$/)
  if (!m) return { error: 'INVALID_FORMAT' }

  const y = +m[1], mo = +m[2], d = +m[3], hh = +m[4], mm = +m[5]
  if (y < 1900 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31 || hh > 23 || mm > 59) {
    return { error: 'OUT_OF_RANGE' }
  }

  try {
    const solar = Solar.fromYmdHms(y, mo, d, hh, mm, 0)
    const eightChar = solar.getLunar().getEightChar()
    const pillars = {
      year: eightChar.getYear(),
      month: eightChar.getMonth(),
      day: eightChar.getDay(),
      hour: eightChar.getTime(),
    }
    if (!pillars.year || !pillars.day) return { error: 'COMPUTE_FAILED' }

    const dayStem = pillars.day.charAt(0)
    const dayElement = STEM_ELEMENT[dayStem] || 'earth'
    const dayMaster = `${dayStem}${ELEMENT_LABEL[dayElement]}`
    const currentMonth = Solar.fromDate(new Date()).getLunar().getEightChar().getMonth()

    const wuxing = { wood: 0, fire: 0, earth: 0, metal: 0, water: 0 }
    for (const p of Object.values(pillars)) {
      const stem = p.charAt(0), branch = p.charAt(1)
      if (STEM_ELEMENT[stem]) wuxing[STEM_ELEMENT[stem]] += 2
      for (const b of (BRANCH_ELEMENTS[branch] || [])) wuxing[b] += 1
    }
    return { pillars, dayMaster, dayElement, currentMonth, wuxing }
  } catch (e) {
    return { error: 'COMPUTE_FAILED', detail: e.message }
  }
}

function getMockBazi(birthday) {
  let hash = 0
  for (const ch of String(birthday)) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0
  const dayMaster = DAY_MASTERS[hash % DAY_MASTERS.length]
  const dayElement = STEM_ELEMENT[dayMaster.charAt(0)] || 'earth'
  const keys = ['wood', 'fire', 'earth', 'metal', 'water']
  const wuxing = {}
  let h = hash
  for (const k of keys) {
    wuxing[k] = 1 + (h % 5)
    h = Math.floor(h / 5) + 7
  }
  const pick = i => SAMPLE_PILLARS[(hash >> (i * 3)) % SAMPLE_PILLARS.length]
  const pillars = { year: pick(0), month: pick(1), day: pick(2), hour: pick(3) }
  return { pillars, dayMaster, dayElement, currentMonth: pick(4), wuxing }
}

function toWuxingPercent(raw) {
  const keys = ['wood', 'fire', 'earth', 'metal', 'water']
  const total = keys.reduce((s, k) => s + (Number(raw[k]) || 0), 0)
  if (!total) return { wood: 0, fire: 0, earth: 0, metal: 0, water: 0 }
  const out = {}
  for (const k of keys) out[k] = Math.round((Number(raw[k]) || 0) / total * 100)
  return out
}

function pickRecommendedElements(wuxing, focus) {
  const sorted = Object.entries(wuxing).sort((a, b) => a[1] - b[1]).map(([k]) => k)
  const focusEls = FOCUS_ELEMENT[focus] || []
  const result = []
  for (const el of [...focusEls, ...sorted]) {
    if (!result.includes(el)) result.push(el)
    if (result.length >= 2) break
  }
  return result
}

function tryParseJSON(text) {
  try { return JSON.parse(text) } catch {}
  const m = text.match(/\{[\s\S]*\}/)
  if (m) { try { return JSON.parse(m[0]) } catch {} }
  return null
}

function validateTheme(theme, recElements) {
  if (!theme || typeof theme !== 'object') return false
  if (!theme.name || !theme.desc) return false
  if (!Array.isArray(theme.colors) || theme.colors.length < 3) return false
  if (!Array.isArray(theme.motifs) || theme.motifs.length < 2) return false
  if (!Array.isArray(theme.materials) || theme.materials.length < 2) return false

  const allowedKeywords = recElements.flatMap(e => ELEMENT_PALETTE[e]?.keywords || [])
  const hits = theme.colors.filter(c =>
    allowedKeywords.some(kw => String(c).includes(kw))
  ).length
  return hits >= Math.ceil(theme.colors.length / 2)
}

function buildFallbackTheme(base, focusText, recElements) {
  const primary = ELEMENT_PALETTE[recElements[0]] || ELEMENT_PALETTE.metal
  const secondary = ELEMENT_PALETTE[recElements[1]] || ELEMENT_PALETTE.water
  return {
    name: `${ELEMENT_LABEL[recElements[0]]}${ELEMENT_LABEL[recElements[1]]}调频 · ${focusText}美甲`,
    desc: `日主${base.dayMaster}，本次设计以${ELEMENT_LABEL[recElements[0]]}为主、${ELEMENT_LABEL[recElements[1]]}为辅，用配色与材质做轻量增强。`,
    colors: [...primary.colors.slice(0, 3), ...secondary.colors.slice(0, 2)],
    motifs: ['细法式边', '光晕渐变', '极简点缀', '柔和留白'],
    materials: ['水光封层', '细闪粉', '珍珠饰品', '金属线贴'],
  }
}

function buildPrompt(base, recElements, input) {
  const palette1 = ELEMENT_PALETTE[recElements[0]]
  const palette2 = ELEMENT_PALETTE[recElements[1]]
  const wuxingText = Object.entries(base.wuxing).map(([k, v]) => `${ELEMENT_LABEL[k]}${v}`).join('、')

  return `客户命盘：
- 生日：${input.birthday}
- 出生城市：${input.city || '未提供'}
- 八字四柱：年柱${base.pillars.year} 月柱${base.pillars.month} 日柱${base.pillars.day} 时柱${base.pillars.hour}
- 日主：${base.dayMaster}
- 当前流月：${base.currentMonth}
- 五行原始分布：${wuxingText}

客户偏好：
- 想增强方向：${input.focusText}
- 偏好甲型：${input.nailShape || '杏仁甲'}
- 装饰强度：${input.accentLevel || '精致点缀'}
- 偏好质感：${input.finish || '水光透亮封层'}

设计约束（必须遵守）：
- 主元素：${ELEMENT_LABEL[recElements[0]]}（推荐色系：${palette1.colors.join('、')}）
- 辅元素：${ELEMENT_LABEL[recElements[1]]}（推荐色系：${palette2.colors.join('、')}）
- "colors" 字段必须从上述两个色系中选择，至少一半（向上取整）的颜色名称包含这些字眼
- 不要使用与推荐元素冲突的色系

输出严格 JSON（不要任何额外说明、不要代码块包裹）：
{
  "name": "主题名称（如：金水调频 · 财富美甲）",
  "desc": "一两句温柔现代的描述，说明日主特质和这套设计的加持逻辑",
  "colors": ["颜色 1", "颜色 2", "颜色 3", "颜色 4", "颜色 5"],
  "motifs": ["图案 1", "图案 2", "图案 3", "图案 4"],
  "materials": ["材质 1", "材质 2", "材质 3", "材质 4"]
}`
}

// ── 路由 ──
app.post('/analyze', async (req, res) => {
  const { birthday, focus, city, nailShape, accentLevel, finish } = req.body || {}
  console.log(`[/analyze] birthday=${birthday} focus=${focus} city=${city}`)

  if (!birthday) {
    return res.status(400).json({ error: 'MISSING_BIRTHDAY', message: '请先输入生日' })
  }

  let base
  if (USE_MOCK_BAZI) {
    base = getMockBazi(birthday)
  } else {
    const r = getRealBazi(birthday)
    if (r.error) {
      return res.status(400).json({
        error: r.error,
        message: r.error === 'INVALID_FORMAT'
          ? '生日格式应为 YYYY-MM-DD HH:mm'
          : '生日数据无效，无法计算八字',
      })
    }
    base = r
  }

  const focusText = FOCUS_LABEL[focus] || '综合运势'
  const recElements = pickRecommendedElements(base.wuxing, focus)
  const promptInput = { birthday, city, nailShape, accentLevel, finish, focusText }

  // 通过 ai.js 的 chatComplete 走 Packy
  let theme = null
  for (let attempt = 0; attempt < 2 && !theme; attempt++) {
    try {
      const text = await chatComplete(
        [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: buildPrompt(base, recElements, promptInput) },
        ],
        { timeout: REQUEST_TIMEOUT_MS },
      )
      const parsed = tryParseJSON(text)
      if (parsed && validateTheme(parsed, recElements)) {
        theme = {
          name: parsed.name,
          desc: parsed.desc,
          colors: parsed.colors,
          motifs: parsed.motifs,
          materials: parsed.materials,
        }
      }
    } catch (err) {
      console.error(`/analyze AI attempt ${attempt + 1}:`, err.message)
    }
  }

  if (!theme) {
    console.warn('/analyze using fallback theme')
    theme = buildFallbackTheme(base, focusText, recElements)
  }

  return res.json({
    result: {
      pillars: base.pillars,
      dayMaster: base.dayMaster,
      currentMonth: base.currentMonth,
      wuxing: base.wuxing,
      wuxingPercent: toWuxingPercent(base.wuxing),
      recommendedElements: recElements,
      theme,
      meta: { source: USE_MOCK_BAZI ? 'mock' : 'real' },
    },
  })
})

// ── 备用接口：直接生成 6 段美甲设计文本（含本进程缓存）──
app.post('/analyze/brief', async (req, res) => {
  const { birthday, bazi } = req.body || {}
  if (!birthday && !bazi) {
    return res.status(400).json({ error: 'MISSING_INPUT', message: '请提供 birthday 或 bazi' })
  }

  let baziInput = bazi
  if (!baziInput && birthday) {
    const r = USE_MOCK_BAZI ? getMockBazi(birthday) : getRealBazi(birthday)
    if (r.error) {
      return res.status(400).json({ error: r.error, message: '生日无效' })
    }
    baziInput = `${r.pillars.year} ${r.pillars.month} ${r.pillars.day} ${r.pillars.hour}`
  }

  try {
    const text = await generateNailDesign(baziInput)
    return res.json({ result: { brief: text } })
  } catch (err) {
    console.error('/analyze/brief error:', err.message)
    return res.status(500).json({ error: 'AI_ERROR', message: err.message })
  }
})

// ── 美甲图生成 ──
function buildImagePrompt(theme, ctx = {}) {
  const colors = (theme.colors || []).slice(0, 5).join(', ')
  const motifs = (theme.motifs || []).slice(0, 4).join(', ')
  const materials = (theme.materials || []).slice(0, 4).join(', ')
  const parts = [
    'High-end editorial manicure photograph, close-up of one elegant hand with five well-groomed fingernails.',
    `Theme: ${theme.name || 'mystic five-elements nail art'}.`,
    colors && `Color palette: ${colors}.`,
    motifs && `Design motifs: ${motifs}.`,
    materials && `Materials and finishes: ${materials}.`,
    ctx.nailShape && `Nail shape: ${ctx.nailShape}.`,
    ctx.finish && `Finish: ${ctx.finish}.`,
    'Clean studio lighting, soft shadows, premium boutique nail salon aesthetic, photorealistic, magazine quality.',
    'Hand pose natural and elegant, no text, no logos, no jewelry, no distorted fingers, no extra hands.',
  ].filter(Boolean)
  return parts.join(' ')
}

app.post('/api/generate-image', async (req, res) => {
  const { theme, nailShape, finish, dayMaster } = req.body || {}
  if (!theme || typeof theme !== 'object') {
    return res.status(400).json({ error: 'MISSING_THEME', message: '缺少主题数据' })
  }

  const prompt = buildImagePrompt(theme, { nailShape, finish, dayMaster })
  console.log(`[/api/generate-image] theme=${theme.name}`)

  try {
    const imageUrl = await generateNailImage(prompt, { width: 1024, height: 1024 })
    return res.json({ imageUrl, prompt })
  } catch (err) {
    console.error('/api/generate-image error:', err.message)
    return res.status(500).json({ error: 'IMAGE_FAIL', message: err.message })
  }
})

// ── 简易接口：直接传八字字符串 → 6 段文本 ──
app.post('/api/generate', async (req, res) => {
  const { bazi } = req.body || {}
  if (!bazi) return res.status(400).json({ error: '缺少八字参数' })
  const result = await generateNailDesign(bazi)
  res.json({ result })
})

const PORT = 3000
app.listen(PORT, () =>
  console.log(`running at http://localhost:${PORT} (mode: ${USE_MOCK_BAZI ? 'MOCK' : 'REAL'})`),
)
