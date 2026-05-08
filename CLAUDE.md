# Somalinga · 玄学交互系统

五行美甲推演站，给 Amber 美甲店的客人用。线上：**https://xxsomalinga.top**

## 一句话架构

**纯静态单文件 HTML**（`index.html`）+ Cloudflare Pages 托管 + 腾讯云 DNSPod 域名。零后端、零数据库、零 fetch 调用。所有八字推演都在浏览器里跑（`lunar-javascript` CDN 库）。

## 文件结构

| 文件 | 作用 | 状态 |
|------|------|------|
| `index.html` | **生产部署的主文件**（~155KB） | ✅ 当前版 |
| `index.old.html` | 最初 v1（带五指渲染图的版本） | 备份，不动 |
| `index.v2.html` | v2（含 6 宫格灵感图 + Pollinations 接图的版本） | 备份，不动 |
| `promo.html` | 小红书发图宣传页（7 张卡） | ✅ 已部署 |
| `server.js` `package.json` `ai.js` `.env` | 早期本地调试 + AI 接图遗物 | **生产不需要**，仅本地跑 `npm start` 用 |
| `vercel.json` | Vercel 时代遗留 | 可删（Cloudflare 不读它） |
| `xuanxue-nail-deploy.zip` | EdgeOne 时代遗留 | 可删 |
| `js/` `app.js` `demo.html` `五行灵感美甲生成器.html` | 早期原型 | 不在生产路径 |

## 部署（每次更新走这条）

```bash
cp /Users/amber/projects/玄学交互系统/index.html /tmp/luckynail-cf/
npx wrangler pages deploy /tmp/luckynail-cf --project-name luckynail --branch=main --commit-dirty=true
```

- 1-3 分钟内全球生效，HTTPS 自动续签
- Cloudflare Pages 项目名：`luckynail`
- 域名 DNS：腾讯云 DNSPod `xxsomalinga.top` 的 `@` CNAME → `luckynail.pages.dev`（DNSPod 静默 CNAME flattening，没有 www）

## 店铺信息逻辑（重要）

`index.html` 内置 URL 参数路由：

| 链接 | 谁打开 | 看到什么 |
|------|--------|----------|
| `xxsomalinga.top` | 同行 / 路人 | 主站 + 底部一行小字 credit |
| `xxsomalinga.top?store=somalinga` | Amber 自己客人 | 主站 + 第三屏完整店铺卡（地址/营业/小红书/微信 + 复制微信号按钮） |

实现：JS `initStoreCard()` 读 `URLSearchParams.get('store')`，匹配到就给 `#storeCard` 加 `.show`。新增店铺只需在条件里加一个名字。

**Amber 实体店信息（已写在 `index.html` 里）：**
- Somalinga 美甲工作室 · 上海闵行区红松东路 1000 号 1501 室
- 10:00–21:00 · 全年无休
- 小红书 @Amber小含 · 微信 somalinga123

## 关键决策（避坑）

1. **不要建议 ICP 备案** — Amber 明确拒绝过，太繁琐
2. **不要走阿里云/腾讯云对象存储** — 默认域名强制 HTML 下载，必须绑定备案域名才能 inline
3. **不要走 EdgeOne Pages 主域** — 自定义域名要 ICP 备案，免费 `*.edgeone.cool` 子域有强制 token，三小时过期
4. **Vercel 国内屏蔽** — `vercel.app` 子域基本打不开
5. **Cloudflare Pages 国内 70-80% 可达** — 当前最优解。如果质量持续下滑，备选是腾讯云香港轻量服务器（¥24/月，IP 直连免备案）
6. **CDN 库三备链已写在 HTML head 里** — `lunar-javascript` 通过 jsdelivr → cdnjs → unpkg 自动 fallback

## 不要做的事

- 别动 `index.old.html` 和 `index.v2.html`（历史备份）
- 别给 `index.html` 加 fetch / API 调用 — 这站子的卖点之一是"零隐私采集"
- 别把店铺信息硬编进默认 footer — 同行打开会尴尬，店铺信息只走 `?store=` 参数
- 付费墙代码（`paywallOverlay`、`confirmPurchase` 等）保留着没接通真实支付，是设计意图，不是 bug。Amber 不打算商业化

## 关联文件

- `~/.claude/projects/-/memory/project_xuanxue.md` — 跨会话记忆，部署历程详细
- `~/.claude/projects/-/memory/user_amber.md` — Amber 用户画像（零代码，需保姆级引导）
