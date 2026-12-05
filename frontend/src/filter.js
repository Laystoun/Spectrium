// Фильтр монет на графе.
//
// Состояние фильтра хранится в самой вкладке: tab.filter = { hidden: Set, only: Set | null }
//   hidden — монеты, скрытые «глазом»
//   only   — режим «только эти монеты» (всё остальное скрыто, в том числе новые монеты после Trace)
// Поверх этого есть временный предпросмотр (Ctrl + наведение на транзакцию) — он нигде не сохраняется.
//
// Модуль ничего не знает про force-graph: он только считает, какие узлы видимы,
// а main.js передаёт результат в graph.js (setVisibility).

const SOL_KEY = "SOL"
const PIN_THRESHOLD = 0.85 // какую долю пути надо протянуть ползунок, чтобы закрепить

const ICONS = {
    funnel: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg>',
    eyeOpen: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    eyeClosed: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>'
}

export const keyOf = (mint) => mint || SOL_KEY

export const newFilterState = () => ({ hidden: new Set(), only: null })

const isActive = (f) => f.hidden.size > 0 || f.only !== null

// force-graph после инициализации заменяет source/target в ссылках на объекты узлов
const endId = (end) => (typeof end === "object" ? end.id : end)

/* ---------- Подсчёт видимых узлов ---------- */

// Список монет, которые есть на графе: [{ key, label, known, mint, count }]
export function collectCoins(tab) {
    const coins = new Map()
    for (const node of tab.graphData?.nodes ?? []) {
        if (node.type !== "tx") continue
        for (const asset of node.assets ?? []) {
            const key = keyOf(asset.mint)
            let coin = coins.get(key)
            if (!coin) {
                coin = { key, label: asset.label, known: asset.known, mint: asset.mint, count: 0 }
                coins.set(key, coin)
            }
            coin.count++
        }
    }
    return [...coins.values()].sort((a, b) =>
        (b.key === SOL_KEY) - (a.key === SOL_KEY) ||
        (b.known - a.known) ||
        b.count - a.count
    )
}

// Возвращает Set id видимых узлов или null, если фильтр ничего не скрывает.
// Транзакция видна, если в ней есть хотя бы одна разрешённая монета.
// Остальные узлы (кошельки, хабы) видны, только если до них можно дойти от основного
// кошелька по видимым транзакциям — поэтому "висящих в воздухе" кусков графа не остаётся.
export function computeVisible(tab, preview = null) {
    const f = tab.filter
    const only = preview ?? f.only
    if (!only && f.hidden.size === 0) return null

    const allowed = (key) => (only ? only.has(key) : !f.hidden.has(key))
    const { nodes, links } = tab.graphData

    const byId = new Map(nodes.map(node => [node.id, node]))
    const neighbours = new Map()
    const connect = (a, b) => {
        if (!neighbours.has(a)) neighbours.set(a, [])
        neighbours.get(a).push(b)
    }
    for (const link of links) {
        const a = endId(link.source)
        const b = endId(link.target)
        connect(a, b)
        connect(b, a)
    }

    const passes = (node) =>
        node.type !== "tx" || (node.assets ?? []).some(asset => allowed(keyOf(asset.mint)))

    const visible = new Set([tab.address])
    const queue = [tab.address]
    while (queue.length) {
        const current = byId.get(queue.pop())
        // хаб — конечная точка: показываем его, но дальше через него не идём
        if (!current || current.type === "hub") continue

        for (const id of neighbours.get(current.id) ?? []) {
            const node = byId.get(id)
            if (!node || visible.has(id) || !passes(node)) continue
            visible.add(id)
            queue.push(id)
        }
    }
    return visible
}

/* ---------- Предпросмотр по Ctrl ---------- */

let api = null          // { getTab, onChange, onPreview }
let ctrlDown = false
let hovered = null      // узел под курсором (из graph.js)
let preview = null      // Set ключей монет или null
let previewLabel = ""
let pinLock = false     // после закрепления слайдер не появляется, пока не отпущен Ctrl
let dragging = false

export const getPreview = () => preview

const sameSet = (a, b) => a === b || (!!a && !!b && a.size === b.size && [...a].every(x => b.has(x)))

function setPreview(next, label = "") {
    if (sameSet(preview, next)) return
    preview = next
    previewLabel = label
    renderSlider()
    api?.onPreview()
}

