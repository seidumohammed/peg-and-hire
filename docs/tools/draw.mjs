// Small drawing helpers shared by every diagram, so they all look alike.
// It also reports overlaps, because a crowded diagram is a wrong diagram.

export const C = {
  ink: '#1D1F1C', quiet: '#5A5D55', line: '#4A4D46', page: '#FFFFFF',
  own: ['#1F5A3C', '#E2F0E6'], data: ['#1F4E85', '#E3ECF7'],
  person: ['#5B3A86', '#EDE6F6'], ext: ['#6B6E66', '#EFEDE7'],
  warn: ['#7A4A00', '#FBEBCF'], bad: ['#A3271F', '#FBE5E2'],
};
const FONT = "'Segoe UI', 'Helvetica Neue', Arial, sans-serif";
const MONO = "Consolas, 'SF Mono', Menlo, monospace";
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const width = (s, size, bold) => s.length * size * (bold ? 0.56 : 0.52);

export class Diagram {
  constructor(id, w, h, title) {
    Object.assign(this, { id, w, h, title, back: [], mid: [], front: [], boxes: [], labels: [], segs: [], warnings: [] });
  }

  text(x, y, s, o = {}) {
    const { size = 13, fill = C.ink, bold, anchor = 'middle', mono, italic } = o;
    this.front.push(`<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="${anchor}"${bold ? ' font-weight="600"' : ''}${italic ? ' font-style="italic"' : ''}${mono ? ` font-family="${MONO}"` : ''}>${esc(s)}</text>`);
  }

  wrap(s, size, max) {
    const out = [];
    let cur = '';
    for (const word of s.split(' ')) {
      const next = cur ? `${cur} ${word}` : word;
      if (cur && width(next, size) > max) { out.push(cur); cur = word; } else cur = next;
    }
    out.push(cur);
    return out;
  }

  box(x, y, w, h, { t, tag, d, k = 'own', dash, round = 8 }) {
    const [stroke, fill] = C[k];
    this.mid.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${round}" fill="${fill}" stroke="${stroke}" stroke-width="1.5"${dash ? ' stroke-dasharray="6 4"' : ''}/>`);
    this.boxes.push({ x, y, w, h, t });
    const lines = [{ s: t, size: 15, bold: true, fill: C.ink, lh: 19 }];
    if (tag) lines.push({ s: tag, size: 11.5, fill: stroke, lh: 17 });
    if (d) for (const s of this.wrap(d, 12.5, w - 24)) lines.push({ s, size: 12.5, fill: C.quiet, lh: 17 });
    const total = lines.reduce((a, l) => a + l.lh, 0);
    if (total > h - 10) this.warnings.push(`text too tall in "${t}" (${total} in ${h})`);
    for (const l of lines) if (width(l.s, l.size, l.bold) > w - 10) this.warnings.push(`text too wide in "${t}": ${l.s}`);
    let cy = y + (h - total) / 2;
    for (const l of lines) { this.text(x + w / 2, cy + l.lh * 0.76, l.s, l); cy += l.lh; }
  }

  boundary(x, y, w, h, label) {
    this.back.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="#FAF8F4" stroke="${C.ext[0]}" stroke-width="1.3" stroke-dasharray="8 5"/>`);
    this.text(x + 16, y + 23, label, { anchor: 'start', size: 13, bold: true, fill: C.quiet });
  }

  // A line through the given points. Label sits on a white plate at (lx, ly).
  arrow(pts, label, o = {}) {
    const { color = C.line, dash, at, start, head = true } = o;
    const mk = color === C.line ? 'a' : 'b';
    this.mark ??= new Map();
    this.mark.set(mk, color);
    this.mid.push(`<polyline points="${pts.map((p) => p.join(',')).join(' ')}" fill="none" stroke="${color}" stroke-width="1.6" stroke-linejoin="round"${dash ? ' stroke-dasharray="6 4"' : ''}${head ? ` marker-end="url(#${this.id}-${mk})"` : ''}${start ? ` marker-start="url(#${this.id}-${mk})"` : ''}/>`);
    for (let i = 1; i < pts.length; i++) this.segs.push([pts[i - 1], pts[i], label]);
    if (label) {
      const [x, y] = at ?? [(pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2];
      this.label(x, y, label, color === C.line ? C.ink : color);
    }
  }

  label(x, y, s, fill = C.ink, plate = '#FFFFFF') {
    const lines = Array.isArray(s) ? s : [s];
    const w = Math.max(...lines.map((l) => width(l, 12))) + 10;
    const h = lines.length * 15 + 4;
    this.front.push(`<rect x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" rx="3" fill="${plate}" fill-opacity="0.94"/>`);
    lines.forEach((l, i) => this.text(x, y - h / 2 + 14 + i * 15, l, { size: 12, fill }));
    this.labels.push({ x: x - w / 2, y: y - h / 2, w, h, t: lines.join(' ') });
  }

