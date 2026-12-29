#!/usr/bin/env node
/**
 * thumbsheet —— 批量视频抽帧拼图 + 可筛选素材索引页
 *
 *   thumbsheet <目录或文件>              抽帧拼图 + 生成 index.html
 *   thumbsheet <目录> -f 6               每个视频抽 6 帧
 *   thumbsheet <目录> -o out/           输出目录
 *   thumbsheet <目录> --poster          额外生成中点封面
 */
import * as fs from "node:fs";
import * as path from "node:path";
import { isVideoFile, naturalCompare, gridFor } from "./core.js";
import { scanDir, FF_HINT } from "./ff.js";
import { renderIndex } from "./report.js";

const HELP = `thumbsheet — 批量视频抽帧拼图（contact sheet）+ 素材索引页

用法:
  thumbsheet <目录或文件>          扫描视频 → 抽帧拼图 → 生成 index.html
  -f, --frames <n>                每个视频抽几帧（默认 4）
  -o, --out <目录>                输出目录（默认 ./thumbsheet-out）
  --thumb <px>                    缩略图长边像素（默认 320）
  --poster                        额外生成中点封面 jpg（列表态）
  --json                          只输出索引 JSON（不写 index.html 也行）
  -h, --help

依赖: PATH 里的 ffmpeg / ffprobe（或环境变量 THUMBSHEET_FFMPEG / THUMBSHEET_FFPROBE）

退出码: 0=完成  2=用法/依赖错误`;

interface Args {
  target?: string;
  frames: number;
  out: string;
  thumb: number;
  poster: boolean;
  json: boolean;
  help: boolean;
}

function parseArgs(argv: string[]): Args {
  const a: Args = { frames: 4, out: "thumbsheet-out", thumb: 320, poster: false, json: false, help: false };
  for (let i = 0; i < argv.length; i++) {
    const x = argv[i];
    if (x === "-f" || x === "--frames") a.frames = Math.max(1, Math.min(16, Number(argv[++i]) || 4));
    else if (x === "-o" || x === "--out") a.out = argv[++i] ?? a.out;
    else if (x === "--thumb") a.thumb = Math.max(80, Number(argv[++i]) || 320);
    else if (x === "--poster") a.poster = true;
    else if (x === "--json") a.json = true;
    else if (x === "-h" || x === "--help") a.help = true;
    else if (x.startsWith("--")) { console.error(`未知参数: ${x}`); process.exit(2); }
    else if (!a.target) a.target = x;
  }
  return a;
}

function collect(target: string): string[] {
  const st = fs.statSync(target);
  if (st.isFile()) return isVideoFile(target) ? [target] : [];
  const out: string[] = [];
  const walk = (dir: string, depth: number) => {
    if (depth > 6) return;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full, depth + 1);
      else if (isVideoFile(e.name)) out.push(full);
    }
  };
  walk(target, 0);
  return out.sort(naturalCompare);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || !args.target) {
    console.log(HELP);
    process.exit(args.help ? 0 : 2);
  }
  if (!fs.existsSync(args.target)) {
    console.error(`路径不存在: ${args.target}`);
    process.exit(2);
  }
  const list = collect(args.target);
  if (list.length === 0) {
    console.error("没有找到视频文件");
    process.exit(2);
  }
  try {
    const entries = await scanDir(
      args.target,
      list,
      { frames: args.frames, thumbLongSide: args.thumb, outDir: args.out, poster: args.poster },
      (i, total, name) => {
        if (!args.json) process.stdout.write(`[${i}/${total}] ${name}\n`);
      },
    );

    const indexJson = path.join(args.out, "index.json");
    fs.mkdirSync(args.out, { recursive: true });
    fs.writeFileSync(indexJson, JSON.stringify(entries, null, 2), "utf8");

    if (args.json) {
      console.log(JSON.stringify(entries, null, 2));
    } else {
      const title = path.basename(path.resolve(args.target));
      const html = renderIndex(entries, title);
      const indexPath = path.join(args.out, "index.html");
      fs.writeFileSync(indexPath, html, "utf8");
      const failed = entries.filter((e) => e.error).length;
      console.log(`\n✓ 索引页: ${path.resolve(indexPath)}`);
      console.log(`  共 ${entries.length} 个视频，成功抽帧 ${entries.filter((e) => e.sheet).length}，失败 ${failed}`);
      if (failed) for (const e of entries.filter((x) => x.error)) console.log(`  ✖ ${e.name}: ${e.error}`);
    }
    process.exit(0);
  } catch (e) {
    const msg = (e as Error).message;
    if (msg === FF_HINT) {
      console.error(msg);
      process.exit(2);
    }
    console.error(msg);
    process.exit(2);
  }
}

main();
