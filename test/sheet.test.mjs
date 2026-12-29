// thumbsheet 测试：时间点/网格/缩略尺寸/排序/报告
import { test } from "node:test";
import assert from "node:assert/strict";
import { sampleTimes, gridFor, thumbSize, isVideoFile, relPosix, naturalCompare } from "../dist/core.js";

test("抽帧时间点：均匀分布在 5%-95% 区间，避开首尾黑场", () => {
  const t = sampleTimes(100, 4);
  assert.equal(t.length, 4);
  assert.equal(t[0], 5);
  assert.equal(t[3], 95);
  assert.ok(t[1] > t[0] && t[2] > t[1] && t[3] > t[2]);
  // 中点单调
  assert.ok(Math.abs(t[1] - 35) < 0.01);
  assert.ok(Math.abs(t[2] - 65) < 0.01);
});

test("抽帧时间点：单帧取中点；时长为 0 → 空", () => {
  assert.deepEqual(sampleTimes(10, 1), [5]);
  assert.deepEqual(sampleTimes(0, 4), []);
  assert.deepEqual(sampleTimes(10, 0), []);
});

test("拼图网格：n → 最接近方形的列数", () => {
  assert.deepEqual(gridFor(4), { cols: 2, rows: 2 });
  assert.deepEqual(gridFor(9), { cols: 3, rows: 3 });
  assert.deepEqual(gridFor(5), { cols: 3, rows: 2 });
  assert.deepEqual(gridFor(6), { cols: 3, rows: 2 });
  assert.deepEqual(gridFor(1), { cols: 1, rows: 1 });
});

test("缩略图尺寸：长边归一到上限，偶数宽高，保持比例", () => {
  const s = thumbSize(1920, 1080, 320);
  assert.equal(s.w, 320);
  assert.equal(s.h % 2, 0);
  assert.ok(Math.abs(s.h - 180) <= 2);
  assert.equal(s.w % 2, 0);
  // 竖屏
  const p = thumbSize(1080, 1920, 320);
  assert.equal(p.h, 320);
  assert.ok(Math.abs(p.w - 180) <= 2);
});

test("视频扩展名识别", () => {
  for (const f of ["a.mp4", "b.MOV", "c.mkv", "d.avi", "e.flv", "f.webm", "g.m4v", "h.ts", "i.wmv"]) {
    assert.ok(isVideoFile(f), f);
  }
  for (const f of ["a.jpg", "b.png", "c.txt", "d.md", "e"]) assert.equal(isVideoFile(f), false, f);
});

test("相对路径转 POSIX（HTML src 用）", () => {
  const p = relPosix("D:/out", "D:/out/sheets/a.png");
  assert.equal(p, "sheets/a.png");
});

test("自然排序：a2 < a10，中文可排", () => {
  const arr = ["a10.mp4", "a2.mp4", "a1.mp4"].sort(naturalCompare);
  assert.deepEqual(arr, ["a1.mp4", "a2.mp4", "a10.mp4"]);
});

test("报告渲染：转义 + 筛选属性", async () => {
  const { renderIndex } = await import("../dist/report.js");
  const entries = [
    {
      file: "D:/v/<script>.mp4",
      name: "<script>.mp4",
      sizeBytes: 10 * 1048576,
      duration: 12.5,
      width: 1080,
      height: 1920,
      fps: 30,
      sheet: "sheets/x.png",
      poster: null,
      error: null,
    },
    {
      file: "D:/v/b.mp4",
      name: "b.mp4",
      sizeBytes: 200 * 1048576,
      duration: 120,
      width: 1920,
      height: 1080,
      fps: 25,
      sheet: "sheets/y.png",
      poster: "posters/y.jpg",
      error: null,
    },
  ];
  const html = renderIndex(entries, "素材库");
  assert.ok(html.includes("素材库"));
  assert.ok(html.includes("&lt;script&gt;.mp4"), "文件名必须转义");
  assert.ok(!html.includes("<script>.mp4"), "未转义的脚本不得出现");
  assert.ok(html.includes('data-orient="portrait"'));
  assert.ok(html.includes('data-orient="landscape"'));
  assert.ok(html.includes('data-dur="short"'));
  assert.ok(html.includes('data-dur="long"'));
  assert.ok(html.includes("sheets/x.png"));
});
