import { reportError } from './diagnostics.js'

function redraw() {
    try {
        if (typeof graph.refresh === "function") graph.refresh()
    } catch (err) {
        reportError("graph.refresh", err)
    }
}

import ForceGraph from 'force-graph'

const container = document.querySelector(".graph-view")

const NODE_REL_SIZE = 5
const ZOOM_MS = 220
const ZOOM_SPEED = 0.0015
const MIN_ZOOM = 0.1
const MAX_ZOOM = 10
const FLING = 12

const HOVER_SCALE = 0.96
const PRESS_SCALE = 0.93
const SCALE_TAU = 45      // мс, скорость анимации масштаба
const HIT_PADDING = 6     // px, запас вокруг узла для попадания
const CLICK_SLOP = 5      // px, максимальный сдвиг курсора для клика
const FADE_TAU = 70       // мс, скорость появления/исчезновения узлов при фильтрации
const SHOWN_MIN = 0.02    // ниже этой прозрачности узел считается скрытым

let palette = {}
let selectedId = null
let hoveredId = null
let pressedId = null
let clickHandler = () => {}
let hasData = false
let dragSamples = []
let zoomAnim = null
let panning = null
let press = null
let scaleFrame = 0
let scaleLastT = 0
let visibleIds = null     // Set id видимых узлов; null — показывать всё
let hoverHandler = () => {}

const alphaOf = (end) => (end && typeof end === "object" ? (end.uiAlpha ?? 1) : 1)
const isShown = (node) => (node.uiAlpha ?? 1) > SHOWN_MIN
const linkAlpha = (link) => Math.min(alphaOf(link.source), alphaOf(link.target))

// Добавляет прозрачность к цвету вида #rrggbb или rgb(a)(...)
function withAlpha(color, a) {
    if (a >= 0.999 || !color) return color
    if (color.startsWith("#") && color.length === 7) {
        return color + Math.round(a * 255).toString(16).padStart(2, "0")
    }
    const m = color.match(/^rgba?\(([^)]+)\)$/)
    if (m) {
        const p = m[1].split(",").map(part => part.trim())
        const base = p[3] !== undefined ? parseFloat(p[3]) : 1
        return `rgba(${p[0]}, ${p[1]}, ${p[2]}, ${base * a})`
    }
    return color
}

function readPalette() {
    const css = getComputedStyle(document.documentElement)
    const get = (name) => css.getPropertyValue(name).trim()
    return {
        wallet: get("--node-wallet"),
        incoming: get("--node-in"),
        outgoing: get("--node-out"),
        neutral: get("--node-neutral"),
        hub: get("--node-hub"),
        selected: get("--node-selected"),
        link: get("--link-color"),
        label: get("--graph-label")
    }
}

function directionColor(direction) {
    if (direction === "in") return palette.incoming
    if (direction === "out") return palette.outgoing
    return palette.neutral
}

function nodeColor(node) {
    if (node.id === selectedId) return palette.selected
    if (node.type === "wallet") return palette.wallet
    if (node.type === "hub") return palette.hub
    return directionColor(node.direction)
}

const baseRadius = (node) => Math.sqrt(node.val) * NODE_REL_SIZE

function drawNode(node, ctx, globalScale) {
    if (!isShown(node)) return
    const base = baseRadius(node)
    const radius = base * (node.uiScale ?? 1)
    ctx.globalAlpha = node.uiAlpha ?? 1

    ctx.beginPath()
    ctx.arc(node.x, node.y, radius, 0, 2 * Math.PI)
    ctx.fillStyle = nodeColor(node)
    ctx.fill()

    // хаб (биржа/DEX) выделяем контуром, чтобы отличался от обычных кошельков
    if (node.type === "hub") {
        ctx.lineWidth = 2 / globalScale
        ctx.strokeStyle = palette.label
        ctx.stroke()
    }

    ctx.font = `${12 / globalScale}px "Roboto Mono", monospace`
    ctx.textAlign = "center"
    ctx.textBaseline = "top"
    ctx.fillStyle = palette.label
    ctx.fillText(node.label, node.x, node.y + base + 3 / globalScale)
    ctx.globalAlpha = 1
}

