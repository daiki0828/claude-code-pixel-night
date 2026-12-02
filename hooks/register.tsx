import type { Register, ThemeSetArgs } from 'claude-code'

import { makeColors } from './make-colors.js'

// 雨の夜、山あいの田んぼ沿いにぽつんと光るバス待合小屋のドット絵。1単位 = 1ドット
const W = 640
const H = 360
const SCENE_NAME = 'pixel-night'

// 画面の横 約4〜7割（ドット 256〜448）は会話の列に隠れる。見せたい物は左右に置く
const PADDY_TOP = 212 // 田んぼの奥の端（山の裾）
const ROAD_Y = 262 // 道路の始まり
const CURB_Y = 300 // 縁石（バス停の足元）

const makeRandom = (seed: number) => {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  }
}

const px = (x: number, y: number, w = 1, h = 1) => `M${x} ${y}h${w}v${h}h-${w}Z`
const path = (d: string, fill: string, extra = '') => (d === '' ? '' : `<path d="${d}" fill="${fill}"${extra}/>`)
const soft = ' shape-rendering="auto"'

// ドットの楕円（行ごとの横線で埋める）
const pixelEllipse = (cx: number, cy: number, rx: number, ry: number): string => {
  let d = ''
  for (let dy = -ry; dy <= ry; dy += 1) {
    const half = Math.floor(rx * Math.sqrt(1 - (dy / (ry + 0.5)) ** 2))
    d += px(Math.round(cx) - half, Math.round(cy) + dy, half * 2 + 1, 1)
  }
  return d
}

// ドットの光: 大きさ違いの楕円を薄く重ね、中心ほど明るい段々のにじみにする
const pixelGlow = (cx: number, cy: number, rx: number, ry: number, color: string, rings: number, alpha: number): string =>
  Array.from({ length: rings }, (_, i) => {
    const k = (rings - i) / rings
    return path(pixelEllipse(cx, cy, Math.round(rx * k), Math.max(1, Math.round(ry * k))), color, ` opacity="${alpha}"`)
  }).join('')

// ドットの光の円錐: 上の幅から下の幅へ、1 行ずつ広がる台形
const pixelCone = (top: number, bottom: number, xTop: readonly [number, number], xBottom: readonly [number, number]): string => {
  let d = ''
  for (let y = top; y < bottom; y += 1) {
    const t = (y - top) / (bottom - top)
    const l = Math.round(xTop[0] + (xBottom[0] - xTop[0]) * t)
    const r = Math.round(xTop[1] + (xBottom[1] - xTop[1]) * t)
    d += px(l, y, r - l, 1)
  }
  return d
}

// ---- 空: ほぼ黒に近い青緑の曇天 ----
const SKY = ['#0a0e12', '#0d1216', '#10161b', '#131a20', '#161e25', '#1a232a', '#1d272e', '#202b32'] as const
const SKY_BAND_H = 22

const buildSky = (): string =>
  SKY.map((c, i) => {
    const y = i * SKY_BAND_H
    const h = i === SKY.length - 1 ? ROAD_Y - y : SKY_BAND_H
    const band = `<rect x="0" y="${y}" width="${W}" height="${h}" fill="${c}"/>`
    return i < SKY.length - 1
      ? band + `<rect x="0" y="${y + SKY_BAND_H - 2}" width="${W}" height="2" fill="url(#dither${i})"/>`
      : band
  }).join('')

const buildDither = (): string =>
  SKY.slice(1)
    .map(
      (c, i) =>
        `<pattern id="dither${i}" width="2" height="2" patternUnits="userSpaceOnUse">` +
        `<rect width="1" height="1" fill="${c}"/><rect x="1" y="1" width="1" height="1" fill="${c}"/></pattern>`,
    )
    .join('')

