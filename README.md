# thumbsheet 🎞️

批量给视频抽帧生成**缩略图拼图（contact sheet）** + 一个**可筛选的素材索引页**，按方向 / 时长 / 文件名快速选片。

> 选素材时逐个点开视频太慢。thumbsheet 把每个视频均匀抽几帧拼成一张图，全部排在网页里，按「竖屏 / 短于 15 秒 / 文件名含 xxx」一筛就找到。
> 和 [clipdoctor](https://github.com/leizhihai/clipdoctor) 配套：clipdoctor 体检规格，thumbsheet 帮你选片。

## 特性

- **均匀抽帧拼图**：避开片头片尾黑场（5%~95% 区间），N 帧自动排成最接近方形的网格（4→2×2，9→3×3）
- **可筛选索引页**：单页 HTML，按竖屏/横屏/短片/中片/长片 + 文件名筛选，点拼图放大
- **零依赖**：只用系统 ffmpeg / ffprobe（Node ≥ 20）
- **索引 JSON**：`index.json` 给脚本复用

## 安装 & 用

```bash
npm install && npm run build
```

```bash
# 扫一个目录：抽帧拼图 + 生成 index.html
node dist/cli.js "D:/GameVideos/valorant"

# 每个视频抽 6 帧，输出到 out/
node dist/cli.js "D:/即梦素材" -f 6 -o out/

# 单个文件 + 额外生成中点封面
node dist/cli.js video.mp4 --poster

# 机器可读（不写 index.html 也行，其实都会写）
node dist/cli.js 目录 --json
```

| 参数 | 默认 | 说明 |
|---|---|---|
| `-f, --frames n` | 4 | 每个视频抽几帧（1-16） |
| `-o, --out 目录` | `thumbsheet-out` | 输出目录（含 `sheets/`、`posters/`、`index.html`、`index.json`） |
| `--thumb px` | 320 | 缩略图长边像素 |
| `--poster` | 关 | 额外生成中点封面 jpg |

输出结构：

```
out/
├── index.html      ← 可筛选索引页（双击打开）
├── index.json      ← 索引数据
├── sheets/         ← 每个视频一张拼图 PNG
└── posters/        ← 可选：中点封面 JPG
```

## 作为库

```js
import { sampleTimes, gridFor, thumbSize } from "thumbsheet/core";
```

## 依赖

- Node ≥ 20
- ffmpeg / ffprobe 在 PATH（或设置 `THUMBSHEET_FFMPEG` / `THUMBSHEET_FFPROBE`）

## 测试

```bash
npm test   # 8 项：抽帧时间点/网格/尺寸/排序/转义
```

## License

MIT
