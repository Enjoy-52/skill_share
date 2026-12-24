# 示例

## 单篇一次生成默认平台

用户：按当前项目写一篇掘金和 CSDN 都能发的文章。

1. 写好 `docs/_drafts/text2img-body.md`
2. 运行：

```bash
node <skill-root>/scripts/render-platforms.mjs \
  --root . \
  --title "【七】百炼文生图：qwen-image-3.0 实战" \
  --summary "说明 DashScope ImageModel 接入和默认返回 URL 的处理。" \
  --tags "Spring AI,百炼,文生图" \
  --part 7 \
  --platforms default \
  --body-file docs/_drafts/text2img-body.md \
  --out-dir docs/publish \
  --slug bailian-text2img
```

3. 交付 `docs/publish/PUBLISH.md` 和各平台目录。

## 多篇清单

`docs/_drafts/manifest.json`：

```json
{
  "articles": [
    {
      "slug": "spring-ai-start",
      "title": "【一】Spring AI 实战入门：项目搭建与环境准备",
      "summary": "从脚手架到环境变量配置。",
      "tags": "Spring AI,Spring Boot,Java",
      "part": 1,
      "bodyFile": "docs/_drafts/01-body.md"
    },
    {
      "slug": "bailian-text2img",
      "title": "【七】百炼文生图：qwen-image-3.0 实战",
      "summary": "接入 qwen-image-3.0 并展示生成结果。",
      "tags": "Spring AI,百炼,文生图",
      "part": 7,
      "bodyFile": "docs/_drafts/07-body.md"
    }
  ]
}
```

```bash
node <skill-root>/scripts/render-platforms.mjs \
  --root . \
  --manifest docs/_drafts/manifest.json \
  --platforms csdn,juejin,jianshu,aliyun \
  --out-dir docs/publish
```

## 从已有 CSDN 文稿扩展

```bash
node <skill-root>/scripts/render-platforms.mjs \
  --root . \
  --title "【九】百炼音频转文字：本地音频解析实战" \
  --summary "本地 mp3 转 Data URI 后识别。" \
  --tags "Spring AI,百炼,语音识别" \
  --part 9 \
  --platforms juejin,jianshu,cnblogs \
  --body-file docs/CSDN-09-百炼音频转文字.md \
  --out-dir docs/publish \
  --slug bailian-audio2text
```