// ---- 雲: 円を重ねた塊をドットに起こし、上の縁をわずかに明るく ----
const cloudMass = (seed: number, x0: number, y0: number, w: number, h: number, body: string, light: string): string => {
  const rand = makeRandom(seed)
  const blobs = Array.from({ length: 10 }, () => ({
    cx: x0 + w * (0.08 + rand() * 0.84),
    cy: y0 + h * (0.4 + rand() * 0.4),
    r: h * (0.25 + rand() * 0.35),
  }))
  const inside = (x: number, y: number) =>
    y < y0 + h && blobs.some(b => (x - b.cx) ** 2 + ((y - b.cy) * 1.6) ** 2 < b.r * b.r)
  const bodyRuns: string[] = []
  const lightRuns: string[] = []
  for (let y = y0; y < y0 + h; y += 1) {
    let start = -1
    let isLight = false
    for (let x = x0; x <= x0 + w; x += 1) {
      const on = x < x0 + w && inside(x, y)
      const light = on && !inside(x, y - 2)
      if (start >= 0 && (!on || light !== isLight)) {
        ;(isLight ? lightRuns : bodyRuns).push(px(start, y, x - start, 1))
        start = -1
      }
      if (on && start < 0) {
        start = x
        isLight = light
      }
    }
  }
  return path(bodyRuns.join(''), body) + path(lightRuns.join(''), light)
}

const buildClouds = (): string =>
  `<g class="cloudA">${cloudMass(3, 20, 10, 220, 40, '#151c22', '#1c252c')}${cloudMass(8, 420, 4, 230, 44, '#151c22', '#1c252c')}</g>` +
  `<g class="cloudB">${cloudMass(14, 120, 60, 200, 36, '#192127', '#212b32')}${cloudMass(22, 470, 70, 180, 34, '#192127', '#212b32')}</g>`


// 列ごとの上端から、階段状のシルエットを 1 本のパスで作る
const skyline = (tops: readonly number[], bottom: number): string =>
  `M0 ${bottom}` + tops.map((t, x) => `V${t}H${x + 1}`).join('') + `V${bottom}Z`

// ---- 山並み: 遠い山と、杉林におおわれた手前の丘 ----
const farRidge = (x: number) => Math.round(122 + 16 * Math.sin(x / 95 + 1.2) + 8 * Math.sin(x / 38) + 3 * Math.sin(x / 11))
const nearRidge = (x: number) => Math.round(176 + 12 * Math.sin(x / 70 + 3.1) + 5 * Math.sin(x / 27 + 0.4))

const cedarTops = (): number[] => {
  const rand = makeRandom(57)
  const trees: { cx: number; ty: number }[] = []
  for (let cx = -6; cx < W + 6; cx += 4 + Math.floor(rand() * 6)) {
    trees.push({ cx, ty: nearRidge(cx) - 8 - Math.floor(rand() * 16) })
  }
  return Array.from({ length: W }, (_, x) =>
    trees.reduce((top, t) => {
      const d = Math.abs(x - t.cx)
      // 杉らしく尖った円錐。3 段ごとに枝の段差を付ける
      const y = t.ty + Math.floor(d * 2.3) + (d > 0 && d % 3 === 0 ? 2 : 0)
      return Math.min(top, y)
    }, nearRidge(x)),
  )
}

// 遠くの集落の灯り（右寄り）
const VILLAGE_LIGHTS = [536, 548, 590, 604] as const

const buildHills = (): string => {
  const far = Array.from({ length: W }, (_, x) => farRidge(x))
  const lights = VILLAGE_LIGHTS.map((x, i) => px(x, nearRidge(x) - 14 - (i % 2) * 3, 1, 1)).join('')
  return (
    path(skyline(far, PADDY_TOP), '#121a1f') +
    `<rect x="0" y="120" width="${W}" height="${PADDY_TOP - 120}" fill="url(#valleyMist)"/>` +
    path(lights, '#d8a868', ' opacity="0.7"') +
    path(skyline(cedarTops(), PADDY_TOP + 2), '#0a0f12')
  )
}

