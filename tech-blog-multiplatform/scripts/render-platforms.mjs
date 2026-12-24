#!/usr/bin/env node
/**
 * 一份正文渲染多个平台 Markdown
 *
 * node render-platforms.mjs --root . --title "标题" --summary "摘要" \
 *   --body-file docs/_drafts/body.md --out-dir docs/publish --slug demo
 *
 * node render-platforms.mjs --root . --manifest docs/_drafts/manifest.json
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  ALL_PLATFORMS,
  DEFAULT_PLATFORMS,
  loadBlogConfig
} from './load-blog-config.mjs'

const PLATFORM_META = {
  github: { label: 'GitHub 文档', category: 'docs', imageHint: '相对路径即可，作为原文库' },
  csdn: { label: 'CSDN', category: '后端', imageHint: '发布前把本地图片重新上传到 CSDN' },
  juejin: { label: '掘金', category: '后端', imageHint: '粘贴后重新上传图片，补齐标签和专栏' },
  jianshu: { label: '简书', category: '程序员', imageHint: '简书导入后检查图片和代码块' },
  cnblogs: { label: '博客园', category: 'Java', imageHint: '博客园 Markdown 编辑器中重新插入图片' },
  segmentfault: { label: '思否', category: 'java', imageHint: '思否编辑器中重新上传图片' },
  aliyun: { label: '阿里云开发者社区', category: '开发与运维', imageHint: '社区编辑器中重新上传图片' },
  wechat: { label: '微信公众号', category: '技术', imageHint: '按占位提示上传图片' },
  devto: { label: 'Dev.to', category: 'tutorial', imageHint: '上传封面和正文图片，保留 canonical' },
  hashnode: { label: 'Hashnode', category: 'tutorial', imageHint: '上传图片并设置 canonical' },
  medium: { label: 'Medium', category: 'Programming', imageHint: '导入 Markdown 后检查代码块和图片' }
}

function today () {
  return new Date().toISOString().slice(0, 10)
}

function parseArgs () {
  const args = process.argv.slice(2)
  const out = {
    root: '',
    title: '',
    summary: '',
    audience: '',
    tags: '',
    part: '',
    bodyFile: '',
    body: '',
    outDir: '',
    slug: '',
    platforms: '',
    manifest: '',
    published: today(),
    updated: today(),
    seriesTitle: '',
    seriesIndexUrl: '',
    canonicalUrl: ''
  }
  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    if (a === '--root') out.root = args[++i] ?? ''
    else if (a === '--title') out.title = args[++i] ?? ''
    else if (a === '--summary') out.summary = args[++i] ?? ''
    else if (a === '--audience') out.audience = args[++i] ?? ''
    else if (a === '--tags') out.tags = args[++i] ?? ''
    else if (a === '--part') out.part = args[++i] ?? ''
    else if (a === '--body-file') out.bodyFile = args[++i] ?? ''
    else if (a === '--body') out.body = args[++i] ?? ''
    else if (a === '--out-dir') out.outDir = args[++i] ?? ''
    else if (a === '--slug') out.slug = args[++i] ?? ''
    else if (a === '--platforms') out.platforms = args[++i] ?? ''
    else if (a === '--manifest') out.manifest = args[++i] ?? ''
    else if (a === '--published') out.published = args[++i] ?? out.published
    else if (a === '--updated') out.updated = args[++i] ?? out.updated
    else if (a === '--series-title') out.seriesTitle = args[++i] ?? ''
    else if (a === '--series-index') out.seriesIndexUrl = args[++i] ?? ''
    else if (a === '--canonical-url') out.canonicalUrl = args[++i] ?? ''
  }
  return out
}

function slugify (value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[【】\[\]（）()]/g, '')
    .replace(/[^\w\u4e00-\u9fff]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'article'
}

function padPart (part) {
  const n = String(part || '').trim()
  if (!n) return ''
  return /^\d+$/.test(n) ? n.padStart(2, '0') : n
}

function resolvePlatforms (raw, cfg) {
  const text = String(raw || '').trim().toLowerCase()
  if (!text || text === 'default') {
    return cfg.platforms.length ? cfg.platforms : DEFAULT_PLATFORMS
  }
  if (text === 'all') return ALL_PLATFORMS
  const list = text.split(',').map((item) => item.trim()).filter(Boolean)
  const unknown = list.filter((item) => !ALL_PLATFORMS.includes(item))
  if (unknown.length) {
    throw new Error(`未知平台：${unknown.join(', ')}。可选：${ALL_PLATFORMS.join(', ')}`)
  }
  return list
}

function normalizeNewlines (text) {
  return String(text || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n')
}

function stripYaml (text) {
  return text.replace(/^---\n[\s\S]*?\n---\n/, '')
}

function stripFooter (text) {
  const markers = ['**关于作者**', '## 如何联系我']
  let cut = text.length
  for (const marker of markers) {
    const idx = text.lastIndexOf(marker)
    if (idx >= 0 && idx < cut) cut = idx
  }
  if (cut < text.length) {
    let head = text.slice(0, cut)
    head = head.replace(/\n---\s*$/, '\n')
    return head
  }
  return text
}

function stripLeadingMeta (text) {
  let t = text.trim()
  t = t.replace(/^#\s+[^\n]+\n+/, '')
  t = t.trim()
  t = t.replace(/^(?:>[^\n]*\n)+\s*---\s*\n+/, '')
  t = t.trim()
  t = t.replace(/^>\s*\*\*作者\*\*：[\s\S]*?\n---\s*\n+/, '')
  return t.trim()
}

function stripTrailingContact (text) {
  return text.replace(/\n*有问题可以联系我：[^\n]+\s*$/u, '').trim()
}

function extractCanonicalBody (raw) {
  const text = normalizeNewlines(raw).trim()
  return stripTrailingContact(stripLeadingMeta(stripFooter(stripYaml(text))).trim())
}

function firstParagraph (body) {
  const block = body.split(/\n{2,}/).find((item) => {
    const t = item.trim()
    return t && !t.startsWith('#') && !t.startsWith('|') && !t.startsWith('```')
  })
  return (block || '').replace(/\s+/g, ' ').trim()
}

function yamlEscape (value) {
  return String(value || '').replace(/"/g, '\\"')
}

function splitTags (tags) {
  return String(tags || '')
    .split(/[,，]/)
    .map((item) => item.trim())
    .filter(Boolean)
}

function platformHomes (cfg) {
  const rows = [
    ['CSDN', cfg.csdnBlogUrl],
    ['掘金', cfg.juejinHomeUrl],
    ['简书', cfg.jianshuHomeUrl],
    ['博客园', cfg.cnblogsHomeUrl],
    ['思否', cfg.segmentfaultHomeUrl],
    ['阿里云开发者社区', cfg.aliyunHomeUrl],
    ['GitHub', cfg.githubHomeUrl || cfg.projectGithub]
  ]
  return rows.filter(([, url]) => url)
}

function renderAuthorBlock (cfg, article) {
  const lines = [
    '**关于作者**',
    '',
    `${cfg.authorLine}${cfg.authorTitle ? `，${cfg.authorTitle}` : ''}。`,
    ''
  ]
  if (cfg.authorTraits) {
    lines.push(`技术特点：${cfg.authorTraits}。`, '')
  }
  const emails = [cfg.contactEmail, cfg.contactEmailAlt].filter(Boolean).join(' | ')
  if (emails) lines.push(`邮箱：${emails}`, '')
  if (cfg.communityLine) lines.push(cfg.communityLine, '')
  if (cfg.projectGithub) lines.push(`GitHub：${cfg.projectGithub}`, '')
  lines.push('**版权声明**', '')
  lines.push(`本文为原创内容，转载请注明出处：${article.articleUrl || '[文章链接]'}`)
  return lines.join('\n')
}

function renderFullFooter (cfg, article) {
  const homes = platformHomes(cfg)
  const contact = [
    '## 如何联系我',
    '',
    '- **评论区留言**（推荐，便于其他读者共同学习）；'
  ]
  for (const [name, url] of homes) {
    contact.push(`- **${name}**：[${cfg.authorName}](${url})；`)
  }
  if (cfg.wechatName) contact.push(`- **微信公众号**：${cfg.wechatName}；`)
  contact.push(`- **系列文章导航**：[${article.seriesTitle}](${article.seriesIndexUrl})`)
  contact.push('', '---', '', '**更新记录**：')
  contact.push(`- 首次发布：${article.published}`)
  contact.push(`- 最后修改：${article.updated}`)
  return `${renderAuthorBlock(cfg, article)}\n\n---\n\n${contact.join('\n')}`
}

function renderShortFooter (cfg, article) {
  const lines = [
    '---',
    '',
    `作者：${cfg.authorLine}  `,
    `邮箱：${cfg.contactEmail}  `
  ]
  if (cfg.projectGithub) lines.push(`GitHub：${cfg.projectGithub}  `)
  if (cfg.csdnBlogUrl) lines.push(`CSDN：${cfg.csdnBlogUrl}  `)
  lines.push(`转载请注明出处：${article.articleUrl || '[文章链接]'}`)
  lines.push('', `更新：${article.updated}`)
  return lines.join('\n')
}

function rewriteImagesForSubdir (body) {
  return body.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (all, alt, src) => {
    const cleaned = src.trim().replace(/^<|>$/g, '')
    if (/^(https?:|data:|\/)/i.test(cleaned)) return all
    if (cleaned.startsWith('../')) return all
    return `![${alt}](../${cleaned.replace(/^\.\//, '')})`
  })
}

function wechatImages (body) {
  return body.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_, alt, src) => {
    const label = alt.trim() || path.basename(src.trim())
    return `【请上传图片：${label}】`
  })
}

function collectLocalImages (body, bodyFile, repoRoot) {
  const found = []
  const re = /!\[[^\]]*]\(([^)]+)\)/g
  let match
  while ((match = re.exec(body))) {
    const src = match[1].trim().replace(/^<|>$/g, '')
    if (/^(https?:|data:)/i.test(src)) continue
    const candidates = []
    if (bodyFile) candidates.push(path.resolve(path.dirname(bodyFile), src))
    candidates.push(path.resolve(repoRoot, src))
    candidates.push(path.resolve(repoRoot, 'docs', src))
    const hit = candidates.find((item) => fs.existsSync(item) && fs.statSync(item).isFile())
    if (hit) found.push({ src, abs: hit })
  }
  return found
}

function copyImages (images, outDir) {
  const copied = []
  for (const image of images) {
    const base = path.basename(image.abs)
    const destDir = path.join(outDir, 'images')
    fs.mkdirSync(destDir, { recursive: true })
    const dest = path.join(destDir, base)
    if (path.resolve(image.abs) !== path.resolve(dest)) {
      fs.copyFileSync(image.abs, dest)
    }
    copied.push(base)
  }
  return copied
}

function normalizeImageRefs (body) {
  return body.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (all, alt, src) => {
    const cleaned = src.trim().replace(/^<|>$/g, '')
    if (/^(https?:|data:)/i.test(cleaned)) return all
    return `![${alt}](images/${path.basename(cleaned)})`
  })
}

function articleFileName (platform, article) {
  const part = padPart(article.part)
  if (platform === 'csdn') {
    return part ? `CSDN-${part}-${article.slug}.md` : `CSDN-${article.slug}.md`
  }
  return part ? `${part}-${article.slug}.md` : `${article.slug}.md`
}

function canonicalGithubUrl (cfg, article, fileName) {
  if (article.canonicalUrl) return article.canonicalUrl
  if (!cfg.projectGithub) return ''
  return `${cfg.projectGithub.replace(/\/$/, '')}/blob/main/docs/publish/github/${fileName}`
}

function renderGithub (cfg, article, body) {
  return [
    `# ${article.title}`,
    '',
    body,
    '',
    `有问题可以联系我：${cfg.contactEmail}`,
    ''
  ].join('\n')
}

function renderCsdnOrGithub (platform, cfg, article, body) {
  if (platform === 'github') return renderGithub(cfg, article, body)

  const fileName = articleFileName(platform, article)
  const articleUrl = article.articleUrl || canonicalGithubUrl(cfg, article, fileName) || '[文章链接]'
  const withUrl = { ...article, articleUrl }
  const yaml = [
    '---',
    `title: "${yamlEscape(article.title)}"`,
    `author: ${cfg.authorDisplay}`,
    `tags: ${article.tags}`,
    `summary: ${article.summary}`,
    `series: ${article.seriesTitle}`,
    `series_index: ${article.seriesIndexUrl}`,
    `published: ${article.published}`,
    `updated: ${article.updated}`,
    '---'
  ]

  return [
    ...yaml,
    '',
    `# ${article.title}`,
    '',
    `> **作者**：${cfg.authorDisplay}  `,
    `> **系列**：[${article.seriesTitle}](${article.seriesIndexUrl}) · 第 ${article.part || '-'} 篇  `,
    `> **阅读对象**：${article.audience}  `,
    `> **摘要**：${article.summary}`,
    '',
    '---',
    '',
    body,
    '',
    renderFullFooter(cfg, withUrl),
    ''
  ].join('\n')
}

function renderJuejin (cfg, article, body) {
  return [
    `# ${article.title}`,
    '',
    article.summary,
    '',
    `标签：${splitTags(article.tags).join(' / ')}`,
    '',
    body,
    '',
    renderShortFooter(cfg, article),
    ''
  ].join('\n')
}

function renderJianshu (cfg, article, body) {
  return [
    `# ${article.title}`,
    '',
    `${article.summary}适合 ${article.audience} 按步骤对照实践。`,
    '',
    body,
    '',
    renderShortFooter(cfg, article),
    ''
  ].join('\n')
}

function renderCnblogs (cfg, article, body) {
  return [
    `# ${article.title}`,
    '',
    `> 作者：${cfg.authorDisplay}  `,
    `> 系列：[${article.seriesTitle}](${article.seriesIndexUrl})  `,
    `> 摘要：${article.summary}`,
    '',
    body,
    '',
    renderFullFooter(cfg, article),
    ''
  ].join('\n')
}

function looksLikeTroubleshoot (body, title) {
  return /排错|报错|失败|异常|500|无法|不能/.test(`${title}\n${body}`)
}

function renderSegmentfault (cfg, article, body) {
  const lines = [`# ${article.title}`, '']
  if (looksLikeTroubleshoot(body, article.title)) {
    lines.push('## 本文解决的问题', '')
    lines.push(article.summary || firstParagraph(body), '')
  } else {
    lines.push(article.summary, '')
  }
  lines.push(body, '', renderShortFooter(cfg, article), '')
  return lines.join('\n')
}

function renderAliyun (cfg, article, body) {
  const tags = splitTags(article.tags)
  const productHints = tags.filter((tag) => /百炼|DashScope|通义|阿里云|Spring AI/i.test(tag))
  return [
    `# ${article.title}`,
    '',
    '## 适用环境',
    '',
    `- 项目：${cfg.projectName}`,
    `- 读者：${article.audience}`,
    productHints.length ? `- 相关产品 / 技术：${productHints.join('、')}` : `- 技术标签：${tags.join('、') || 'Java'}`,
    `- 代码：${cfg.projectGithub || '见正文仓库地址'}`,
    '',
    article.summary,
    '',
    body,
    '',
    renderShortFooter(cfg, article),
    ''
  ].join('\n')
}

function renderWechat (cfg, article, body) {
  return [
    `# ${article.title}`,
    '',
    article.summary,
    '',
    wechatImages(body),
    '',
    renderShortFooter(cfg, article),
    ''
  ].join('\n')
}

function renderDevto (cfg, article, body, canonical) {
  const tags = splitTags(article.tags).slice(0, 4).map((tag) => tag.replace(/\s+/g, '').toLowerCase())
  const yaml = [
    '---',
    `title: "${yamlEscape(article.title)}"`,
    'published: false',
    `tags: ${tags.join(', ')}`
  ]
  if (canonical) yaml.push(`canonical_url: ${canonical}`)
  yaml.push('---')
  return [
    ...yaml,
    '',
    article.summary,
    '',
    body,
    '',
    renderShortFooter(cfg, { ...article, articleUrl: canonical || article.articleUrl }),
    ''
  ].join('\n')
}

function renderHashnode (cfg, article, body, canonical) {
  const yaml = [
    '---',
    `title: "${yamlEscape(article.title)}"`,
    `tags: ${splitTags(article.tags).join(', ')}`
  ]
  if (canonical) yaml.push(`canonical: ${canonical}`)
  yaml.push('---')
  return [
    ...yaml,
    '',
    article.summary,
    '',
    body,
    '',
    renderShortFooter(cfg, { ...article, articleUrl: canonical || article.articleUrl }),
    ''
  ].join('\n')
}

function renderMedium (cfg, article, body, canonical) {
  return [
    `# ${article.title}`,
    '',
    article.summary,
    '',
    body,
    '',
    canonical ? `原文：${canonical}` : '',
    '',
    renderShortFooter(cfg, { ...article, articleUrl: canonical || article.articleUrl }),
    ''
  ].join('\n')
}

function renderPlatform (platform, cfg, article, body) {
  const rewritten = rewriteImagesForSubdir(normalizeImageRefs(body))
  const githubFile = articleFileName('github', article)
  const canonical = canonicalGithubUrl(cfg, article, githubFile)
  const withUrl = {
    ...article,
    articleUrl: article.articleUrl || canonical || '[文章链接]'
  }

  if (platform === 'github' || platform === 'csdn') return renderCsdnOrGithub(platform, cfg, withUrl, rewritten)
  if (platform === 'juejin') return renderJuejin(cfg, withUrl, rewritten)
  if (platform === 'jianshu') return renderJianshu(cfg, withUrl, rewritten)
  if (platform === 'cnblogs') return renderCnblogs(cfg, withUrl, rewritten)
  if (platform === 'segmentfault') return renderSegmentfault(cfg, withUrl, rewritten)
  if (platform === 'aliyun') return renderAliyun(cfg, withUrl, rewritten)
  if (platform === 'wechat') return renderWechat(cfg, withUrl, rewritten)
  if (platform === 'devto') return renderDevto(cfg, withUrl, rewritten, canonical)
  if (platform === 'hashnode') return renderHashnode(cfg, withUrl, rewritten, canonical)
  if (platform === 'medium') return renderMedium(cfg, withUrl, rewritten, canonical)
  throw new Error(`未实现平台：${platform}`)
}

function loadArticleFromCli (cli, cfg) {
  const bodyRaw = cli.bodyFile
    ? fs.readFileSync(path.resolve(cli.root || cfg.repoRoot, cli.bodyFile), 'utf8')
    : cli.body
  if (!cli.title) throw new Error('缺少 --title')
  if (!bodyRaw) throw new Error('缺少正文：--body-file 或 --body')
  const slug = cli.slug || slugify(cli.title)
  return {
    title: cli.title,
    summary: cli.summary || firstParagraph(extractCanonicalBody(bodyRaw)),
    audience: cli.audience || cfg.defaultAudience,
    tags: cli.tags || cfg.defaultTags,
    part: cli.part,
    slug,
    bodyFile: cli.bodyFile ? path.resolve(cli.root || cfg.repoRoot, cli.bodyFile) : '',
    body: extractCanonicalBody(bodyRaw),
    published: cli.published,
    updated: cli.updated,
    seriesTitle: cli.seriesTitle || cfg.seriesTitle,
    seriesIndexUrl: cli.seriesIndexUrl || cfg.seriesIndexUrl,
    canonicalUrl: cli.canonicalUrl
  }
}

function loadManifest (cli, cfg) {
  const manifestPath = path.resolve(cli.root || cfg.repoRoot, cli.manifest)
  const data = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
  const articles = Array.isArray(data) ? data : data.articles
  if (!Array.isArray(articles) || !articles.length) {
    throw new Error('manifest 需要 articles 数组')
  }
  return articles.map((item) => {
    const bodyFile = path.resolve(cli.root || cfg.repoRoot, item.bodyFile)
    const raw = fs.readFileSync(bodyFile, 'utf8')
    return {
      title: item.title,
      summary: item.summary || firstParagraph(extractCanonicalBody(raw)),
      audience: item.audience || cfg.defaultAudience,
      tags: item.tags || cfg.defaultTags,
      part: item.part || '',
      slug: item.slug || slugify(item.title),
      bodyFile,
      body: extractCanonicalBody(raw),
      published: item.published || cli.published,
      updated: item.updated || cli.updated,
      seriesTitle: item.seriesTitle || cli.seriesTitle || cfg.seriesTitle,
      seriesIndexUrl: item.seriesIndexUrl || cli.seriesIndexUrl || cfg.seriesIndexUrl,
      canonicalUrl: item.canonicalUrl || ''
    }
  })
}

function renderPublishGuide (cfg, platforms, records, outDir) {
  const lines = [
    '# 多平台发布清单',
    '',
    `生成时间：${today()}  `,
    `项目：${cfg.projectName}  `,
    `作者：${cfg.authorLine}`,
    '',
    '本目录只提供可粘贴文稿，不自动登录或发帖。发布前按各平台要求重新上传图片。',
    ''
  ]

  for (const record of records) {
    lines.push(`## ${record.article.title}`, '')
    lines.push(`- 摘要：${record.article.summary}`)
    lines.push(`- 标签：${record.article.tags}`)
    lines.push(`- 原文库：\`${path.relative(outDir, record.files.github || record.files[platforms[0]]).replace(/\\/g, '/')}\``)
    lines.push('')
    lines.push('| 平台 | 文件 | 建议分类 | 图片处理 |')
    lines.push('|------|------|----------|----------|')
    for (const platform of platforms) {
      const meta = PLATFORM_META[platform]
      const rel = path.relative(outDir, record.files[platform]).replace(/\\/g, '/')
      lines.push(`| ${meta.label} | \`${rel}\` | ${meta.category} | ${meta.imageHint} |`)
    }
    lines.push('')
  }

  lines.push('## 发布顺序建议', '')
  lines.push('1. 先把 GitHub 原文推到仓库；')
  lines.push('2. 再发 CSDN / 掘金，作为国内主发；')
  lines.push('3. 其余平台同步时注明原文链接；')
  lines.push('4. 不要把 `config/local/*.env` 和任何密钥写进文章。')
  lines.push('')
  return lines.join('\n')
}

function ensureDir (dir) {
  fs.mkdirSync(dir, { recursive: true })
}

function writeArticle (cfg, platforms, article, outDir) {
  const images = collectLocalImages(article.body, article.bodyFile, cfg.repoRoot)
  copyImages(images, outDir)
  const files = {}
  for (const platform of platforms) {
    const dir = path.join(outDir, platform)
    ensureDir(dir)
    const fileName = articleFileName(platform, article)
    const outFile = path.join(dir, fileName)
    fs.writeFileSync(outFile, renderPlatform(platform, cfg, article, article.body), 'utf8')
    files[platform] = outFile
    console.log(`[blog] ${platform} -> ${outFile}`)
  }

  const canonicalDir = path.join(outDir, 'canonical')
  ensureDir(canonicalDir)
  const canonicalFile = path.join(canonicalDir, `${padPart(article.part) ? `${padPart(article.part)}-` : ''}${article.slug}.md`)
  fs.writeFileSync(
    canonicalFile,
    [`# ${article.title}`, '', article.summary, '', normalizeImageRefs(article.body), ''].join('\n'),
    'utf8'
  )
  files.canonical = canonicalFile
  return files
}

function main () {
  const cli = parseArgs()
  const cfg = loadBlogConfig({ root: cli.root || undefined })
  const platforms = resolvePlatforms(cli.platforms, cfg)
  const configuredPublish = cfg.raw.BLOG_PUBLISH_DIR || ''
  const outDir = path.resolve(cfg.repoRoot, cli.outDir || configuredPublish || 'docs/publish')
  const articles = cli.manifest ? loadManifest(cli, cfg) : [loadArticleFromCli(cli, cfg)]

  ensureDir(outDir)
  const records = articles.map((article) => ({
    article,
    files: writeArticle(cfg, platforms, article, outDir)
  }))

  const publishFile = path.join(outDir, 'PUBLISH.md')
  fs.writeFileSync(publishFile, renderPublishGuide(cfg, platforms, records, outDir), 'utf8')
  console.log(`[blog] 发布清单 -> ${publishFile}`)
}

try {
  main()
} catch (err) {
  console.error(`[blog] ${err.message}`)
  process.exit(1)
}