  // Entity table for the data model.
  table(x, y, name, rows, k = 'data', w = 210) {
    const [stroke, fill] = C[k];
    const h = 30 + rows.length * 22;
    this.mid.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="#FFFFFF" stroke="${stroke}" stroke-width="1.5"/>`);
    this.mid.push(`<path d="M${x} ${y + 30}V${y + 6}a6 6 0 0 1 6 -6h${w - 12}a6 6 0 0 1 6 6v24z" fill="${fill}" stroke="${stroke}" stroke-width="1.5"/>`);
    this.text(x + 12, y + 20, name, { anchor: 'start', size: 13.5, bold: true, mono: true });
    rows.forEach((r, i) => {
      const [col, mark = ''] = r.split('|');
      const yy = y + 46 + i * 22;
      this.text(x + 12, yy, col, { anchor: 'start', size: 12, mono: true, fill: C.ink });
      if (mark) this.text(x + w - 10, yy, mark, { anchor: 'end', size: 10.5, bold: true, fill: stroke });
    });
    this.boxes.push({ x, y, w, h, t: name });
  }

  // One-to-many link: a bar at the "one" end and a crow's foot at the "many" end.
  link(pts) {
    this.arrow(pts, null, { head: false });
    const dir = (a, b) => [Math.sign(b[0] - a[0]), Math.sign(b[1] - a[1])];
    const [s, s2] = pts;
    const e = pts.at(-1);
    const [dx, dy] = dir(s, s2);
    this.mid.push(`<path d="M${s[0] + dx * 8 - dy * 6} ${s[1] + dy * 8 - dx * 6}L${s[0] + dx * 8 + dy * 6} ${s[1] + dy * 8 + dx * 6}" stroke="${C.line}" stroke-width="1.6"/>`);
    const [ex, ey] = dir(e, pts.at(-2));
    const base = [e[0] + ex * 12, e[1] + ey * 12];
    this.mid.push(`<path d="M${base}L${e[0] + ey * 7} ${e[1] + ex * 7}M${base}L${e[0] - ey * 7} ${e[1] - ex * 7}" stroke="${C.line}" stroke-width="1.6" fill="none"/>`);
  }

  check() {
    const hit = (a, b) => a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1;
    for (const l of this.labels) {
      if (l.x < 0 || l.y < 0 || l.x + l.w > this.w || l.y + l.h > this.h) this.warnings.push(`label outside: ${l.t}`);
      for (const b of this.boxes) if (hit(l, b)) this.warnings.push(`label "${l.t}" covers "${b.t}"`);
      for (const m of this.labels) if (m !== l && l.t < m.t && hit(l, m)) this.warnings.push(`labels overlap: "${l.t}" and "${m.t}"`);
    }
    for (const [p, q, t] of this.segs) {
      const s = { x: Math.min(p[0], q[0]), y: Math.min(p[1], q[1]), w: Math.abs(p[0] - q[0]), h: Math.abs(p[1] - q[1]) };
      for (const b of this.boxes) {
        const inX = s.x < b.x + b.w - 2 && s.x + s.w > b.x + 2;
        const inY = s.y < b.y + b.h - 2 && s.y + s.h > b.y + 2;
        if (inX && inY) this.warnings.push(`line "${t ?? ''}" crosses "${b.t}"`);
      }
    }
    return this.warnings;
  }

  svg() {
    const defs = [...(this.mark ?? [])].map(([k, c]) => `<marker id="${this.id}-${k}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7.5" markerHeight="7.5" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="${c}"/></marker>`).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${this.w} ${this.h}" width="${this.w}" height="${this.h}" role="img" aria-label="${esc(this.title)}" font-family="${FONT}"><title>${esc(this.title)}</title><defs>${defs}</defs><rect width="${this.w}" height="${this.h}" fill="${C.page}"/>${this.back.join('')}${this.mid.join('')}${this.front.join('')}</svg>\n`;
  }
}

// Sequence diagram. Steps: [from, to, text, style], ['note', text], ['group', text].
export function sequence(id, title, actors, steps, gap = 230) {
  const x = (i) => 120 + i * gap;
  const w = x(actors.length - 1) + 120;
  let y = 120;
  const ys = steps.map((s) => { const at = y; y += s[0] === 'note' ? 52 : s[0] === 'group' ? 44 : 46; return at; });
  const d = new Diagram(id, w, y + 20, title);
  actors.forEach(([t, k, tag], i) => {
    d.back.push(`<line x1="${x(i)}" y1="80" x2="${x(i)}" y2="${y}" stroke="#A9ABA3" stroke-width="1.2" stroke-dasharray="4 4"/>`);
    d.box(x(i) - 85, 24, 170, 56, { t, tag, k });
  });
  let n = 0;
  steps.forEach((s, i) => {
    const yy = ys[i];
    if (s[0] === 'note' || s[0] === 'group') {
      const note = s[0] === 'note';
      const [st, fl] = note ? C.warn : C.ext;
      const top = note ? yy - 14 : yy - 16;
      d.mid.push(`<rect x="24" y="${top}" width="${w - 48}" height="${note ? 34 : 26}" rx="5" fill="${fl}" stroke="${st}" stroke-width="1"/>`);
      d.text(w / 2, top + (note ? 22 : 18), s[1], { size: 12.5, fill: st, bold: !note });
      if (width(s[1], 12.5) > w - 60) d.warnings.push(`note too wide: ${s[1]}`);
      return;
    }
    const [a, b, text, style] = s;
    n += 1;
    const color = style === 'bad' ? C.bad[0] : C.line;
    d.arrow([[x(a), yy + 8], [x(b), yy + 8]], null, { dash: style === 'reply', color });
    const mid = (x(a) + x(b)) / 2;
    const full = `${n}. ${text}`;
    if (width(full, 12.5) > Math.abs(x(a) - x(b)) - 12) d.warnings.push(`message too wide: ${full}`);
    d.front.push(`<rect x="${mid - width(full, 12.5) / 2 - 4}" y="${yy - 15}" width="${width(full, 12.5) + 8}" height="17" fill="#FFFFFF" fill-opacity="0.94"/>`);
    d.text(mid, yy - 2, full, { size: 12.5, fill: color === C.line ? C.ink : color });
  });
  d.segs = [];
  return d;
}