// ---- 田んぼ: 水を張った田に空が映り、畦が奥へ伸びる ----
const PADDY_BOTTOM = ROAD_Y - 6
const levee = (xFar: number): string => {
  // 奥の端から手前へ、画面中央から広がるように斜めに伸びる畦
  let d = ''
  for (let y = PADDY_TOP; y < PADDY_BOTTOM; y += 1) {
    const t = (y - PADDY_TOP) / (PADDY_BOTTOM - PADDY_TOP)
    d += px(Math.round(xFar + (xFar - W / 2) * t * 0.9), y, 2, 1)
  }
  return d
}

const buildPaddies = (): string => {
  const rows = [PADDY_TOP + 8, PADDY_TOP + 19, PADDY_TOP + 33].map((y, i) => px(0, y, W, 1 + i)).join('')
  const diagonals = [40, 150, 470, 590].map(levee).join('')
  // 手前の土手の草（ギザギザの上端）
  const rand = makeRandom(77)
  let bank = `M0 ${ROAD_Y}`
  for (let x = 0; x <= W; x += 2) {
    bank += `V${PADDY_BOTTOM - Math.floor(rand() * 6)}H${x + 2}`
  }
  bank += `V${ROAD_Y}Z`
  return (
    path(px(0, PADDY_TOP, W, PADDY_BOTTOM - PADDY_TOP), '#1d2830') +
    `<rect x="0" y="${PADDY_TOP}" width="${W}" height="${PADDY_BOTTOM - PADDY_TOP}" fill="url(#seedlings)"/>` +
    path(px(0, PADDY_TOP, W, 2) + rows + diagonals, '#0c1215') +
    path(bank, '#0a0f11')
  )
}

// ---- 左奥: 瓦屋根の農家、障子の窓に灯り ----
const HOUSE = { x: 26, w: 64 }
const WINDOW = { x: HOUSE.x + 36, y: PADDY_TOP - 14, w: 13, h: 8 }

const buildFarmhouse = (): string => {
  const { x, w } = HOUSE
  const base = PADDY_TOP + 1
  const wallTop = base - 20
  // 寄棟の屋根を下から 1 段ずつ狭めて積む
  let roof = ''
  let tiles = ''
  for (let i = 0; i < 13; i += 1) {
    const inset = Math.floor(i * 1.6) - 6
    const row = px(x + inset, wallTop - i, w - inset * 2, 1)
    if (i % 3 === 1) {
      tiles += row // 瓦の段
    } else {
      roof += row
    }
  }
  const ridgeInset = Math.floor(13 * 1.6) - 6
  const ridge = px(x + ridgeInset - 2, wallTop - 14, w - ridgeInset * 2 + 4, 2)
  const shoji =
    px(WINDOW.x + 4, WINDOW.y, 1, WINDOW.h) + px(WINDOW.x + 8, WINDOW.y, 1, WINDOW.h) + px(WINDOW.x, WINDOW.y + 4, WINDOW.w, 1)
  // 田の水面に落ちる窓の映り込み
  const rr = makeRandom(212)
  let reflection = ''
  for (let y = PADDY_TOP + 3; y < PADDY_TOP + 30; y += 2) {
    reflection += px(WINDOW.x + Math.floor(rr() * 4), y, 4 + Math.floor(rr() * 6), 1)
  }
  return (
    path(px(x, wallTop, w, base - wallTop), '#161d22') +
    path(roof, '#1c252c') +
    path(tiles, '#131a1f') +
    path(ridge, '#26313a') + // 棟
    path(px(x - 6, wallTop, w + 12, 1), '#28333b') + // 軒先
    path(px(x + 4, wallTop + 4, 9, base - wallTop - 4), '#0b1013') + // 戸口
    path(px(WINDOW.x, WINDOW.y, WINDOW.w, WINDOW.h), '#e3b368') +
    path(shoji, '#8c6534') +
    pixelGlow(WINDOW.x + 6, WINDOW.y + 4, 26, 14, '#e8b76a', 3, 0.05) + // 窓からにじむ灯り（家の手前に重ねる）
    path(reflection, '#e3b368', ' opacity="0.22" class="shimmer"')
  )
}

