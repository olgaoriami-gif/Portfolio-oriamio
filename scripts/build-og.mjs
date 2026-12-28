/**
 * Generates Open Graph previews for the deployed site (runs in postbuild):
 *
 * - dist/og.jpg                       — branded 1200×630 card for the homepage
 * - dist/projects/<id>/og.jpg         — 1200×630 crop of each project's cover
 * - dist/projects/<id>/index.html     — copy of the SPA shell with per-project
 *                                       <title>/OG/Twitter meta baked in, so
 *                                       link crawlers (which never run JS)
 *                                       see the right preview
 * - dist/404.html                     — SPA fallback (moved from package.json)
 */
import fs from 'node:fs/promises'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { marked } from 'marked'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PUBLIC_DIR = path.join(ROOT, 'public')
const DIST_DIR = path.join(ROOT, 'dist')
const PROJECTS_DIR = path.join(PUBLIC_DIR, 'projects')

const SITE_URL = 'https://oriamio.space'
const SITE_NAME = 'Оля Баранова — Портфолио'
const SITE_DESCRIPTION =
  'Портфолио графического дизайнера, 3D-дизайнера и архитектора дизайн-систем'
const AUTHOR = 'Olya Baranova'
const OG_WIDTH = 1200
const OG_HEIGHT = 630
const JPEG_QUALITY = 80

// ---------- content.md parsing (mirrors src/lib/projectContent.ts) ----------

function parseFrontmatter(raw) {
  const match = raw.match(/^---\s*\r?\n([\s\S]*?)\r?\n---\s*(?:\r?\n|$)/)
  if (!match) return { attrs: {}, body: raw }
  const attrs = {}
  for (const line of match[1].split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const colon = trimmed.indexOf(':')
    if (colon === -1) continue
    const key = trimmed.slice(0, colon).trim().toLowerCase()
    let value = trimmed.slice(colon + 1).trim()
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1)
    }
    if (key) attrs[key] = value
  }
  return { attrs, body: raw.slice(match[0].length) }
}

const isDraft = (attrs) => /^(true|yes|1|on)$/i.test(attrs.draft ?? '')

const firstImageSrc = (body) =>
  body.match(/!\[[^\]]*\]\(\s*(?:<([^>]+)>|([^)\s]+))/)?.[1] ??
  body.match(/!\[[^\]]*\]\(\s*([^)\s]+)/)?.[1]

