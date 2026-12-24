# 平台差异

生成时按平台改外壳，不改技术事实。图片默认保留 Markdown 引用；发布时按下列说明处理。

## github

- 定位：原文库，相对路径图片可直接引用
- 版式贴近作者 CSDN 博文：标题 + 背景/步骤/截图，文末只留联系方式
- 不写 YAML、阅读对象、摘要引用块和更新记录
- 输出：`github/<slug>.md`

## csdn

- 定位：搜索收录、系列专栏
- 保留 YAML、标题下作者/系列/摘要引用块、完整页脚
- 标题可用 `【一】`
- 图片需上传到 CSDN，本地相对路径发布后会失效
- 输出：`csdn/CSDN-<slug>.md`

## juejin

- 定位：开发者社区首发 / 同步
- 不依赖 YAML；文首保留摘要和标签行，方便粘贴到掘金编辑器
- 页脚缩短，保留 GitHub 与转载说明
- 标签建议 3 到 5 个
- 输出：`juejin/<slug>.md`

## jianshu

- 定位：简书同步，阅读向
- 去掉 YAML；标题下用一段导读代替复杂元数据
- 保留步骤、代码和截图；页脚缩短
- 输出：`jianshu/<slug>.md`

## cnblogs

- 定位：博客园，后端长文和搜索沉淀
- Markdown 正文 + 完整技术步骤
- 发布清单给出建议分类，如 `Java`、`Spring`
- 输出：`cnblogs/<slug>.md`

## segmentfault

- 定位：思否，实战和排错
- 若正文含明显报错/排查，文首加「本文解决的问题」
- 输出：`segmentfault/<slug>.md`

## aliyun

- 定位：阿里云开发者社区
- 文首补充适用产品和环境，如百炼、DashScope、通义千问
- 不写夸张营销语
- 输出：`aliyun/<slug>.md`

## wechat

- 定位：公众号草稿
- 去掉 YAML；图片改为 `【请上传图片：说明】`
- 保留小标题和代码块
- 输出：`wechat/<slug>.md`

## devto

- 定位：海外开发者社区
- YAML 含 `title`、`tags`、`canonical_url`（指向 GitHub 原文）
- 默认仍输出中文；用户要求英文时再翻译
- 输出：`devto/<slug>.md`

## hashnode

- 定位：个人技术博客托管
- YAML 含 title / tags / canonical
- 输出：`hashnode/<slug>.md`

## medium

- 定位：观点或讲解向同步，代码教程不是首选
- 无 YAML；文末注明原文链接
- 输出：`medium/<slug>.md`