// ---- 左手前: 枝を広げる木のシルエット ----
const buildTree = (): string => {
  const rand = makeRandom(91)
  let d = ''
  let fruit = ''
  const branch = (x: number, y: number, angle: number, len: number, width: number, depth: number) => {
    const steps = Math.max(2, Math.floor(len))
    let cx = x
    let cy = y
    for (let i = 0; i < steps; i += 1) {
      cx += Math.cos(angle)
      cy -= Math.sin(angle)
      d += px(Math.round(cx), Math.round(cy), width, width)
    }
    if (depth > 0) {
      const spread = 0.35 + rand() * 0.35
      branch(cx, cy, angle + spread, len * (0.62 + rand() * 0.12), Math.max(1, width - 1), depth - 1)
      branch(cx, cy, angle - spread * 0.8, len * (0.62 + rand() * 0.12), Math.max(1, width - 1), depth - 1)
    } else if (rand() < 0.3) {
      // 取り残された柿の実
      fruit += px(Math.round(cx), Math.round(cy) + 1, 2, 2)
    }
  }
  branch(112, ROAD_Y - 2, Math.PI / 2 - 0.1, 62, 4, 6)
  return path(d, '#070a0c') + path(fruit, '#9a5a28')
}

// ---- 2次ベジェの電線を 1px のドットで描く（x ごとに y を求め、段差は縦に埋める） ----
type Pt = readonly [number, number]
const pixelWire = ([x0, y0]: Pt, [cx, cy]: Pt, [x1, y1]: Pt): string => {
  const samples = Math.ceil(Math.abs(x1 - x0) * 4)
  const cols = new Map<number, number>()
  for (let i = 0; i <= samples; i++) {
    const t = i / samples
    const u = 1 - t
    const x = Math.round(u * u * x0 + 2 * u * t * cx + t * t * x1)
    const y = Math.round(u * u * y0 + 2 * u * t * cy + t * t * y1)
    if (!cols.has(x)) cols.set(x, y)
  }
  const points = [...cols.entries()].sort((a, b) => a[0] - b[0])
  const segs = points.map(([x, y], i) => {
    const prev = points[i - 1]?.[1] ?? y
    const top = Math.min(y, prev < y ? prev + 1 : prev)
    const bottom = Math.max(y, prev > y ? prev - 1 : prev)
    return { x, top, h: bottom - top + 1 }
  })
  // 同じ高さで横に続く 1px の区間は 1 本の長方形にまとめる（SVG を小さく保つ）
  const runs = segs.reduce<{ x: number; top: number; h: number; w: number }[]>((acc, s) => {
    const last = acc[acc.length - 1]
    const joins = last !== undefined && last.h === 1 && s.h === 1 && last.top === s.top && last.x + last.w === s.x
    return joins ? [...acc.slice(0, -1), { ...last, w: last.w + 1 }] : [...acc, { ...s, w: 1 }]
  }, [])
  return runs.map(r => px(r.x, r.top, r.w, r.h)).join('')
}

// ---- 電柱（腕木・碍子・変圧器つき）と、そこから伸びる街灯・電線 ----
const POLE = { x: 196, top: 58 }
const LAMP = { x: POLE.x - 14, y: 150 }
const ARM_A = 74 // 上の腕木
const ARM_B = 90 // 下の腕木

