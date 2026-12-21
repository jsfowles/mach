// Draws how something works: boxes in a grid, joined by dotted threads that draw themselves out once.
// Mach keeps this copy up to date, so leave it as it is. reference/draw.md says how to use it.
const COLORS = { gray: '#c8c8c8', orange: '#e07a5f', cyan: '#6fd3e0', violet: '#c3a6ff', mint: '#5fd6b0', pink: '#ff8fc0', blue: '#7aa8ff', green: '#5fd68a', red: '#ff7b86' }
const CSS = `
:root{color-scheme:dark}
*{box-sizing:border-box}
body{display:grid;grid-template-rows:auto minmax(0,1fr);gap:20px;height:100vh;margin:0;padding:32px 36px;overflow:hidden;background:#000;color:#c8c8c8;font:17px/1.45 -apple-system,BlinkMacSystemFont,"SF Pro Text",system-ui,sans-serif}
h1{margin:0;color:#fafafa;font-size:28px;font-weight:600;line-height:1.25;letter-spacing:-.01em;text-wrap:balance}
header p{max-width:64ch;margin:6px 0 0;font-size:19px}
main{position:relative;display:grid;place-self:center;width:max-content;gap:60px 100px}
main>svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none}
.box{position:relative;align-self:center;min-width:170px;max-width:270px;padding:15px 20px;background:#0c0c0d;border:1px solid #2e2e2e;border-left:4px solid var(--c)}
.box b{display:block;color:#fafafa;font-size:18px;font-weight:600}
.box span{display:block}
.area{align-self:stretch;margin:-38px -30px -24px;padding:9px 14px;border:1px dashed #4a4a4a;color:var(--c);font-size:15px}
.wire{fill:none;stroke-width:2.4;stroke-linecap:round;stroke-dasharray:0 6}
.out{fill:none;stroke:#fff;stroke-width:12;stroke-dasharray:1}
.word{fill:#fafafa;stroke:#000;stroke-width:9;stroke-linejoin:round;paint-order:stroke;font-size:15px;text-anchor:middle;dominant-baseline:middle}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
@media (prefers-reduced-motion:no-preference){
.box,.word,.tip{animation:show .3s calc(var(--i)*.18s) backwards}
.out{animation:draw .6s calc(var(--i)*.18s + .15s) cubic-bezier(.2,.8,.2,1) backwards}
}
.still *{animation:none!important}
@keyframes show{from{opacity:0}}
@keyframes draw{from{stroke-dashoffset:1}}`

const SVG = 'http://www.w3.org/2000/svg'
const make = (tag, attrs = {}, text) => {
  const node = tag === 'svg' || attrs.svg ? document.createElementNS(SVG, tag) : document.createElement(tag)
  for (const [name, value] of Object.entries(attrs)) if (name !== 'svg') node.setAttribute(name, value)
  if (text != null) node.textContent = text
  return node
}
const colorOf = (name = 'gray') => {
  if (!COLORS[name]) throw new Error(`No color "${name}". Use ${Object.keys(COLORS).join(', ')}.`)
  return COLORS[name]
}

const SIDES = { right: [1, 0], left: [-1, 0], bottom: [0, 1], top: [0, -1] }
// The sides a wire leaves and enters by. Boxes in one row or column with another between them are joined around it.
const sidesOf = (from, to, all) => {
  const [dx, dy] = [to.at[0] - from.at[0], to.at[1] - from.at[1]]
  const between = all.some(({ at }) => (dy === 0 && at[1] === from.at[1] && (at[0] - from.at[0]) * (at[0] - to.at[0]) < 0) || (dx === 0 && at[0] === from.at[0] && (at[1] - from.at[1]) * (at[1] - to.at[1]) < 0))
  if (between) return dy === 0 ? ['bottom', 'bottom'] : ['right', 'right']
  if (dx === 0) return dy > 0 ? ['bottom', 'top'] : ['top', 'bottom']
  return dx > 0 ? ['right', 'left'] : ['left', 'right']
}