function refreshPreview() {
    const tab = api?.getTab()
    const onGraph = !!tab && tab.stage === "graph"

    if (!ctrlDown || !onGraph) {
        if (!dragging) setPreview(null)
        return
    }
    if (pinLock) return

    // Если курсор ушёл с узла (например, к ползунку) — предпросмотр остаётся, пока зажат Ctrl
    if (hovered && hovered.type === "tx" && hovered.assets?.length) {
        setPreview(
            new Set(hovered.assets.map(a => keyOf(a.mint))),
            hovered.assets.map(a => a.label).join(", ")
        )
    }
}

export function setHoveredNode(node) {
    hovered = node
    refreshPreview()
}

/* ---------- Ползунок «закрепить» ---------- */

let slider = null
let knob = null
let sliderText = null

function buildSlider() {
    slider = document.createElement("div")
    slider.className = "pin-slider hidden"

    const fill = document.createElement("div")
    fill.className = "pin-fill"

    sliderText = document.createElement("span")
    sliderText.className = "pin-text"

    knob = document.createElement("div")
    knob.className = "pin-knob"
    knob.innerHTML = ICONS.arrow

    slider.append(fill, sliderText, knob)
    document.body.append(slider)

    let startX = 0
    let maxX = 0

    const setX = (x) => slider.style.setProperty("--x", x + "px")

    knob.addEventListener("pointerdown", (event) => {
        if (event.button !== 0) return
        event.preventDefault()
        knob.setPointerCapture(event.pointerId)
        dragging = true
        slider.classList.add("dragging")
        startX = event.clientX
        maxX = slider.clientWidth - knob.offsetWidth - 8
    })

    knob.addEventListener("pointermove", (event) => {
        if (!dragging) return
        setX(Math.max(0, Math.min(maxX, event.clientX - startX)))
    })

    const finish = (event) => {
        if (!dragging) return
        dragging = false
        slider.classList.remove("dragging")

        const x = Math.max(0, Math.min(maxX, event.clientX - startX))
        if (event.type === "pointerup" && maxX > 0 && x / maxX >= PIN_THRESHOLD) {
            pin()
        } else {
            setX(0)       // пружинит обратно (transition в CSS)
            refreshPreview()
        }
    }
    knob.addEventListener("pointerup", finish)
    knob.addEventListener("pointercancel", finish)
}

function renderSlider() {
    if (!slider) buildSlider()

    const show = preview !== null
    slider.classList.toggle("hidden", !show)
    if (!show) {
        slider.style.setProperty("--x", "0px")
        return
    }
    sliderText.textContent = "Only " + previewLabel
    // по центру области графа
    const rect = document.querySelector(".graph-view").getBoundingClientRect()
    slider.style.left = rect.left + rect.width / 2 + "px"
}

function pin() {
    const tab = api.getTab()
    if (!tab || !preview) return
    tab.filter.only = new Set(preview)
    tab.filter.hidden.clear()
    pinLock = true
    setPreview(null)
    api.onChange()
}

/* ---------- Кнопка и панель ---------- */

let button = null
let badge = null
let panel = null
let panelList = null
let resetButton = null
let panelOpen = false

function buildUI() {
    button = document.createElement("button")
    button.className = "filter-button hidden"
    button.type = "button"
    button.innerHTML = ICONS.funnel + "<span>Filter</span>"
    badge = document.createElement("i")
    badge.className = "filter-badge hidden"
    button.append(badge)

    panel = document.createElement("div")
    panel.className = "filter-panel hidden"

    const header = document.createElement("div")
    header.className = "filter-header"
    const title = document.createElement("h4")
    title.textContent = "Coins on graph"
    resetButton = document.createElement("button")
    resetButton.type = "button"
    resetButton.className = "filter-reset hidden"
    resetButton.textContent = "Show all"
    header.append(title, resetButton)

    panelList = document.createElement("div")
    panelList.className = "filter-list"

    const hint = document.createElement("p")
    hint.className = "filter-hint"
    hint.textContent = "Hold Ctrl over a transaction to preview a single coin."

    panel.append(header, panelList, hint)
    document.body.append(button, panel)

    button.addEventListener("click", (event) => {
        event.stopPropagation()
        setPanelOpen(!panelOpen)
    })
    panel.addEventListener("click", (event) => event.stopPropagation())
    document.addEventListener("click", () => setPanelOpen(false))
    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape") setPanelOpen(false)
    })

    resetButton.addEventListener("click", () => {
        const tab = api.getTab()
        if (!tab) return
        tab.filter = newFilterState()
        commit()
    })

    panelList.addEventListener("click", (event) => {
        const tab = api.getTab()
        const target = event.target.closest("[data-action]")
        if (!tab || !target) return

        const key = target.closest(".coin-row").dataset.key
        const f = tab.filter

        if (target.dataset.action === "eye") {
            // из режима «только» переходим в обычное скрытие, чтобы глаза вели себя предсказуемо
            if (f.only) {
                const all = collectCoins(tab).map(c => c.key)
                f.hidden = new Set(all.filter(k => !f.only.has(k)))
                f.only = null
            }
            if (f.hidden.has(key)) f.hidden.delete(key)
            else f.hidden.add(key)
        } else if (target.dataset.action === "only") {
            const alreadyOnly = f.only && f.only.size === 1 && f.only.has(key)
            f.only = alreadyOnly ? null : new Set([key])
            f.hidden.clear()
        }
        commit()
    })
}

