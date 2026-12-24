---
name: tech-blog-multiplatform
description: >-
  Writes one canonical technical article and renders platform-specific Markdown for
  CSDN, Juejin, Jianshu, Cnblogs, SegmentFault, Aliyun Developer, GitHub, WeChat,
  Dev.to, Hashnode, and Medium. Use when the user asks to write, generate, or
  publish CSDN/掘金/简书/博客园/思否/阿里云开发者社区 articles, 多平台发文, 一次性生成文章, or 技术博客.
---

# 多平台技术博客生成

从一份正文一次生成多个平台可粘贴的 Markdown。默认不登录、不自动发帖，只产出文稿和发布清单。

旧能力入口 [csdn-tech-blog](../csdn-tech-blog/SKILL.md) 仍可用于只发 CSDN。多平台或一次性生成时用本 skill。

## 何时使用

- 写 CSDN / 掘金 / 简书 / 博客园 / 思否 / 阿里云开发者社区文章
- 用户说：多平台发文、一次性生成、同步到各平台、技术博客
- 已有 CSDN 文稿，需要改写成其他平台版本

## 默认平台

用户未指定时生成：

`github,csdn,juejin,jianshu,cnblogs,segmentfault,aliyun`

用户点名时只生成点名平台。额外可选：`wechat`、`devto`、`hashnode`、`medium`。  
`all` 表示上面全部平台。

平台差异见 [platforms.md](platforms.md)。示例见 [examples.md](examples.md)。

## 工作流

复制并跟踪：

```
- [ ] 1. 读取配置
- [ ] 2. 核对项目事实与效果截图
- [ ] 3. 写一份 canonical 正文
- [ ] 4. 一次性渲染各平台文稿
- [ ] 5. 交付路径、发布字段、图片上传说明
```

### 1. 读取配置

```bash
node <skill-root>/scripts/load-blog-config.mjs --root .
```

`<skill-root>` 为本 skill 目录。本机常见位置：`%USERPROFILE%\.cursor\skills\tech-blog-multiplatform`。

配置分层：

| 层级 | 文件 | 内容 |
|------|------|------|
| 博主全局 | `~/.config/millennium-tech/blog-author.env` | 笔名、邮箱、各平台主页 |
| 项目级 | `config/local/blog.env` | 系列名、GitHub、默认平台、输出目录 |

没有全局配置时，先复制 [author.env.example](author.env.example)。不要读取或回显密码、Cookie、Token。

### 2. 核对事实

先读代码、配置、运行结果。用户要求效果截图时，把真实截图放到输出目录的 `images/`，正文用相对路径引用。不要编造未验证的成功结果。

正文风格沿用作者现有博文：背景、工作流程、开发工具表、问题、操作步骤、效果截图、排错说明。中文简体，第一人称实践分享。

GitHub 原文按个人博客口吻写：标题后直接进背景，少套话，不重复「这几天正好 / 希望能对同学有所帮助 / 至此下一篇」。不要把 YAML、阅读对象、摘要引用块、更新记录写进 GitHub 正文。

### 3. 写 canonical 正文

只写正文，不要手写各平台页脚。建议先存到：

`docs/_drafts/<slug>-body.md`

用户指定了输出目录时，以用户目录为准；否则用项目 `docs/publish/`。

### 4. 一次性渲染

单篇：

```bash
node <skill-root>/scripts/render-platforms.mjs \
  --root . \
  --title "【一】文章标题" \
  --summary "120字以内摘要" \
  --tags "Spring AI,Java" \
  --part 1 \
  --platforms default \
  --body-file docs/_drafts/article-body.md \
  --out-dir docs/publish \
  --slug spring-ai-start
```

多篇用清单：

```bash
node <skill-root>/scripts/render-platforms.mjs \
  --root . \
  --manifest docs/_drafts/manifest.json \
  --platforms default \
  --out-dir docs/publish
```

`manifest.json` 格式见 [examples.md](examples.md)。

已有完整 Markdown 时，可直接当正文输入；脚本会去掉旧 YAML 和旧页脚再按平台重渲染。

### 5. 交付

告诉用户：

- 各平台文件路径
- `PUBLISH.md` 里的标题 / 摘要 / 标签 / 分类
- 掘金、简书、CSDN、公众号等需要重新上传图片
- 不要提交 `config/local/*.env`
- 本 skill 只生成文稿，不代替登录发布

## 写作约束

- 密钥、Token、带签名的临时 URL 不进正文和截图说明
- 系列文标题沿用 `【一】` `【二】` 或 `{系列名} (03/10)：具体技术点`
- GitHub 版保留相对图片路径，作为原文库；版式贴近作者 CSDN 博文，不套发布元数据
- 公众号版把图片改成上传占位
- 各平台页脚保留作者、GitHub、转载说明；平台主页有配置才写入

## 脚本

| 脚本 | 作用 |
|------|------|
| `scripts/load-blog-config.mjs` | 合并全局与项目配置 |
| `scripts/render-platforms.mjs` | 一份正文渲染多个平台 |

## 安全

- 不读取 `CSDN_PASSWORD`、`CSDN_COOKIE`、各平台 Token
- 不把 `config/local/*.env` 写进文章