// title: what this explains. say: the answer in one plain sentence.
// boxes: { id: { at: [column, row], name, say, color } }, counted from 1.
// wires: [[from, to, word, color]]. word and color may be left out. A wire takes the color of the box it comes from.
// areas: [{ name, holds: [ids], color }], a dashed line around boxes that belong together.
const draw = ({ title, say, boxes, wires = [], areas = [] }) => {
  document.title = title
  document.documentElement.lang ||= 'en'
  document.head.append(make('style', {}, CSS))
  const header = make('header')
  header.append(make('h1', {}, title))
  if (say) header.append(make('p', {}, say))
  const main = make('main')
  const all = Object.entries(boxes).map(([id, box], i) => ({ ...box, id, i }))
  const by = new Map(all.map((box) => [box.id, box]))
  const find = (id) => by.get(id) ?? (() => { throw new Error(`No box "${id}".`) })()
  const spots = new Set(all.map(({ at }) => String(at)))
  if (spots.size < all.length) throw new Error('Two boxes are in the same place.')

  for (const { name, holds, color } of areas) {
    const at = holds.map((id) => find(id).at)
    const span = (k) => `${Math.min(...at.map((p) => p[k]))}/${Math.max(...at.map((p) => p[k])) + 1}`
    main.append(make('div', { class: 'area', style: `--c:${colorOf(color)};grid-column:${span(0)};grid-row:${span(1)}` }, name))
  }
  for (const box of all) {
    box.el = make('div', { class: 'box', style: `--i:${box.i};--c:${colorOf(box.color)};grid-column:${box.at[0]};grid-row:${box.at[1]}` })
    box.el.append(make('b', {}, box.name))
    if (box.say) box.el.append(make('span', {}, box.say))
    main.append(box.el)
  }
  const lines = wires.map(([from, to, word, color], i) => {
    const [a, b] = [find(from), find(to)]
    const [out, into] = sidesOf(a, b, all)
    return { a, b, out, into, word, color: colorOf(color ?? a.color), i }
  })
  const svg = make('svg', { 'aria-hidden': 'true' })
  const told = make('ul', { class: 'sr' })
  for (const { a, b, word } of lines) told.append(make('li', {}, `${a.name} to ${b.name}${word ? `: ${word}` : ''}`))
  main.append(svg, told)
  document.body.append(header, main)

  // Wires that share a side of a box spread out along it, in the order of where they go.
  const spot = (line, end) => {
    const [me, side] = end === 'a' ? [line.a, line.out] : [line.b, line.into]
    const k = SIDES[side][0] ? 1 : 0
    const same = lines.flatMap((l) => [l.a === me && l.out === side && { l, end: 'a', to: l.b }, l.b === me && l.into === side && { l, end: 'b', to: l.a }]).filter(Boolean)
    same.sort((p, q) => p.to.at[k] - q.to.at[k] || p.l.i - q.l.i)
    const part = (same.findIndex((s) => s.l === line && s.end === end) + 1) / (same.length + 1)
    const { offsetLeft: x, offsetTop: y, offsetWidth: w, offsetHeight: h } = me.el
    const [dx, dy] = SIDES[side]
    return dx ? [x + (dx > 0 ? w : 0) + dx * 9, y + h * part] : [x + w * part, y + (dy > 0 ? h : 0) + dy * 9]
  }
  // The drawing grows or shrinks to fill the page.
  const fit = () => {
    const page = getComputedStyle(document.body)
    const wide = innerWidth - parseFloat(page.paddingLeft) * 2
    const tall = innerHeight - header.offsetHeight - parseFloat(page.paddingTop) * 2 - parseFloat(page.rowGap)
    main.style.scale = Math.min(1.5, wide / main.offsetWidth, tall / main.offsetHeight)
  }
  let size = ''
  const paint = () => {
    fit()
    const now = `${main.offsetWidth} ${main.offsetHeight}`
    if (now === size) return
    // It draws itself out once. After that it only moves to its new place.
    if (size) main.classList.add('still')
    size = now
    svg.replaceChildren()
    for (const line of lines) {
      const [p, q] = [spot(line, 'a'), spot(line, 'b')]
      const [m, n] = [SIDES[line.out], SIDES[line.into]]
      const far = line.out === line.into ? 70 : Math.max(26, Math.hypot(q[0] - p[0], q[1] - p[1]) * 0.42)
      const [c, d] = [p.map((v, k) => v + m[k] * far), q.map((v, k) => v + n[k] * far)]
      const path = `M${p}C${c} ${d} ${q}`
      const g = make('g', { svg: 1, style: `--i:${line.a.i + 1}` })
      const mask = make('mask', { svg: 1, id: `m${line.i}`, maskUnits: 'userSpaceOnUse', x: -200, y: -200, width: main.offsetWidth + 400, height: main.offsetHeight + 400 })
      mask.append(make('path', { svg: 1, class: 'out', d: path, pathLength: 1 }))
      // The tip points into the box.
      const [x, y] = [q[0] - n[0] * 5, q[1] - n[1] * 5]
      const [bx, by2] = [x + n[0] * 9, y + n[1] * 9]
      const tip = `M${x} ${y}L${bx + n[1] * 5} ${by2 + n[0] * 5}L${bx - n[1] * 5} ${by2 - n[0] * 5}Z`
      g.append(mask, make('path', { svg: 1, class: 'wire', d: path, stroke: line.color, mask: `url(#m${line.i})` }), make('path', { svg: 1, class: 'tip', d: tip, fill: line.color }))
      svg.append(g)
    }
    // Words go on last, so no thread runs over one.
    for (const line of lines) {
      if (!line.word) continue
      const [p, q] = [spot(line, 'a'), spot(line, 'b')]
      const bow = line.out === line.into ? 70 * 0.75 : 0
      const mid = [0, 1].map((k) => (p[k] + q[k]) / 2 + SIDES[line.out][k] * bow)
      svg.append(make('text', { svg: 1, class: 'word', x: mid[0], y: mid[1], style: `--i:${line.a.i + 2}` }, line.word))
    }
  }
  paint()
  new ResizeObserver(paint).observe(main)
  addEventListener('resize', fit)
}
