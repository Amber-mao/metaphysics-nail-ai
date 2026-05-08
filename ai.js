// AI 调用模块 — Packy（OpenAI 兼容格式）
// Node 18+ 原生 fetch，无需引入 node-fetch
// 用法：
//   import { generateNailDesign, chatComplete } from './ai.js'
//   const text = await generateNailDesign('1995年8月15日 午时')

const API_URL = 'https://www.packyapi.com/v1/chat/completions'
const DEFAULT_TIMEOUT_MS = 20000
const DEFAULT_MODEL = 'gpt-5.4-mini'
const CACHE_TTL_MS = 60 * 60 * 1000

const cache = new Map()

function cacheGet(key) {
  const entry = cache.get(key)
  if (!entry) return null
  if (Date.now() > entry.expires) { cache.delete(key); return null }
  return entry.value
}

function cacheSet(key, value) {
  cache.set(key, { value, expires: Date.now() + CACHE_TTL_MS })
}

/**
 * 通用 chat completion 调用 — 抛错版本，供 /analyze 使用
 * @param {Array<{role:string, content:string}>} messages
 * @param {{model?:string, temperature?:number, timeout?:number}} [opts]
 * @returns {Promise<string>}
 */
export async function chatComplete(messages, opts = {}) {
  // 文本模型可单独配 key（codex 分组），缺省回退到主 key
  const apiKey = process.env.OPENAI_TEXT_API_KEY || process.env.OPENAI_API_KEY
  if (!apiKey) throw new Error('AUTH_MISSING: OPENAI_API_KEY 未配置')
  if (!Array.isArray(messages) || messages.length === 0) {
    throw new Error('INVALID_MESSAGES')
  }

  const controller = new AbortController()
  const timeoutMs = opts.timeout || DEFAULT_TIMEOUT_MS
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  const body = {
    model: opts.model || DEFAULT_MODEL,
    messages,
  }
  if (opts.temperature !== undefined) body.temperature = opts.temperature

  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    })

    if (res.status === 401) throw new Error('AUTH_ERROR: API Key 无效或已过期')
    if (res.status === 429) throw new Error('RATE_LIMIT: 请求过于频繁')
    if (!res.ok) {
      const errBody = await res.text().catch(() => '')
      throw new Error(`HTTP_${res.status}: ${errBody.slice(0, 200)}`)
    }

    const data = await res.json()
    const content = data?.choices?.[0]?.message?.content
    if (!content) throw new Error('EMPTY_RESPONSE')
    return content
  } catch (err) {
    if (err.name === 'AbortError') throw new Error(`TIMEOUT: 请求超时（${timeoutMs}ms）`)
    throw err
  } finally {
    clearTimeout(timer)
  }
}

/**
 * 八字 → 美甲设计描述（6 段文本）
 * 软错误：失败时返回友好字符串而非抛异常，便于直接喂给前端
 * @param {string} bazi  八字字符串，例如 "1995年8月15日 午时" 或 "丙子 甲午 丙戌 乙未"
 * @returns {Promise<string>}
 */
export async function generateNailDesign(bazi) {
  if (!bazi) return '生成失败：缺少八字参数'

  const cacheKey = `nail:${bazi}`
  const cached = cacheGet(cacheKey)
  if (cached) return cached

  const prompt = `你是一个高级美甲设计师 + 五行命理师。

根据以下八字：
${bazi}

请输出：
1. 主色调
2. 五行分析
3. 材质建议
4. 图案设计
5. 适合场景
6. 可用于 AI 绘图的英文 prompt`

  const apiKey = process.env.OPENAI_TEXT_API_KEY || process.env.OPENAI_API_KEY
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS)

  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: DEFAULT_MODEL,
        messages: [{ role: 'user', content: prompt }],
      }),
    })

    const data = await res.json()

    if (!res.ok) {
      console.error('[generateNailDesign] API 错误:', data)
      throw new Error('AI 请求失败')
    }

    const content = data.choices?.[0]?.message?.content || '无返回内容'
    cacheSet(cacheKey, content)
    return content
  } catch (err) {
    console.error('[generateNailDesign] 请求异常:', err.message || err)
    return '生成失败，请稍后再试'
  } finally {
    clearTimeout(timeout)
  }
}

/**
 * 生成美甲图 URL。
 * 当前实现：Pollinations.ai（免费，无 key）。Packy 解锁 dall-e-3 后切到 packyImage 分支即可。
 * @param {string} prompt 英文 prompt
 * @param {{width?:number, height?:number, seed?:number}} [opts]
 * @returns {Promise<string>} 图片 URL
 */
export async function generateNailImage(prompt, opts = {}) {
  if (!prompt) throw new Error('INVALID_PROMPT')

  const cacheKey = `img:${prompt}:${opts.seed || ''}`
  const cached = cacheGet(cacheKey)
  if (cached) return cached

  // —— 默认走 Packy 图像（gpt-image-2）。失败时降级到 Pollinations ——
  // 图像可单独配 key（sora 分组），缺省回退到主 key
  const apiKey = process.env.OPENAI_IMAGE_API_KEY || process.env.OPENAI_API_KEY
  const usePacky = process.env.USE_PACKY_IMAGE !== 'false' // 默认开
  if (apiKey && usePacky) {
    try {
      const res = await fetch('https://www.packyapi.com/v1/images/generations', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: process.env.PACKY_IMAGE_MODEL || 'gpt-image-2',
          prompt,
          n: 1,
          size: `${opts.width || 1024}x${opts.height || 1024}`,
        }),
      })
      if (res.ok) {
        const data = await res.json()
        const url = data?.data?.[0]?.url || (data?.data?.[0]?.b64_json && `data:image/png;base64,${data.data[0].b64_json}`)
        if (url) { cacheSet(cacheKey, url); return url }
      } else {
        const errBody = await res.text().catch(() => '')
        console.warn(`[generateNailImage] Packy ${res.status}, fallback. ${errBody.slice(0, 150)}`)
      }
    } catch (err) {
      console.warn('[generateNailImage] Packy err, fallback:', err.message)
    }
  }

  // —— 降级：Pollinations.ai（公开免费，flux 模型）——
  const params = new URLSearchParams({
    width: String(opts.width || 1024),
    height: String(opts.height || 1024),
    model: 'flux',
    nologo: 'true',
    enhance: 'true',
  })
  if (opts.seed) params.set('seed', String(opts.seed))
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?${params.toString()}`
  cacheSet(cacheKey, url)
  return url
}

/** 清空缓存（测试用）*/
export function clearAiCache() {
  cache.clear()
}
