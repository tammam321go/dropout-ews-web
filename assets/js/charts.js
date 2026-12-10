/* Small dependency-free SVG chart library: vertical bars, horizontal (diverging) bars and lines.
 * Every chart is redrawn on window resize so it stays sharp at any width. */
(function (root) {
  "use strict";
  const NS = "http://www.w3.org/2000/svg";
  const registry = new Set();

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function niceMax(v) {
    if (v <= 0) return 1;
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    const n = v / p;
    const m = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
    return m * p;
  }
  function ticks(min, max, count) {
    const step = niceMax((max - min) / count);
    const out = [];
    for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) out.push(+v.toFixed(10));
    return out;
  }
  const fmt = (v) => (Math.abs(v) >= 100 ? v.toFixed(0) : +v.toFixed(2)).toString();

  function mount(el, draw) {
    const render = () => {
      const w = Math.max(280, el.clientWidth || 600);
      el.innerHTML = draw(w);
    };
    render();
    registry.add({ el, render });
  }

  let t;
  if (typeof window !== "undefined") {
    window.addEventListener("resize", () => {
      clearTimeout(t);
      t = setTimeout(() => registry.forEach((c) => (document.body.contains(c.el) ? c.render() : registry.delete(c))), 120);
    });
  }

  /* Vertical bar chart. data: [{label, value, tip, color}] */
  function bar(el, o) {
    mount(el, (W) => {
      const H = o.height || 280, m = { t: o.title ? 30 : 12, r: 12, b: o.xLabel ? 52 : 34, l: 48 };
      const iw = W - m.l - m.r, ih = H - m.t - m.b;
      const vmax = niceMax(Math.max(...o.data.map((d) => d.value), o.ref || 0) * 1.08);
      const yt = ticks(0, vmax, 5);
      const bw = iw / o.data.length;
      let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.title || "bar chart")}">`;
      if (o.title) s += `<text class="title" x="0" y="16">${esc(o.title)}</text>`;
      s += `<g class="grid">${yt.map((v) => `<line x1="${m.l}" x2="${W - m.r}" y1="${m.t + ih - (v / vmax) * ih}" y2="${m.t + ih - (v / vmax) * ih}"/>`).join("")}</g>`;
      s += yt.map((v) => `<text x="${m.l - 8}" y="${m.t + ih - (v / vmax) * ih + 4}" text-anchor="end">${fmt(v)}</text>`).join("");
      o.data.forEach((d, i) => {
        const h = (d.value / vmax) * ih, x = m.l + i * bw + bw * 0.16, w = bw * 0.68;
        s += `<rect x="${x}" y="${m.t + ih - h}" width="${w}" height="${Math.max(h, 0.5)}" rx="2" fill="${d.color || o.color || "#1d4f86"}" data-tip="${esc(d.tip || `${d.label}: ${d.value}`)}"/>`;
        s += `<text x="${x + w / 2}" y="${m.t + ih + 16}" text-anchor="middle">${esc(d.label)}</text>`;
      });
      if (o.ref !== undefined) {
        const y = m.t + ih - (o.ref / vmax) * ih;
        s += `<line x1="${m.l}" x2="${W - m.r}" y1="${y}" y2="${y}" stroke="#101828" stroke-dasharray="5 4" stroke-width="1.2"/>`;
        s += `<text x="${W - m.r}" y="${y - 6}" text-anchor="end" style="fill:#101828">${esc(o.refLabel || "")}</text>`;
      }
      s += `<line class="axis" x1="${m.l}" x2="${W - m.r}" y1="${m.t + ih}" y2="${m.t + ih}" stroke="#d0d5dd"/>`;
      if (o.xLabel) s += `<text x="${m.l + iw / 2}" y="${H - 8}" text-anchor="middle">${esc(o.xLabel)}</text>`;
      if (o.yLabel) s += `<text transform="translate(12 ${m.t + ih / 2}) rotate(-90)" text-anchor="middle">${esc(o.yLabel)}</text>`;
      return s + "</svg>";
    });
  }

  /* Horizontal bar chart; supports negative values (diverging). data: [{label, value, color, tip}] */
  function hbar(el, o) {
    mount(el, (W) => {
      const rowH = o.rowHeight || 26, labelW = Math.min(o.labelWidth || 250, W * 0.48);
      const m = { t: o.title ? 30 : 6, r: 16, b: o.xLabel ? 44 : 26, l: labelW + 10 };
      const H = m.t + m.b + rowH * o.data.length;
      const iw = W - m.l - m.r;
      const vals = o.data.map((d) => d.value);
      let lo = Math.min(0, ...vals), hi = Math.max(0, ...vals);
      const span = hi - lo || 1; lo -= span * 0.04 * (lo < 0); hi += span * 0.06;
      const X = (v) => m.l + ((v - lo) / (hi - lo)) * iw;
      const xt = ticks(lo, hi, 5);
      let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.title || "bar chart")}">`;
      if (o.title) s += `<text class="title" x="0" y="16">${esc(o.title)}</text>`;
      s += `<g class="grid">${xt.map((v) => `<line x1="${X(v)}" x2="${X(v)}" y1="${m.t}" y2="${H - m.b}"/>`).join("")}</g>`;
      s += xt.map((v) => `<text x="${X(v)}" y="${H - m.b + 16}" text-anchor="middle">${fmt(v)}</text>`).join("");
      o.data.forEach((d, i) => {
        const y = m.t + i * rowH, x0 = X(Math.min(0, d.value)), w = Math.abs(X(d.value) - X(0));
        s += `<text x="${m.l - 10}" y="${y + rowH / 2 + 4}" text-anchor="end" style="fill:#344054">${esc(d.label)}</text>`;
        s += `<rect x="${x0}" y="${y + rowH * 0.18}" width="${Math.max(w, 0.8)}" height="${rowH * 0.64}" rx="2" fill="${d.color || o.color || "#1d4f86"}" data-tip="${esc(d.tip || `${d.label}: ${d.value}`)}"/>`;
      });
      s += `<line x1="${X(0)}" x2="${X(0)}" y1="${m.t}" y2="${H - m.b}" stroke="#98a2b3"/>`;
      if (o.xLabel) s += `<text x="${m.l + iw / 2}" y="${H - 6}" text-anchor="middle">${esc(o.xLabel)}</text>`;
      return s + "</svg>";
    });
  }

  /* Line chart. series: [{name, color, dash, points:[{x, y, tip}]}]; hlines: [{y, label, color}]; mark: {x, y} */
  function line(el, o) {
    mount(el, (W) => {
      const H = o.height || 300, m = { t: 14, r: 16, b: o.xLabel ? 50 : 30, l: 50 };
      const iw = W - m.l - m.r, ih = H - m.t - m.b;
      const xs = o.series[0].points.map((p) => p.x);
      const categorical = o.categorical;
      const xmin = categorical ? 0 : Math.min(...xs), xmax = categorical ? xs.length - 1 : Math.max(...xs);
      const X = (v, i) => m.l + (categorical ? (i / Math.max(1, xs.length - 1)) : (v - xmin) / (xmax - xmin || 1)) * iw;
      const allY = o.series.flatMap((s) => s.points.map((p) => p.y)).concat((o.hlines || []).map((h) => h.y));
      const ymax = o.yMax !== undefined ? o.yMax : niceMax(Math.max(...allY) * 1.08);
      const Y = (v) => m.t + ih - (v / ymax) * ih;
      const yt = ticks(0, ymax, 5);
      let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.title || "line chart")}">`;
      s += `<g class="grid">${yt.map((v) => `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}"/>`).join("")}</g>`;
      s += yt.map((v) => `<text x="${m.l - 8}" y="${Y(v) + 4}" text-anchor="end">${fmt(v)}</text>`).join("");
      const xtick = categorical ? xs.map((v, i) => [v, i]) : ticks(xmin, xmax, 8).map((v) => [v, null]);
      s += xtick.map(([v, i]) => `<text x="${X(v, i)}" y="${m.t + ih + 18}" text-anchor="middle">${esc(o.xFormat ? o.xFormat(v) : v)}</text>`).join("");
      (o.hlines || []).forEach((h) => {
        s += `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(h.y)}" y2="${Y(h.y)}" stroke="${h.color}" stroke-dasharray="6 4" stroke-width="1.4"/>`;
      });
      o.series.forEach((se) => {
        const d = se.points.map((p, i) => `${i ? "L" : "M"}${X(p.x, i)},${Y(p.y)}`).join("");
        s += `<path d="${d}" fill="none" stroke="${se.color}" stroke-width="${se.width || 2.2}" ${se.dash ? `stroke-dasharray="${se.dash}"` : ""}/>`;
        if (se.dots) se.points.forEach((p, i) => (s += `<circle cx="${X(p.x, i)}" cy="${Y(p.y)}" r="3.5" fill="${se.color}" data-tip="${esc(p.tip || `${p.x}: ${p.y}`)}"/>`));
      });
      if (o.mark) {
        const i = xs.indexOf(o.mark.x);
        s += `<circle cx="${X(o.mark.x, i)}" cy="${Y(o.mark.y)}" r="7" fill="#101828" stroke="#fff" stroke-width="2" data-tip="${esc(o.mark.tip || "")}"/>`;
      }
      s += `<line x1="${m.l}" x2="${W - m.r}" y1="${m.t + ih}" y2="${m.t + ih}" stroke="#d0d5dd"/>`;
      if (o.xLabel) s += `<text x="${m.l + iw / 2}" y="${H - 8}" text-anchor="middle">${esc(o.xLabel)}</text>`;
      if (o.yLabel) s += `<text transform="translate(12 ${m.t + ih / 2}) rotate(-90)" text-anchor="middle">${esc(o.yLabel)}</text>`;
      return s + "</svg>";
    });
  }

  function legend(items) {
    return `<div class="legend">${items.map((i) => `<span><i class="${i.dash ? "dash" : ""}" style="${i.dash ? `border-color:${i.color}` : `background:${i.color}`}"></i>${esc(i.label)}</span>`).join("")}</div>`;
  }

  root.Charts = { bar, hbar, line, legend };
})(typeof window !== "undefined" ? window : globalThis);
