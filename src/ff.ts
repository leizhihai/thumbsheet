import { execFile } from "node:child_process";
import { promisify } from "node:util";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import type { MediaEntry } from "./core.js";

const execFileAsync = promisify(execFile);

export function ffmpegBin(): string {
  return process.env.THUMBSHEET_FFMPEG || (process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg");
}
export function ffprobeBin(): string {
  return process.env.THUMBSHEET_FFPROBE || (process.platform === "win32" ? "ffprobe.exe" : "ffprobe");
}

export const FF_HINT =
  "未找到 ffmpeg/ffprobe。请安装 ffmpeg 并确保在 PATH 中，或设置 THUMBSHEET_FFMPEG / THUMBSHEET_FFPROBE 指向可执行文件。";

interface Probe {
  width: number | null;
  height: number | null;
  fps: number | null;
  duration: number | null;
}

function parseFps(s?: string): number | null {
  if (!s) return null;
  const [a, b] = s.split("/").map(Number);
  const v = b ? a / b : Number(s);
  return isFinite(v) && v > 0 ? v : null;
}

/** ffprobe 拿基本信息（失败不抛错，返回 null 字段） */
export async function probe(file: string): Promise<Probe> {
  let stdout: string;
  try {
    const r = await execFileAsync(
      ffprobeBin(),
      ["-v", "error", "-print_format", "json", "-show_format", "-show_streams", file],
      { maxBuffer: 16 * 1024 * 1024 },
    );
    stdout = r.stdout;
  } catch (e) {
    const msg = (e as Error).message || "";
    if (/ENOENT|not found|找不到/i.test(msg)) throw new Error(FF_HINT);
    return { width: null, height: null, fps: null, duration: null };
  }
  try {
    const d = JSON.parse(stdout) as {
      streams?: Array<{ codec_type?: string; width?: number; height?: number; avg_frame_rate?: string; r_frame_rate?: string }>;
      format?: { duration?: string };
    };
    const v = (d.streams ?? []).find((s) => s.codec_type === "video");
    const dur = Number(d.format?.duration ?? 0) || null;
    return {
      width: v?.width ?? null,
      height: v?.height ?? null,
      fps: parseFps(v?.avg_frame_rate || v?.r_frame_rate),
      duration: dur,
    };
  } catch {
    return { width: null, height: null, fps: null, duration: null };
  }
}

/**
 * 用 ffmpeg 的 select 滤镜一次抽 n 帧并拼成网格图：
 *   select='eq(n,0)+...' 太依赖帧号；用 fps 近似：fps = n / duration
 * 更稳的做法：对每个时间点单独截帧，再 tile 拼图 —— 一次进程用
 * select + tile 也能做，但时间点精确控制用「多输入 -ss」最直观。
 * 这里采用「先按 fps 采样 n 帧 → tile 拼」的单进程方案。
 */
export function sheetArgs(
  file: string,
  duration: number,
  opts: { frames: number; longSide: number; cols: number; out: string },
): string[] {
  const n = opts.frames;
  // 采样率：整个视频均匀采 n 帧
  const fps = Math.max(n / Math.max(duration, 0.1), 0.05);
  // 长边 → 短边（拼图尺寸用长边宽即可，这里统一缩到长边上限，保持比例）
  const vf =
    `fps=${fps.toFixed(4)},` +
    `scale=${opts.longSide}:-2:force_original_aspect_ratio=decrease,` +
    `tile=${opts.cols}x${Math.ceil(n / opts.cols)}:padding=4:margin=4:color=0x111827`;
  return ["-y", "-i", file, "-vf", vf, "-frames:v", "1", opts.out];
}

export async function makeSheet(
  file: string,
  duration: number,
  opts: { frames: number; longSide: number; cols: number; out: string },
): Promise<void> {
  try {
    await fs.mkdir(path.dirname(opts.out), { recursive: true });
    await execFileAsync(ffmpegBin(), sheetArgs(file, duration, opts), { maxBuffer: 32 * 1024 * 1024 });
  } catch (e) {
    const msg = (e as Error).message || "";
    if (/ENOENT|not found|找不到/i.test(msg)) throw new Error(FF_HINT);
    throw e;
  }
}

/** 单帧封面（取中点） */
export async function makePoster(file: string, duration: number, out: string, longSide = 320): Promise<void> {
  const t = duration > 0 ? duration / 2 : 0;
  await fs.mkdir(path.dirname(out), { recursive: true });
  await execFileAsync(
    ffmpegBin(),
    ["-y", "-ss", String(t), "-i", file, "-frames:v", "1", "-vf", `scale=${longSide}:-2:force_original_aspect_ratio=decrease`, out],
    { maxBuffer: 16 * 1024 * 1024 },
  );
}

export interface ScanOptions {
  frames: number;
  thumbLongSide: number;
  outDir: string;
  /** 是否也生成中点封面 poster */
  poster?: boolean;
}

/** 扫描目录：逐视频探测 + 生成拼图，返回索引条目 */
export async function scanDir(
  dir: string,
  list: string[],
  o: ScanOptions,
  onProgress?: (i: number, total: number, name: string, entry: MediaEntry) => void,
): Promise<MediaEntry[]> {
  const entries: MediaEntry[] = [];
  const base = path.resolve(o.outDir);
  const sheetsDir = path.join(base, "sheets");
  const postersDir = path.join(base, "posters");
  let i = 0;
  for (const file of list) {
    const name = path.basename(file);
    const entry: MediaEntry = {
      file: path.resolve(file),
      name,
      sizeBytes: 0,
      duration: null,
      width: null,
      height: null,
      fps: null,
      sheet: null,
      poster: null,
      error: null,
    };
    try {
      const st = await fs.stat(file);
      entry.sizeBytes = st.size;
      const p = await probe(file);
      entry.width = p.width;
      entry.height = p.height;
      entry.fps = p.fps;
      entry.duration = p.duration;

      if (p.duration && p.duration > 0 && p.width && p.height) {
        const cols = Math.ceil(Math.sqrt(o.frames));
        const safe = name.replace(/[^\w\u4e00-\u9fff.-]+/g, "_");
        const sheetPath = path.join(sheetsDir, `${safe}.png`);
        await makeSheet(file, p.duration, { frames: o.frames, longSide: o.thumbLongSide, cols, out: sheetPath });
        entry.sheet = path.join("sheets", `${safe}.png`).split(path.sep).join("/");
        if (o.poster) {
          const posterPath = path.join(postersDir, `${safe}.jpg`);
          try {
            await makePoster(file, p.duration, posterPath);
            entry.poster = path.join("posters", `${safe}.jpg`).split(path.sep).join("/");
          } catch { /* poster 失败不影响主流程 */ }
        }
      }
    } catch (e) {
      entry.error = (e as Error).message.slice(0, 200);
    }
    entries.push(entry);
    onProgress?.(++i, list.length, name, entry);
  }
  return entries;
}
