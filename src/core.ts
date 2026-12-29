import * as path from "node:path";

/** 独立于 ffmpeg 的纯逻辑：时间点计算、拼图网格、索引条目模型 */

/** 在视频时长内均匀取 n 个抽帧时间点（避开 0 和结尾的纯黑帧） */
export function sampleTimes(duration: number, n: number): number[] {
  if (duration <= 0 || n <= 0) return [];
  if (n === 1) return [duration / 2];
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    // 区间取 [5%, 95%]，避免片头片尾黑场
    const t = duration * (0.05 + (0.9 * i) / (n - 1));
    out.push(Math.round(t * 1000) / 1000);
  }
  return out;
}

/** 拼图网格：n 张图 → 最接近方形的列数 */
export function gridFor(n: number): { cols: number; rows: number } {
  if (n <= 0) return { cols: 1, rows: 1 };
  const cols = Math.ceil(Math.sqrt(n));
  return { cols, rows: Math.ceil(n / cols) };
}

/** 缩略图尺寸（宽, 高）：按源方向给长边上限，保证拼图不至于巨大 */
export function thumbSize(width: number, height: number, longSide = 320): { w: number; h: number } {
  const scale = longSide / Math.max(width, height);
  // ffmpeg 的 scale 需要偶数，避免某些编码器报错
  const even = (x: number) => Math.max(2, Math.round(x / 2) * 2);
  return { w: even(width * scale), h: even(height * scale) };
}

export interface MediaEntry {
  /** 绝对路径 */
  file: string;
  /** 文件名 */
  name: string;
  /** 文件大小（字节） */
  sizeBytes: number;
  /** 时长（秒），探测失败为 null */
  duration: number | null;
  width: number | null;
  height: number | null;
  fps: number | null;
  /** 拼图 PNG 相对路径（相对输出目录），抽帧失败为 null */
  sheet: string | null;
  /** 单帧缩略图（可选，列表态用） */
  poster: string | null;
  /** 探测/抽帧错误信息 */
  error: string | null;
}

export function isVideoFile(name: string): boolean {
  return /\.(mp4|mov|mkv|avi|flv|webm|m4v|ts|wmv)$/i.test(name);
}

/** 从全路径取相对输出目录的 POSIX 风格路径（HTML 里 img src 用） */
export function relPosix(fromDir: string, toFile: string): string {
  return path.relative(fromDir, toFile).split(path.sep).join("/");
}

/** 给素材排序：按文件名自然序（a2 < a10） */
export function naturalCompare(a: string, b: string): number {
  return a.localeCompare(b, "zh-CN", { numeric: true, sensitivity: "base" });
}

export interface SheetOptions {
  /** 每个视频抽几帧 */
  frames: number;
  /** 缩略图长边像素 */
  thumbLongSide: number;
  /** 拼图网格列数（0=自动按帧数算） */
  cols?: number;
}