function paintPointerArea(node, color, ctx, globalScale) {
    if (!isShown(node)) return
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(node.x, node.y, baseRadius(node) + HIT_PADDING / globalScale, 0, 2 * Math.PI)
    ctx.fill()
}

function animateScales(now) {
    const dt = Math.min(now - scaleLastT, 50)
    scaleLastT = now
    const f = 1 - Math.exp(-dt / SCALE_TAU)
    const fadeF = 1 - Math.exp(-dt / FADE_TAU)
    let moving = false

    for (const node of graph.graphData().nodes) {
        const target = node.id === pressedId ? PRESS_SCALE : node.id === hoveredId ? HOVER_SCALE : 1
        const current = node.uiScale ?? 1
        const next = current + (target - current) * f
        if (Math.abs(target - next) < 0.001) {
            node.uiScale = target
        } else {
            node.uiScale = next
            moving = true
        }

        const targetAlpha = visibleIds && !visibleIds.has(node.id) ? 0 : 1
        const currentAlpha = node.uiAlpha ?? 1
        const nextAlpha = currentAlpha + (targetAlpha - currentAlpha) * fadeF
        if (Math.abs(targetAlpha - nextAlpha) < 0.01) {
            node.uiAlpha = targetAlpha
        } else {
            node.uiAlpha = nextAlpha
            moving = true
        }
    }

    redraw()
    scaleFrame = moving ? requestAnimationFrame(animateScales) : 0
}

function kickScaleAnimation() {
    if (!hasData || scaleFrame) return
    scaleLastT = performance.now()
    scaleFrame = requestAnimationFrame(animateScales)
}

function nodeAt(screenX, screenY) {
    const point = graph.screen2GraphCoords(screenX, screenY)
    const k = graph.zoom()
    let best = null
    let bestDist = Infinity

    for (const node of graph.graphData().nodes) {
        if (node.x == null || node.y == null || !isShown(node)) continue
        const dist = Math.hypot(node.x - point.x, node.y - point.y)
        const reach = baseRadius(node) + HIT_PADDING / k
        if (dist <= reach && dist < bestDist) {
            best = node
            bestDist = dist
        }
    }
    return best
}

function trackDrag(node) {
    const now = performance.now()
    dragSamples.push({ x: node.x, y: node.y, t: now })
    dragSamples = dragSamples.filter(sample => now - sample.t < 100)
}

function releaseNode(node) {
    node.fx = undefined
    node.fy = undefined

    if (dragSamples.length >= 2) {
        const first = dragSamples[0]
        const last = dragSamples[dragSamples.length - 1]
        const dt = Math.max(last.t - first.t, 1)
        node.vx = ((last.x - first.x) / dt) * FLING
        node.vy = ((last.y - first.y) / dt) * FLING
    }

    dragSamples = []
}

const graph = ForceGraph()(container)
    .backgroundColor("rgba(0,0,0,0)")
    .nodeRelSize(NODE_REL_SIZE)
    .nodeLabel(node => node.id)
    .nodeCanvasObjectMode(() => "replace")
    .nodeCanvasObject(drawNode)
    .nodePointerAreaPaint(paintPointerArea)
    .nodeVisibility(isShown)
    .linkVisibility(link => linkAlpha(link) > SHOWN_MIN)
    .linkColor(link => withAlpha(palette.link, linkAlpha(link)))
    .linkWidth(2.5)
    .linkDirectionalArrowLength(link => link.direction === "none" || link.direction === "mixed" ? 0 : 7)
    .linkDirectionalArrowRelPos(0.5)
    .linkDirectionalArrowColor(link => withAlpha(directionColor(link.direction), linkAlpha(link)))
    .enableZoomInteraction(false)
    .minZoom(MIN_ZOOM)
    .maxZoom(MAX_ZOOM)
    .d3AlphaDecay(0.012)
    .d3VelocityDecay(0.25)
    .cooldownTime(20000)
    .onNodeHover(node => {
        hoveredId = node ? node.id : null
        hoverHandler(node)
        kickScaleAnimation()
    })
    .onNodeDrag(trackDrag)
    .onNodeDragEnd(releaseNode)

graph.d3Force("charge").strength(-250).distanceMax(700)
graph.d3Force("link").distance(110).strength(0.3)
if (typeof graph.autoPauseRedraw === "function") graph.autoPauseRedraw(false)