const buildPoleAndWires = (): string => {
  const { x, top } = POLE
  const insulators = [-14, -6, 10, 18].map(o => px(x + o, ARM_A - 3, 2, 3)).join('') +
    [-10, 14].map(o => px(x + o, ARM_B - 3, 2, 3)).join('')
  const steps = Array.from({ length: 10 }, (_, i) => px(i % 2 === 0 ? x - 2 : x + 4, top + 70 + i * 12, 2, 1)).join('')
  return (
    // 電柱本体と腕木
    path(px(x, top, 4, CURB_Y - top) + px(x - 16, ARM_A, 38, 3) + px(x - 12, ARM_B, 30, 3) + px(x + 1, top - 3, 2, 3), '#1e272c') +
    path(px(x + 3, top, 1, CURB_Y - top), '#2c373d') + // 片側の明るい縁
    path(insulators, '#8a9aa0') +
    path(steps, '#2c373d') + // 足場ボルト
    path(px(x + 5, 104, 9, 14) + px(x + 6, 102, 7, 2), '#222b30') + // 変圧器
    // 電柱から伸びる街灯
    path(px(LAMP.x, LAMP.y - 2, 15, 2) + px(LAMP.x + 13, LAMP.y - 6, 2, 6), '#1e272c') +
    path(px(LAMP.x - 1, LAMP.y, 7, 2), '#f2fbff') +
    pixelGlow(LAMP.x + 2, LAMP.y + 2, 30, 30, '#d6eef8', 5, 0.05) +
    pixelGlow(LAMP.x + 2, LAMP.y + 2, 9, 7, '#d6eef8', 2, 0.1) +
    path(pixelCone(LAMP.y + 3, CURB_Y, [LAMP.x - 1, LAMP.x + 6], [LAMP.x - 34, LAMP.x + 36]), '#cfe8f5', ' opacity="0.035"') +
    path(pixelCone(LAMP.y + 3, CURB_Y, [LAMP.x, LAMP.x + 5], [LAMP.x - 18, LAMP.x + 20]), '#cfe8f5', ' opacity="0.03"') +
    // 腕木の碍子から左右へたわむ電線
    path(
      pixelWire([0, 60], [100, 92], [x - 13, ARM_A - 3]) +
      pixelWire([0, 78], [110, 106], [x - 9, ARM_B - 3]) +
      pixelWire([x + 11, ARM_A - 3], [420, 140], [W, 100]) +
      pixelWire([x + 19, ARM_A - 3], [430, 122], [W, 78]) +
      pixelWire([x + 15, ARM_B - 3], [440, 160], [W, 126]),
      '#06090b',
    )
  )
}

// ---- 道路・縁石・手前の濡れた地面 ----
const buildGround = (): string => {
  // 田舎道: センターラインはなく、端にかすれた白線だけ
  const rand = makeRandom(31)
  let edge = ''
  for (let x = 0; x < W; x += 4 + Math.floor(rand() * 10)) {
    edge += px(x, CURB_Y - 4, 3 + Math.floor(rand() * 12), 1)
  }
  return (
    path(px(0, ROAD_Y, W, CURB_Y - ROAD_Y), '#0c1114') +
    path(edge, '#1f282d') +
    path(px(0, CURB_Y, W, 2), '#1b2428') +
    path(px(0, CURB_Y + 2, W, H - CURB_Y - 2), '#0a0e11') +
    `<rect x="0" y="${CURB_Y + 2}" width="${W}" height="${H - CURB_Y - 2}" fill="url(#gravel)"/>`
  )
}

// ---- 右: 蛍光灯に照らされたバス停 ----
const SHELTER = { x: 488, w: 100, h: 74 }
const SHELTER_TOP = CURB_Y + 14 - SHELTER.h
const TUBE = { x: SHELTER.x + Math.floor(SHELTER.w / 2) - 12, y: SHELTER_TOP + 6, w: 24 } // むき出しの蛍光灯
const SIGN_X = 466