const firstHeading = (body) => body.match(/^#\s+(.+)$/m)?.[1]?.trim()

// Mirrors normalizeCategory in src/lib/projectContent.ts
const CATEGORY_LABELS = {
  '2d': '2D',
  '3d': '3D',
  'design-system': 'Дизайн-системы',
}
function normalizeCategory(value) {
  const v = (value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, '-')
  if (v === '2d' || v === '3d' || v === 'design-system') return v
  if (v === 'ds' || v === 'designsystem') return 'design-system'
  return undefined
}

/** Resolves an asset reference from content.md to a file under public/ */
function resolveAsset(src, projectDir) {
  if (!src || /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(src)) return undefined
  return src.startsWith('/')
    ? path.join(PUBLIC_DIR, src.slice(1))
    : path.join(projectDir, src)
}

/** Resolves a content.md asset reference to a public web path for prerendered HTML.
 *  Prefers the optimized .webp twin when it exists (mirrors preferWebp in the app). */
function resolveWebPath(src, projectId) {
  if (!src || /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(src)) return src
  const rel = src.startsWith('/') ? src.slice(1) : `projects/${projectId}/${src}`
  const webp = rel.replace(/\.(png|jpe?g|gif)$/i, '.webp')
  return webp !== rel && existsSync(path.join(PUBLIC_DIR, webp)) ? `/${webp}` : `/${rel}`
}

/**
 * Renders project markdown to plain HTML for prerendering: drops :::-directive
 * fences (gallery markup is app-specific) and rewrites image srcs to web paths.
 */
function renderBodyHtml(body, projectId) {
  const cleaned = body
    .replace(/^[ \t]*:::.*$/gm, '')
    .replace(/!\[([^\]]*)\]\(<?([^)>]+?)>?\)/g, (match, alt, dest) => {
      const resolved = resolveWebPath(String(dest).trim(), projectId)
      return `![${alt}](${resolved})`
    })
    .replace(
      /(src|href)=(["'])([^"']+)\2/gi,
      (match, attr, quote, url) =>
        /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(url) || url.startsWith('/')
          ? match
          : `${attr}=${quote}${resolveWebPath(url, projectId)}${quote}`,
    )
  return marked.parse(cleaned)
}

// ---------- HTML injection ----------

const esc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const escAttr = (s) => esc(s).replace(/"/g, '&quot;')

function metaTags({ title, docTitle, description, url, image, type, extra = '' }) {
  const canonical = `\n    <link rel="canonical" href="${escAttr(url)}" />`
  const imageTags = image
    ? `
    <meta property="og:image" content="${escAttr(image)}" />
    <meta property="og:image:width" content="${OG_WIDTH}" />
    <meta property="og:image:height" content="${OG_HEIGHT}" />
    <meta property="og:image:alt" content="${escAttr(title)}" />`
    : ''
  return `    <title>${esc(docTitle ?? title)}</title>
    <meta name="description" content="${escAttr(description)}" />
    <meta name="author" content="${AUTHOR}" />
    <meta property="og:type" content="${type}" />
    <meta property="og:site_name" content="${escAttr(SITE_NAME)}" />
    <meta property="og:title" content="${escAttr(title)}" />
    <meta property="og:description" content="${escAttr(description)}" />
    <meta property="og:url" content="${escAttr(url)}" />
    <meta property="og:locale" content="ru_RU" />${imageTags}${extra}${canonical}
    <meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}" />
    <meta name="twitter:title" content="${escAttr(title)}" />
    <meta name="twitter:description" content="${escAttr(description)}" />${
      image ? `\n    <meta name="twitter:image" content="${escAttr(image)}" />` : ''
    }`
}

/** Replaces the SEO block of the built SPA shell with per-page meta tags. */
function injectMeta(baseHtml, tags) {
  const stripped = baseHtml
    .split('\n')
    .filter(
      (line) =>
        !/<title>/.test(line) &&
        !/name="(description|author)"/.test(line) &&
        !/property="og:/.test(line) &&
        !/property="article:/.test(line) &&
        !/rel="canonical"/.test(line) &&
        !/name="twitter:/.test(line),
    )
    .join('\n')
  return stripped.replace(/^(\s*)<link rel="icon"/m, `${tags}\n$1<link rel="icon"`)
}

// ---------- OG images ----------

async function writeCoverOg(sourceFile, outFile) {
  await sharp(sourceFile)
    .rotate()
    .resize(OG_WIDTH, OG_HEIGHT, { fit: 'cover' })
    .jpeg({ quality: JPEG_QUALITY, mozjpeg: true })
    .toFile(outFile)
}

/** Branded homepage card: dark bg + circular avatar + title text. */
async function writeSiteOg(outFile) {
  const avatar = await sharp(
    path.join(PUBLIC_DIR, 'about', 'foto-avatar.png'),
  )
    .resize(240, 240, { fit: 'cover' })
    .png()
    .toBuffer()

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${OG_WIDTH}" height="${OG_HEIGHT}">
  <defs>
    <clipPath id="avatar-circle"><circle cx="600" cy="190" r="120"/></clipPath>
  </defs>
  <rect width="${OG_WIDTH}" height="${OG_HEIGHT}" fill="#0a0a0a"/>
  <rect x="20" y="20" width="${OG_WIDTH - 40}" height="${OG_HEIGHT - 40}" rx="28"
        fill="#171717" stroke="#262626" stroke-width="2"/>
  <image href="data:image/png;base64,${avatar.toString('base64')}"
         x="480" y="70" width="240" height="240" clip-path="url(#avatar-circle)"/>
  <circle cx="600" cy="190" r="120" fill="none" stroke="#262626" stroke-width="2"/>
  <text x="600" y="410" text-anchor="middle" font-family="Helvetica, Arial, 'DejaVu Sans', sans-serif"
        font-size="72" font-weight="700" fill="#fafafa">Оля Баранова</text>
  <text x="600" y="478" text-anchor="middle" font-family="Helvetica, Arial, 'DejaVu Sans', sans-serif"
        font-size="34" fill="#a3a3a3">3D · графический дизайн · дизайн-системы</text>
  <text x="600" y="562" text-anchor="middle" font-family="Helvetica, Arial, 'DejaVu Sans', sans-serif"
        font-size="26" fill="#525252">oriamio.space</text>
</svg>`

  await sharp(Buffer.from(svg))
    .jpeg({ quality: JPEG_QUALITY, mozjpeg: true })
    .toFile(outFile)
}

// ---------- main ----------

const baseHtml = await fs.readFile(path.join(DIST_DIR, 'index.html'), 'utf8')
const today = new Date().toISOString().slice(0, 10)

// Splash covering the prerendered HTML until React mounts and replaces
// #root — without it the raw text flashes while the JS bundle loads.
// Crawlers still see the prerendered content behind the fixed overlay.
const splash = `<style>
#prerender-splash{position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;background:#0e0e0e;color:#ffffff;font:700 24px 'JetBrains Mono',monospace;letter-spacing:-0.02em}
html[data-theme="light"] #prerender-splash{background:#eeeeee;color:#232323}
</style>
<div id="prerender-splash" role="status" aria-label="Загрузка">ORIAMIO</div>`
const sitemapUrls = [{ loc: `${SITE_URL}/`, lastmod: today }]
const navItems = []

// Homepage preview card
await writeSiteOg(path.join(DIST_DIR, 'og.jpg'))
console.log('  og.jpg — карточка сайта')

// Icons derived from the favicon: apple-touch-icon + PWA manifest icons
const favicon = path.join(PUBLIC_DIR, 'favicon.png')
for (const [name, size] of [
  ['apple-touch-icon.png', 180],
  ['icon-192.png', 192],
  ['icon-512.png', 512],
]) {
  await sharp(favicon)
    .resize(size, size, { fit: 'cover', kernel: 'lanczos3' })
    .png()
    .toFile(path.join(DIST_DIR, name))
}
console.log('  icons: apple-touch-icon, icon-192, icon-512')

let pages = 0
const failures = []

for (const entry of await fs.readdir(PROJECTS_DIR, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue
  const projectDir = path.join(PROJECTS_DIR, entry.name)

  let raw, mtime
  try {
    const contentPath = path.join(projectDir, 'content.md')
    raw = await fs.readFile(contentPath, 'utf8')
    mtime = (await fs.stat(contentPath)).mtime.toISOString().slice(0, 10)
  } catch {
    continue // no content.md — not a project page
  }

  const { attrs, body } = parseFrontmatter(raw)
  if (isDraft(attrs)) continue // drafts are stripped from the build

  const title = attrs.title || firstHeading(body) || entry.name
  const cover = attrs.cover || firstImageSrc(body)
  const pageUrl = `${SITE_URL}/projects/${entry.name}`
  // "3D · 2023-25" — короткая подпись без дублирования названия проекта
  const description =
    [CATEGORY_LABELS[normalizeCategory(attrs.category)], attrs.year]
      .filter(Boolean)
      .join(' · ') || 'Проект'

  // Preview image from the project cover (1200×630)
  const distDir = path.join(DIST_DIR, 'projects', entry.name)
  await fs.mkdir(distDir, { recursive: true })
  let image
  const coverPath = resolveAsset(cover, projectDir)
  if (coverPath) {
    const ogPath = path.join(distDir, 'og.jpg')
    try {
      await writeCoverOg(coverPath, ogPath)
      image = `${pageUrl}/og.jpg`
    } catch (err) {
      failures.push(`${entry.name}: ${err.message}`)
    }
  }

  // JSON-LD mirrors the one rendered by ProjectPage.tsx
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ImageObject',
    ...(image ? { contentUrl: image } : {}),
    url: pageUrl,
    name: title,
    creator: { '@type': 'Person', name: AUTHOR, url: SITE_URL },
    copyrightHolder: { '@type': 'Person', name: AUTHOR, url: SITE_URL },
    copyrightNotice: `${AUTHOR}, oriamio.space`,
    creditText: `${AUTHOR}, oriamio.space`,
  }

  // Prerendered markdown body inside #root: crawlers see real content,
  // React replaces it when the app mounts
  const bodyHtml = renderBodyHtml(body, entry.name)
  const html = injectMeta(
    baseHtml,
    metaTags({
      title,
      docTitle: `${title} — Портфолио`,
      description,
      url: pageUrl,
      image,
      type: 'article',
      extra: `\n    <meta property="article:author" content="${AUTHOR}" />\n    <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>`,
    }),
  ).replace(
    '<div id="root"></div>',
    `<div id="root">${splash}<article class="mx-auto w-full max-w-5xl px-6 py-8">${bodyHtml}</article></div>`,
  )
  await fs.writeFile(path.join(distDir, 'index.html'), html)
  sitemapUrls.push({ loc: pageUrl, lastmod: mtime })
  navItems.push({ title, url: pageUrl, description })
  pages++
}

// Homepage #root: intro text + crawlable links to every project page
const homeHtml = `<main class="mx-auto w-full max-w-5xl px-6 py-8">
  <h1>${esc(SITE_NAME)}</h1>
  <p>${esc(SITE_DESCRIPTION)}</p>
  <ul>
${navItems
  .map(
    (item) =>
      `    <li><a href="${item.url}">${esc(item.title)}</a> — ${esc(item.description)}</li>`,
  )
  .join('\n')}
  </ul>
</main>`
await fs.writeFile(
  path.join(DIST_DIR, 'index.html'),
  baseHtml.replace(
    '<div id="root"></div>',
    `<div id="root">${splash}${homeHtml}</div>`,
  ),
)

// llms.txt — summary for AI agents (llmstxt.org convention)
const llms = `# ${SITE_NAME}

> ${SITE_DESCRIPTION}. Сайт: ${SITE_URL}

## Проекты

${navItems.map((i) => `- [${i.title}](${i.url}) — ${i.description}`).join('\n')}
`
await fs.writeFile(path.join(DIST_DIR, 'llms.txt'), llms)

// XML sitemap: homepage + every project page
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemapUrls
  .map(
    (u) =>
      `  <url>\n    <loc>${u.loc}</loc>\n    <lastmod>${u.lastmod}</lastmod>\n  </url>`,
  )
  .join('\n')}
</urlset>
`
await fs.writeFile(path.join(DIST_DIR, 'sitemap.xml'), sitemap)

// SPA fallback for unknown routes
await fs.copyFile(
  path.join(DIST_DIR, 'index.html'),
  path.join(DIST_DIR, '404.html'),
)

console.log(`\nbuild-og: ${pages} project pages with OG meta`)
if (failures.length) {
  console.error('Failed:\n  ' + failures.join('\n  '))
  process.exitCode = 1
}
