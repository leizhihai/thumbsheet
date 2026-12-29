import type { MediaEntry } from "./core.js";

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function fmtDur(sec: number | null): string {
  if (sec == null) return "?";
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return m > 0 ? `${m}:${String(s).padStart(2, "0")}` : `${sec.toFixed(1)}s`;
}

function fmtSize(bytes: number): string {
  const mb = bytes / 1048576;
  return mb >= 1024 ? `${(mb / 1024).toFixed(2)} GB` : `${mb.toFixed(1)} MB`;
}

function orientOf(e: MediaEntry): "portrait" | "landscape" | "square" | "unknown" {
  if (!e.width || !e.height) return "unknown";
  if (e.width === e.height) return "square";
  return e.width < e.height ? "portrait" : "landscape";
}

/** 可筛选的素材索引页：点击拼图看大图，按方向/时长筛选 */
export function renderIndex(entries: MediaEntry[], title: string): string {
  const generated = new Date().toLocaleString("zh-CN");
  const totalBytes = entries.reduce((n, e) => n + e.sizeBytes, 0);
  const okCount = entries.filter((e) => e.sheet).length;
  const portrait = entries.filter((e) => orientOf(e) === "portrait").length;
  const landscape = entries.filter((e) => orientOf(e) === "landscape").length;

  const cards = entries
    .map((e) => {
      const o = orientOf(e);
      const dur = e.duration ?? 0;
      const durBucket = dur < 15 ? "short" : dur < 60 ? "mid" : "long";
      const img = e.sheet
        ? `<img src="${esc(e.sheet)}" loading="lazy" alt="${esc(e.name)}" data-full="${esc(e.sheet)}">`
        : `<div class="noimg">${e.error ? "抽帧失败" : "无画面"}</div>`;
      return `<article class="card" data-orient="${o}" data-dur="${durBucket}" data-name="${esc(e.name.toLowerCase())}">
  <div class="shot">${img}</div>
  <div class="meta">
    <div class="name" title="${esc(e.file)}">${esc(e.name)}</div>
    <div class="chips">
      <span class="chip">${e.width && e.height ? `${e.width}×${e.height}` : "?"}</span>
      <span class="chip">${fmtDur(e.duration)}</span>
      <span class="chip">${e.fps ? Math.round(e.fps * 10) / 10 + "fps" : "?"}</span>
      <span class="chip">${fmtSize(e.sizeBytes)}</span>
      <span class="chip o-${o}">${o === "portrait" ? "竖屏" : o === "landscape" ? "横屏" : o === "square" ? "方形" : "?"}</span>
    </div>
    ${e.error ? `<div class="err">${esc(e.error)}</div>` : ""}
  </div>
</article>`;
    })
    .join("\n");

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · thumbsheet</title>
<style>
  :root { --ink:#111827; --muted:#6b7280; --line:#e5e7eb; --bg:#0b1020; }
  * { box-sizing:border-box; }
  body { margin:0; font:14px/1.5 -apple-system,"Segoe UI","Microsoft YaHei",sans-serif; color:var(--ink); background:#f8fafc; }
  .wrap { max-width:1280px; margin:0 auto; padding:20px 16px 60px; }
  h1 { font-size:20px; margin:0 0 3px; }
  .sub { color:var(--muted); font-size:12.5px; margin-bottom:14px; }
  .bar { display:flex; flex-wrap:wrap; gap:8px; align-items:center; margin-bottom:16px; position:sticky; top:0; background:#f8fafc; padding:8px 0; z-index:5; }
  .bar input { padding:6px 10px; border:1px solid var(--line); border-radius:8px; font-size:13px; width:200px; }
  .bar button { padding:6px 12px; border:1px solid var(--line); background:#fff; border-radius:8px; font-size:12.5px; cursor:pointer; }
  .bar button.on { background:#111827; color:#fff; border-color:#111827; }
  .count { color:var(--muted); font-size:12.5px; margin-left:auto; }
  .grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(300px,1fr)); gap:14px; }
  .card { background:#fff; border:1px solid var(--line); border-radius:10px; overflow:hidden; }
  .shot { background:var(--bg); aspect-ratio:16/9; display:flex; align-items:center; justify-content:center; cursor:zoom-in; }
  .shot img { width:100%; height:100%; object-fit:contain; display:block; }
  .noimg { color:#6b7280; font-size:12px; }
  .meta { padding:8px 10px 10px; }
  .name { font-size:12.5px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; margin-bottom:5px; }
  .chips { display:flex; flex-wrap:wrap; gap:4px; }
  .chip { font-size:11px; background:#f1f5f9; color:#334155; padding:1px 6px; border-radius:5px; }
  .chip.o-portrait { background:#ecfdf5; color:#047857; }
  .chip.o-landscape { background:#eff6ff; color:#1d4ed8; }
  .chip.o-square { background:#fef3c7; color:#92400e; }
  .err { color:#b91c1c; font-size:11px; margin-top:4px; }
  footer { color:#9ca3af; font-size:11.5px; margin-top:22px; }
  dialog { border:none; padding:0; background:#000; max-width:96vw; max-height:94vh; border-radius:8px; }
  dialog img { display:block; max-width:96vw; max-height:94vh; }
  dialog::backdrop { background:rgba(0,0,0,.82); }
</style>
</head>
<body>
<div class="wrap">
  <h1>🎞️ ${esc(title)}</h1>
  <div class="sub">生成于 ${generated} · ${entries.length} 个视频 · ${fmtSize(totalBytes)} · 竖屏 ${portrait} / 横屏 ${landscape} · 成功抽帧 ${okCount}</div>
  <div class="bar">
    <input id="q" placeholder="按文件名筛选…">
    <button data-f="all" class="on">全部</button>
    <button data-f="portrait">竖屏</button>
    <button data-f="landscape">横屏</button>
    <button data-f="short">短片 &lt;15s</button>
    <button data-f="mid">中片 15–60s</button>
    <button data-f="long">长片 ≥60s</button>
    <span class="count" id="cnt"></span>
  </div>
  <div class="grid" id="grid">
${cards}
  </div>
  <footer>thumbsheet · 点击拼图放大查看 · 抽帧点均匀覆盖全片（避开首尾 5%）</footer>
</div>
<dialog id="dlg"><img id="big" alt=""></dialog>
<script>
(function() {
  var q = document.getElementById("q");
  var cards = Array.prototype.slice.call(document.querySelectorAll(".card"));
  var cnt = document.getElementById("cnt");
  var filter = "all";
  function apply() {
    var s = (q.value || "").toLowerCase();
    var n = 0;
    cards.forEach(function(c) {
      var okName = !s || c.dataset.name.indexOf(s) >= 0;
      var okF = filter === "all" || c.dataset.orient === filter || c.dataset.dur === filter;
      var show = okName && okF;
      c.style.display = show ? "" : "none";
      if (show) n++;
    });
    cnt.textContent = n + " / " + cards.length + " 个";
  }
  q.addEventListener("input", apply);
  document.querySelectorAll(".bar button").forEach(function(b) {
    b.addEventListener("click", function() {
      document.querySelectorAll(".bar button").forEach(function(x) { x.classList.remove("on"); });
      b.classList.add("on");
      filter = b.dataset.f;
      apply();
    });
  });
  apply();
  var dlg = document.getElementById("dlg");
  var big = document.getElementById("big");
  document.getElementById("grid").addEventListener("click", function(e) {
    var img = e.target.closest("img[data-full]");
    if (!img) return;
    big.src = img.dataset.full || img.src;
    if (dlg.showModal) dlg.showModal(); else window.open(big.src);
  });
  dlg.addEventListener("click", function() { dlg.close(); });
})();
</script>
</body>
</html>`;
}