const buildShelter = (): string => {
  const { x, w, h } = SHELTER
  const base = CURB_Y + 14
  const top = base - h
  // 背板: 横張りの板壁。蛍光灯に照らされて明るい
  const wallH = h - 22
  const planks = Array.from({ length: Math.floor(wallH / 4) }, (_, i) => px(x + 3, top + 8 + i * 4, w - 6, 1)).join('') +
    [x + 34, x + 67].map(sx => px(sx, top + 5, 1, wallH)).join('')
  // トタン屋根: 波の筋と錆
  const tinRibs = Array.from({ length: Math.floor((w + 12) / 3) }, (_, i) => px(x - 6 + i * 3, top - 2, 1, 5)).join('')
  const rust = makeRandom(88)
  const rustSpots = Array.from({ length: 14 }, () => px(x - 6 + Math.floor(rust() * (w + 12)), top - 2 + Math.floor(rust() * 5), 1 + Math.floor(rust() * 3), 1)).join('')
  const timetable = px(x + 10, top + 14, 16, 20)
  const timetableLines = Array.from({ length: 5 }, (_, i) => px(x + 12, top + 17 + i * 3, 12, 1)).join('')
  const spill =
    pixelGlow(x + w / 2, base + 4, Math.round(w * 0.95), 22, '#dff5cc', 4, 0.045) +
    pixelGlow(x + w / 2, top + h / 2, Math.round(w * 0.85), Math.round(h * 0.9), '#dff5cc', 4, 0.03)
  // 縁石から下の濡れた地面に落ちる縦の映り込み
  const rr = makeRandom(404)
  let reflection = ''
  for (let rx = x + 1; rx < x + w - 1; rx += 1 + Math.floor(rr() * 3)) {
    // 長さも途切れ方もばらばらな縦の映り込み
    const len = 4 + Math.floor(rr() * 22)
    const gap = Math.floor(rr() * 4)
    reflection += px(rx, base + 2 + gap, 1, len)
  }
  const lamp = TUBE
  return (
    spill +
    path(px(x + 3, top + 3, w - 6, wallH + 2), '#8a8068') + // 板壁
    path(planks, '#6e6551') +
    path(timetable, '#e6e4d6') + // 時刻表
    path(timetableLines, '#8f8c80') +
    path(px(x + 46, top + 16, 10, 13), '#d6ccb2') + // 色あせた貼り紙
    path(px(x + 72, top + 15, 9, 12), '#b9806c') +
    path(px(x, top + 2, 3, h - 2) + px(x + w - 3, top + 2, 3, h - 2) + px(x + 3, base - 20, w - 6, 2), '#241d17') + // 柱と腰板の縁
    path(px(x - 6, top - 2, w + 12, 5), '#2e2721') + // トタン屋根
    path(tinRibs, '#423830') +
    path(rustSpots, '#5a3a24') +
    path(px(x - 6, top + 3, w + 12, 1), '#141110') +
    path(px(lamp.x + 4, top + 3, 1, 3) + px(lamp.x + lamp.w - 5, top + 3, 1, 3), '#141110') + // 蛍光灯の吊り具
    path(px(lamp.x, lamp.y, lamp.w, 2), '#f4fff0') + // むき出しの蛍光灯
    path(px(lamp.x - 6, top + 4, lamp.w + 12, 6) + px(lamp.x - 2, top + 5, lamp.w + 4, 4), '#f4fff0', ' opacity="0.14"') +
    path(px(x + 8, base - 14, w - 16, 3), '#4a3e2f') + // 木のベンチ
    path(px(x + 12, base - 11, 2, 11) + px(x + w - 14, base - 11, 2, 11) + px(x + Math.floor(w / 2), base - 11, 2, 11), '#2a231b') +
    path(reflection, '#e6efd0', ' opacity="0.12" class="shimmer"')
  )
}

const buildSign = (): string => {
  const base = CURB_Y + 12
  const disc = (cx: number, cy: number, r: number) => {
    let d = ''
    for (let dy = -r; dy <= r; dy += 1) {
      const half = Math.floor(Math.sqrt(r * r - dy * dy) + 0.3)
      d += px(cx - half, cy + dy, half * 2 + 1, 1)
    }
    return d
  }
  return (
    path(px(SIGN_X, base - 56, 2, 56) + px(SIGN_X - 3, base - 2, 8, 2), '#2b3438') +
    path(disc(SIGN_X + 1, base - 60, 6), '#3a464b') +
    path(px(SIGN_X - 3, base - 61, 9, 2), '#6f8b93')
  )
}

