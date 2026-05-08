# 玄学交互系统 · Metaphysics Nail AI

五行 × 八字推演的美甲灵感生成站。在浏览器里根据用户出生时间推演本命五行，给出对应色系/款式的美甲推荐。

> 线上 demo：[xxsomalinga.top](https://xxsomalinga.top)

## 特性

- **零后端 / 零数据库 / 零 fetch**：所有八字推演都在浏览器里跑（基于 [lunar-javascript](https://github.com/6tail/lunar-javascript)）
- **纯静态单文件**：`index.html` 一个文件即可部署
- **CDN 三备链**：jsdelivr → cdnjs → unpkg 自动 fallback
- **隐私友好**：不采集任何用户数据，不调用任何远程 API
- **店铺路由**：`?store=xxx` URL 参数切换店铺信息卡，方便多门店复用同一份代码

## 文件结构

| 文件 | 作用 |
|------|------|
| `index.html` | **主文件**，生产部署版（约 155KB） |
| `promo.html` | 宣传页（小红书图片用） |
| `index.v2.html` / `index.old.html` | 历史版本备份 |
| `demo.html` / `五行灵感美甲生成器.html` / `js/` / `app.js` | 早期原型，非生产路径 |
| `server.js` / `ai.js` / `package.json` | 本地调试用的 Express 服务（生产不需要） |

## 本地运行

纯静态使用：直接用浏览器打开 `index.html` 即可。

如果要跑本地 server（早期 AI 接图调试用）：

```bash
cp .env.example .env  # 然后填入你自己的 OpenAI key
npm install
npm start             # 默认端口 8787
```

## 部署

任何静态托管平台都能跑（Cloudflare Pages / GitHub Pages / Vercel / Netlify / 自建 nginx）。把 `index.html` 单独丢上去就行。

## 开放给二次开发的点

- **新增门店**：在 `index.html` 里 `initStoreCard()` 函数加一个 `?store=xxx` 分支，填上你的门店信息
- **改五行算法**：搜索 `lunar-javascript` 调用处
- **改美甲推荐文案/配色**：搜索五行 element 关键词
- 推荐先看 `CLAUDE.md` 了解整套架构和踩过的坑

## License

[MIT](LICENSE) © 2026 Amber