new ResizeObserver(() => {
    if (container.clientWidth === 0 || container.clientHeight === 0) return
    graph.width(container.clientWidth).height(container.clientHeight)
}).observe(container)

/* Клик: узел определяется в момент нажатия, выбор — при отпускании */

container.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || !hasData) return
    const rect = container.getBoundingClientRect()
    const node = nodeAt(event.clientX - rect.left, event.clientY - rect.top)
    press = { x: event.clientX, y: event.clientY, node }
    pressedId = node ? node.id : null
    kickScaleAnimation()
}, true)

window.addEventListener("pointerup", (event) => {
    if (!press || event.button !== 0) return
    const { x, y, node } = press
    press = null
    pressedId = null
    kickScaleAnimation()

    if (Math.hypot(event.clientX - x, event.clientY - y) <= CLICK_SLOP) {
        clickHandler(node)
    }
}, true)

window.addEventListener("pointercancel", () => {
    press = null
    pressedId = null
    kickScaleAnimation()
})

/* Зум */

function zoomFrame(now) {
    const progress = Math.max(0, Math.min(1, (now - zoomAnim.start) / ZOOM_MS))
    const eased = 1 - Math.pow(1 - progress, 3)
    const k = zoomAnim.fromK * Math.pow(zoomAnim.toK / zoomAnim.fromK, eased)
    const x = zoomAnim.anchorX - (zoomAnim.screenX - container.clientWidth / 2) / k
    const y = zoomAnim.anchorY - (zoomAnim.screenY - container.clientHeight / 2) / k

    graph.zoom(k)
    graph.centerAt(x, y)

    if (progress < 1) {
        zoomAnim.frame = requestAnimationFrame(zoomFrame)
    } else {
        zoomAnim = null
    }
}

container.addEventListener("wheel", (event) => {
    event.preventDefault()
    if (!hasData) return

    const rect = container.getBoundingClientRect()
    const screenX = event.clientX - rect.left
    const screenY = event.clientY - rect.top
    const anchor = graph.screen2GraphCoords(screenX, screenY)
    const currentK = graph.zoom()
    const baseK = zoomAnim ? zoomAnim.toK : currentK
    const toK = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, baseK * Math.exp(-event.deltaY * ZOOM_SPEED)))

    if (zoomAnim) cancelAnimationFrame(zoomAnim.frame)

    zoomAnim = {
        fromK: currentK,
        toK: toK,
        anchorX: anchor.x,
        anchorY: anchor.y,
        screenX: screenX,
        screenY: screenY,
        start: performance.now(),
        frame: 0
    }
    zoomAnim.frame = requestAnimationFrame(zoomFrame)
}, { passive: false })

/* Панорама средней кнопкой */

container.addEventListener("mousedown", (event) => {
    if (event.button !== 1) return
    event.preventDefault()
    event.stopPropagation()
    panning = { x: event.clientX, y: event.clientY }
    container.style.cursor = "grabbing"
}, true)

window.addEventListener("mousemove", (event) => {
    if (!panning) return
    const k = graph.zoom()
    const center = graph.centerAt()
    graph.centerAt(
        center.x - (event.clientX - panning.x) / k,
        center.y - (event.clientY - panning.y) / k
    )
    panning = { x: event.clientX, y: event.clientY }
})

window.addEventListener("mouseup", (event) => {
    if (event.button !== 1) return
    panning = null
    container.style.cursor = ""
})

export function setGraphData(data) {
    hasData = true
    hoveredId = null
    pressedId = null
    graph.graphData(data)
}

export function selectNode(id) {
    selectedId = id
    if (hasData) redraw()
}

export function onNodeSelect(handler) {
    clickHandler = handler
}

export function onNodeHoverChange(handler) {
    hoverHandler = handler
}

// ids — Set id видимых узлов или null (показывать всё). Узлы плавно появляются/исчезают.
export function setVisibility(ids) {
    visibleIds = ids
    if (!hasData) return
    for (const node of graph.graphData().nodes) {
        // новые узлы сразу рождаются в нужном состоянии, без «мигания»
        if (node.uiAlpha == null) node.uiAlpha = ids && !ids.has(node.id) ? 0 : 1
    }
    kickScaleAnimation()
}

export function updateTheme() {
    palette = readPalette()
    if (hasData) redraw()
}