// 街灯の路面への映り込み
const buildLampReflection = (): string => {
  let d = ''
  for (let y = CURB_Y + 4; y < H; y += 2) {
    const wobble = ((y * 13) % 5) - 2
    d += px(LAMP.x - 12 + wobble, y, 3 + ((y * 7) % 3), 1)
  }
  return path(d, '#cfe8f5', ' opacity="0.18" class="shimmer"')
}

// ---- 霧: 木立の足元と路面をゆっくり漂う ----
const buildMist = (): string =>
  `<g class="mistA">` +
  path(pixelEllipse(120, ROAD_Y - 6, 180, 16), '#8aa0a8', ' opacity="0.07"') +
  path(pixelEllipse(520, ROAD_Y - 2, 200, 14), '#8aa0a8', ' opacity="0.06"') +
  `</g><g class="mistB">` +
  path(pixelEllipse(340, CURB_Y + 20, 260, 18), '#7c929b', ' opacity="0.05"') +
  path(pixelEllipse(80, PADDY_TOP + 10, 160, 14), '#7c929b', ' opacity="0.05"') +
  `</g>`

// ---- 雨: 斜めの細い筋のタイルを2層、ゆっくり流す ----
// 1つの場所を雨粒が通るのは1秒に2回未満（点滅とみなされないように）
const RAIN = [
  { id: 'rainNear', tile: 140, tileW: 64, count: 9, len: 12, color: '#a8c0c8', opacity: 0.3, dur: 0.9 },
  { id: 'rainFar', tile: 100, tileW: 48, count: 10, len: 7, color: '#7d949c', opacity: 0.25, dur: 1.0 },
] as const

const buildRainPatterns = (): string =>
  RAIN.map(r => {
    const rand = makeRandom(r.tile)
    let d = ''
    for (let i = 0; i < r.count; i += 1) {
      const x = Math.floor(rand() * r.tileW)
      const y = Math.floor(rand() * r.tile)
      for (let k = 0; k < r.len; k += 1) {
        // 下へ行くほど少し左へ流れる斜めの筋
        d += px((x - Math.floor(k / 4) + r.tileW) % r.tileW, (y + k) % r.tile)
      }
    }
    return `<pattern id="${r.id}" width="${r.tileW}" height="${r.tile}" patternUnits="userSpaceOnUse"><path d="${d}" fill="${r.color}"/></pattern>`
  }).join('')

const buildRain = (): string =>
  RAIN.map(
    r =>
      `<g class="${r.id}" opacity="${r.opacity}"><rect x="-${r.tileW}" y="-${r.tile}" width="${W + r.tileW * 2}" height="${H + r.tile * 2}" fill="url(#${r.id})"/></g>`,
  ).join('')

const rainCss = (): string =>
  RAIN.map(
    r =>
      `.${r.id} { animation: ${r.id} ${r.dur}s steps(${r.tile}) infinite; }\n` +
      `@keyframes ${r.id} { from { transform: translate(0px, 0px); } to { transform: translate(-${Math.round(r.tile / 4)}px, ${r.tile}px); } }`,
  ).join('\n')

// ---- 夜の暗さ: 全体に暗い幕をかけ、灯りの芯だけは幕の上に描き直して明るさを保つ ----
const NIGHT_SHADE = 0.5
const buildNightShade = (): string => {
  const shoji =
    px(WINDOW.x + 4, WINDOW.y, 1, WINDOW.h) + px(WINDOW.x + 8, WINDOW.y, 1, WINDOW.h) + px(WINDOW.x, WINDOW.y + 4, WINDOW.w, 1)
  return (
    `<rect width="${W}" height="${H}" fill="#04070a" opacity="${NIGHT_SHADE}"/>` +
    path(px(LAMP.x - 1, LAMP.y, 7, 2) + px(TUBE.x, TUBE.y, TUBE.w, 2), '#f4fff0') +
    path(px(WINDOW.x, WINDOW.y, WINDOW.w, WINDOW.h), '#d9a85e') +
    path(shoji, '#7a5630')
  )
}