function commit() {
    renderPanel()
    api.onChange()
}

function setPanelOpen(open) {
    if (!button) return
    panelOpen = open && !button.classList.contains("hidden")
    panel.classList.toggle("hidden", !panelOpen)
    button.classList.toggle("is-open", panelOpen)
    if (panelOpen) renderPanel()
}

function renderPanel() {
    const tab = api.getTab()
    if (!tab || !tab.graphData) return
    const f = tab.filter
    const coins = collectCoins(tab)

    resetButton.classList.toggle("hidden", !isActive(f))
    badge.classList.toggle("hidden", !isActive(f))

    const rows = coins.map(coin => {
        const visible = f.only ? f.only.has(coin.key) : !f.hidden.has(coin.key)
        const solo = !!f.only && f.only.size === 1 && f.only.has(coin.key)

        const row = document.createElement("div")
        row.className = "coin-row" + (visible ? "" : " is-off")
        row.dataset.key = coin.key

        const eye = document.createElement("button")
        eye.type = "button"
        eye.className = "eye-button"
        eye.dataset.action = "eye"
        eye.title = visible ? "Hide this coin" : "Show this coin"
        eye.innerHTML = visible ? ICONS.eyeOpen : ICONS.eyeClosed

        const name = document.createElement("span")
        name.className = "coin-name" + (coin.known ? "" : " is-unknown")
        name.textContent = coin.label
        if (coin.mint) name.title = "Mint: " + coin.mint

        const count = document.createElement("span")
        count.className = "coin-count"
        count.textContent = coin.count

        const only = document.createElement("button")
        only.type = "button"
        only.className = "only-button" + (solo ? " is-on" : "")
        only.dataset.action = "only"
        only.title = solo ? "Show all coins again" : "Show only this coin"
        only.textContent = "Only"

        row.append(eye, name, count, only)
        return row
    })

    if (rows.length === 0) {
        const empty = document.createElement("p")
        empty.className = "filter-hint"
        empty.textContent = "No coins yet"
        panelList.replaceChildren(empty)
    } else {
        panelList.replaceChildren(...rows)
    }
}

/* ---------- Подключение ---------- */

// getTab() — активная вкладка; onChange() — фильтр изменён пользователем;
// onPreview() — изменился временный предпросмотр (Ctrl)
export function initFilter(handlers) {
    api = handlers
    buildUI()
    renderSlider()

    window.addEventListener("keydown", (event) => {
        if (event.key !== "Control" || event.repeat) return
        ctrlDown = true
        refreshPreview()
    })
    window.addEventListener("keyup", (event) => {
        if (event.key !== "Control") return
        ctrlDown = false
        pinLock = false
        refreshPreview()
    })
    window.addEventListener("blur", () => {
        ctrlDown = false
        pinLock = false
        dragging = false
        slider?.classList.remove("dragging")
        refreshPreview()
    })
}

// Вызывается из renderScreen при каждой перерисовке
export function syncFilterUI(tab, { graphShown, sidebarOpen }) {
    if (!button) return
    button.classList.toggle("hidden", !graphShown)
    button.classList.toggle("with-sidebar", sidebarOpen)
    panel.classList.toggle("with-sidebar", sidebarOpen)

    if (!graphShown) {
        setPanelOpen(false)
        refreshPreview()
        return
    }
    if (panelOpen) renderPanel()
    else {
        const active = !!tab && isActive(tab.filter)
        badge.classList.toggle("hidden", !active)
    }
}