const SCENE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" shape-rendering="crispEdges">
<style>
.cloudA { animation: drift 700s steps(240) infinite alternate; }
.cloudB { animation: drift 480s steps(240) -120s infinite alternate; }
@keyframes drift { from { transform: translateX(-30px); } to { transform: translateX(30px); } }
.mistA { animation: mist 90s steps(80) infinite alternate; }
.mistB { animation: mist 120s steps(80) -40s infinite alternate; }
@keyframes mist { from { transform: translateX(-40px); } to { transform: translateX(40px); } }
.shimmer { animation: shimmer 6s ease-in-out infinite; }
@keyframes shimmer { 0%, 100% { opacity: 0.18; } 50% { opacity: 0.1; } }
${rainCss()}
</style>
<defs>${buildDither()}
<linearGradient id="valleyMist" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5d7178" stop-opacity="0"/><stop offset="1" stop-color="#5d7178" stop-opacity="0.2"/></linearGradient>
<pattern id="seedlings" width="4" height="3" patternUnits="userSpaceOnUse"><rect x="1" y="1" width="1" height="1" fill="#131c1d"/></pattern>
<pattern id="gravel" width="7" height="5" patternUnits="userSpaceOnUse"><rect x="1" y="1" width="1" height="1" fill="#141b1f"/><rect x="5" y="3" width="1" height="1" fill="#11171a"/></pattern>
<radialGradient id="vignette" cx="0.55" cy="0.6" r="0.85"><stop offset="0.3" stop-color="#000000" stop-opacity="0"/><stop offset="1" stop-color="#000000" stop-opacity="0.65"/></radialGradient>
${buildRainPatterns()}
</defs>
${buildSky()}
${buildClouds()}
${buildHills()}
${buildPaddies()}
${buildFarmhouse()}
${buildGround()}
${buildPoleAndWires()}
${buildLampReflection()}
${buildTree()}
${buildSign()}
${buildShelter()}
${buildMist()}
${buildRain()}
${buildNightShade()}
<rect width="${W}" height="${H}" fill="url(#vignette)"${soft}/>
</svg>`

const { theme, problems } = makeColors({
  label: 'Rainy country bus stop',
  only: 'dark',
  roles: { accent: '#8cc4c4', danger: '#e06a6a', success: '#9cc48a', warning: '#d8b27a', pro: '#a9a0d6' },
  dark: {
    gray: {
      anchors: {
        'surface-0': '#0b0f12',
        'surface-1': '#10161a',
        'surface-2': '#141b20',
        'surface-3': '#171f24',
        'text-primary': '#e9eff0',
        'text-secondary': '#c0cbcd',
        'text-muted': '#98a5a8',
      },
    },
  },
})

const LOOK: ThemeSetArgs = {
  colors: theme,
  backdrop: { scene: SCENE_NAME, glass: { blur: 8, tint: '#0b0f12', opacity: 0.6 } },
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const unpainted = problems.find(line => line.startsWith("Desktop won't paint"))
    if (unpainted !== undefined) {
      $.ui.toast(unpainted)
    }
    const set = await $.theme.set(LOOK)
    if (!set.isDrawn) {
      $.ui.status(set.reason)
    }
    return next(e)
  })

  on('ui.render', { component: 'Backdrop' }, ($, e, next) => {
    if (e.surface !== 'desktop' && e.surface !== 'mobile') {
      return next(e)
    }
    const { Svg } = $.ui.resolve(e)
    return <Svg source={SCENE} alt="雨の夜、山あいの田んぼ沿いで蛍光灯に照らされた木造のバス待合小屋のドット絵" isInteractive />
  })
}
