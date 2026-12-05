import './diagnostics.js'
import './style.css';
import { reportError } from './diagnostics.js'
import { GetWalletTransactions, GetWalletTransactionsSince } from '../wailsjs/go/main/App'
import { setGraphData, selectNode, onNodeSelect, updateTheme, setVisibility, onNodeHoverChange } from './graph.js'
import { initFilter, syncFilterUI, setHoveredNode, computeVisible, getPreview, newFilterState } from './filter.js'
import { BrowserOpenURL } from '../wailsjs/runtime/runtime'
import {
    buildGraphData, traceWallet, formatSol, formatAmount, shortAddress,
    assetLabel, signedAmount, summarizeAssets
} from './graphData.js'
import { getHub } from './hubs.js'
import sunIcon from './assets/images/ic_sun.svg'
import moonIcon from './assets/images/ic_moon.svg'
import copyIcon from './assets/images/ic_copy.svg'


const closeLeftSidebar = document.querySelector(".close-sidebar")
const savedTheme = localStorage.getItem("theme")
const swapThemeIcon = document.querySelector(".theme-icon")

const onSetTheme = (thisTheme) => {
    if (thisTheme === "dark") {
        swapThemeIcon.src = sunIcon
    } else {
        swapThemeIcon.src = moonIcon
    }
}

if (savedTheme != null) {
    document.documentElement.dataset.theme = savedTheme
    onSetTheme(savedTheme)
}
updateTheme()

closeLeftSidebar.addEventListener('click', () => {
    const leftSidebar = document.querySelector(".sidebar.left")
    leftSidebar.classList.toggle("collapsed")
})

const THEME_WAVE_MS = 300

swapThemeIcon.addEventListener('click', () => {
    const root = document.documentElement
    const newTheme = root.dataset.theme === "dark" ? "light" : "dark"

    const apply = () => {
        root.dataset.theme = newTheme
        localStorage.setItem("theme", newTheme)
        onSetTheme(newTheme)
        try { updateTheme() } catch (err) { reportError("updateTheme", err) }
    }

    if (!document.startViewTransition) {
        apply()
        return
    }

    const rect = swapThemeIcon.getBoundingClientRect()
    const x = rect.left + rect.width / 2
    const y = rect.top + rect.height / 2
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))

    root.classList.add("theme-switching")
    const transition = document.startViewTransition(apply)

    transition.ready.then(() => {
        root.animate(
            { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
            { duration: THEME_WAVE_MS, easing: "ease-in-out", pseudoElement: "::view-transition-new(root)" }
        )
    }).catch(() => {})

    transition.finished.finally(() => root.classList.remove("theme-switching"))
})

const minWidth = 140
const maxWidth = 500

for (const side of ["left", "right"]) {
    const saved = localStorage.getItem(side + "-width")
    if (saved) {
        document.documentElement.style.setProperty("--" + side + "-width", saved + "px")
    }
}

document.querySelectorAll(".resizer").forEach((resizer) => {
    const side = resizer.dataset.side
    const sidebar = resizer.parentElement

    resizer.addEventListener("mousedown", (event) => {
        event.preventDefault()
        const startX = event.clientX
        const startWidth = sidebar.getBoundingClientRect().width
        let width = startWidth
        document.body.classList.add("resizing")

        const onMouseMove = (e) => {
            const delta = e.clientX - startX
            width = side === "left" ? startWidth + delta : startWidth - delta
            width = Math.min(maxWidth, Math.max(minWidth, width))
            document.documentElement.style.setProperty("--" + side + "-width", width + "px")
        }

        const onMouseUp = () => {
            document.body.classList.remove("resizing")
            document.removeEventListener("mousemove", onMouseMove)
            document.removeEventListener("mouseup", onMouseUp)
            localStorage.setItem(side + "-width", width)
        }

        document.addEventListener("mousemove", onMouseMove)
        document.addEventListener("mouseup", onMouseUp)
    })
})


/* Tab logic */

const ANIM_MS = 250

const state = {
    tabs: [],
    activeTabId: null
}

let nextTabId = 1

const tabBar = document.querySelector(".tab-bar")
const tabList = document.querySelector(".tab-list")

tabList.addEventListener("wheel", (event) => {
    if (event.deltaX !== 0) return
    tabList.scrollLeft += event.deltaY
})

const tabTemplate = document.querySelector("#tab-template")
const addTabButton = document.querySelector(".add-tab-button")

const tabElements = new Map()

function flip(mutate) {
    const elements = () => [addTabButton, ...tabElements.values()]

    const before = new Map()
    for (const el of elements()) {
        before.set(el, el.getBoundingClientRect())
    }

    mutate()

    for (const el of elements()) {
        const first = before.get(el)
        if (!first) continue

        const last = el.getBoundingClientRect()
        const dx = first.left - last.left
        const dy = first.top - last.top
        if (dx === 0 && dy === 0) continue

        el.animate(
            { translate: [`${dx}px ${dy}px`, "0px 0px"] },
            { duration: ANIM_MS, easing: "ease" }
        )
    }
}

function createTabElement(tab) {
    const copy = tabTemplate.content.cloneNode(true)
    const el = copy.querySelector(".tab")
    const closeBtn = copy.querySelector(".tab-close")

    el.dataset.id = tab.id

    closeBtn.addEventListener("click", (event) => {
        event.stopPropagation()
        closeTab(tab.id)
    })

    el.addEventListener("click", () => {
        state.activeTabId = tab.id
        renderTabs()
    })

    return el
}

function renderTabs() {
    for (const tab of state.tabs) {
        if (tabElements.has(tab.id)) continue

        const el = createTabElement(tab)
        tabElements.set(tab.id, el)
        tabList.append(el)

        el.animate(
            { transform: ["scale(0)", "scale(1)"] },
            { duration: ANIM_MS, easing: "ease" }
        )
    }

    for (const tab of state.tabs) {
        const el = tabElements.get(tab.id)
        el.querySelector(".tab-address").textContent = tab.address ? shortAddress(tab.address) : "New tab"
    }

    for (const [id, el] of tabElements) {
        el.classList.toggle("active", id === state.activeTabId)
    }

    tabBar.classList.toggle("empty", tabElements.size === 0)
    renderScreen()
}

const closeTab = (id) => {
    const index = state.tabs.findIndex(tab => tab.id === id)
    if (index === -1) return

    state.tabs.splice(index, 1)

    if (id === state.activeTabId) {
        const next = state.tabs[index] ?? state.tabs[index - 1]
        state.activeTabId = next ? next.id : null
    }

    const el = tabElements.get(id)
    el.style.pointerEvents = "none"

    renderTabs()

    const animation = el.animate(
        { transform: ["scale(1)", "scale(0)"] },
        { duration: ANIM_MS, easing: "ease", fill: "forwards" }
    )

    animation.finished.then(() => {
        flip(() => {
            el.remove()
            tabElements.delete(id)
            renderTabs()
        })
    })
}

const searchMenu = document.querySelector(".search-menu")
const limitMenu = document.querySelector(".limit-menu")
const loadingMenu = document.querySelector(".loading-menu")
const graphView = document.querySelector(".graph-view")
const rightSidebar = document.querySelector(".sidebar.right")

const addressInput = document.querySelector(".search-menu .address-input")
const addressWrapper = document.querySelector(".search-menu .input-field-wrapper")
const searchButton = document.querySelector(".search-menu .search-button")

const limitInput = document.querySelector(".limit-input")
const limitError = document.querySelector(".limit-error")
const continueButton = document.querySelector(".continue-button")

const ADDRESS_PATTERN = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/
const DEFAULT_LIMIT = 10
const MAX_LIMIT = 50

let shownKey = null
let shownGraphData = null

const getActiveTab = () => state.tabs.find(tab => tab.id === state.activeTabId)
const findTab = (id) => state.tabs.find(tab => tab.id === id)
const field = (name) => rightSidebar.querySelector(`[data-field="${name}"]`)

function createCopyButton(value) {
    const button = document.createElement("button")
    button.className = "copy-button"
    button.dataset.copyValue = value
    button.title = "Copy address"

    const img = document.createElement("img")
    img.className = "icon copy"
    img.src = copyIcon
    button.append(img)
    return button
}

// Одна строка "From"/"To": подпись + (метка | короткий адрес) + кнопка копирования полного адреса
function createAddressRow(label, value, tab, node) {
    const row = document.createElement("div")
    row.className = "transfer-row"

    const name = document.createElement("span")
    name.textContent = label

    const box = document.createElement("div")
    box.className = "transfer-address-box"

    const hub = getHub(tab.network, value)
    const walletLabel = value === tab.address ? "This wallet" : value === node.owner ? "Traced wallet" : null

    const addr = document.createElement("span")
    addr.className = "transfer-address"
    addr.title = value

    if (walletLabel) {
        addr.textContent = walletLabel
        addr.classList.add("is-main")
    } else if (hub) {
        addr.textContent = hub.name
        addr.classList.add("is-hub")
    } else {
        addr.textContent = shortAddress(value)
    }
    box.append(addr)

    // у меток ("This wallet", хаб) рядом показываем и короткий адрес, чтобы его было видно
    if (walletLabel || hub) {
        const short = document.createElement("span")
        short.className = "transfer-short"
        short.textContent = shortAddress(value)
        box.append(short)
    }

    box.append(createCopyButton(value))
    row.append(name, box)
    return row
}

// Под исходящим переводом: хаб -> пометка, уже прослежено -> статус, иначе кнопка Trace
function createTraceFooter(transfer, tab, node) {
    const peer = transfer.to
    if (transfer.from !== node.owner || peer === node.owner || peer === tab.address) return null

    const hub = getHub(tab.network, peer)
    if (hub) {
        const note = document.createElement("p")
        note.className = "trace-note is-hub"
        note.textContent = `Hub: ${hub.name} — funds mix here, tracing stops`
        return note
    }

    const existing = tab.graphData.nodes.find(n => n.id === peer)
    const since = node.blockTime ?? 0
    if (existing && existing.traced && existing.since <= since) {
        const note = document.createElement("p")
        note.className = "trace-note"
        note.textContent = `Traced: ${existing.traceCount} outgoing tx since ${new Date(existing.since * 1000).toLocaleDateString("ru-RU")}`
        return note
    }

    const button = document.createElement("button")
    button.className = "trace-button"
    button.textContent = "Trace funds →"
    button.addEventListener("click", () => traceFrom(tab, node, peer, button))
    return button
}

function createTransferItem(transfer, tab, node) {
    const item = document.createElement("div")
    item.className = "transfer-item"

    item.append(createAddressRow("From", transfer.from, tab, node))
    item.append(createAddressRow("To", transfer.to, tab, node))

    const incoming = transfer.to === node.owner
    const amount = document.createElement("div")
    amount.className = "transfer-amount " + (incoming ? "dir-in" : "dir-out")
    amount.textContent = (incoming ? "+" : "-") +
        formatAmount(transfer.amount, transfer.decimals ?? 9) + " " + assetLabel(transfer)
    if (transfer.mint) amount.title = "Mint: " + transfer.mint
    item.append(amount)

    const footer = createTraceFooter(transfer, tab, node)
    if (footer) item.append(footer)

    return item
}

// Прослеживание: берём транзакции получателя ОТ времени выбранной транзакции и до сейчас.
// Граф не пересоздаётся и не прячется — новые узлы просто добавляются.
async function traceFrom(tab, node, address, button) {
    if (tab.tracing) return
    tab.tracing = true
    button.disabled = true
    button.textContent = "Loading..."

    let ok = false
    try {
        const transactions = await GetWalletTransactionsSince(address, tab.limit, node.blockTime ?? 0)
        if (findTab(tab.id)) {
            tab.graphData = traceWallet(tab.network, tab.graphData, node, address, transactions)
            ok = true
        }
    } catch (err) {
        reportError("trace", err)
        button.textContent = "Error — retry"
        button.disabled = false
    } finally {
        tab.tracing = false
    }

    if (ok) renderScreen()
}

const joinOrZero = (parts) => parts.length ? parts.join(", ") : "0"

function fillTxPanel(tab, node) {
    field("network-name").textContent = "Solana"
    field("header-address").textContent = shortAddress(tab.address)
    field("signature").textContent = node.id
    field("time").textContent = node.blockTime
        ? new Date(node.blockTime * 1000).toLocaleString("ru-RU", { timeZoneName: "short" })
        : "-"
    field("direction").textContent =
        { in: "Incoming", out: "Outgoing", mixed: "Mixed (swap)", none: "No balance change" }[node.direction]

    const assets = node.assets ?? []
    field("status").textContent = node.failed ? "Failed" : "Success"
    field("net").textContent = joinOrZero(assets.filter(a => a.net !== 0).map(a => signedAmount(a.net, a)))
    field("fee").textContent = formatSol(node.fee) + " SOL"
    field("income").textContent = joinOrZero(assets.filter(a => a.incoming > 0).map(a => signedAmount(a.incoming, a)))
    field("outcome").textContent = joinOrZero(assets.filter(a => a.outgoing > 0).map(a => signedAmount(-a.outgoing, a)))

    const list = rightSidebar.querySelector(".transfer-list")
    if (node.transfers.length === 0) {
        const empty = document.createElement("p")
        empty.className = "transfer-empty"
        empty.textContent = "No direct transfers (program interaction)"
        list.replaceChildren(empty)
    } else {
        list.replaceChildren(
            ...node.transfers.map(transfer => createTransferItem(transfer, tab, node))
        )
    }
}

function walletType(tab, node) {
    if (node.id === tab.address) return "Searched wallet"
    if (node.type === "hub") return `${node.hub.name} (${node.hub.kind})`
    if (node.traced) return "Traced wallet"
    return "Wallet"
}

function createAssetRow(asset) {
    const row = document.createElement("div")
    row.className = "asset-row"

    const name = document.createElement("span")
    name.className = "asset-name" + (asset.known ? "" : " is-unknown")
    name.textContent = asset.label
    if (asset.mint) name.title = "Mint: " + asset.mint

    const values = document.createElement("div")
    values.className = "asset-values"

    if (asset.incoming > 0) {
        const inEl = document.createElement("span")
        inEl.className = "dir-in"
        inEl.textContent = "+" + formatAmount(asset.incoming, asset.decimals)
        values.append(inEl)
    }
    if (asset.outgoing > 0) {
        const outEl = document.createElement("span")
        outEl.className = "dir-out"
        outEl.textContent = "-" + formatAmount(asset.outgoing, asset.decimals)
        values.append(outEl)
    }

    row.append(name, values)
    return row
}

function fillWalletPanel(tab, node) {
    const address = node.id
    field("header-address").textContent = shortAddress(address)
    field("wallet-address").textContent = address
    field("wallet-type").textContent = walletType(tab, node)

    const related = tab.graphData.nodes.filter(n =>
        n.type === "tx" && n.transfers.some(t => t.from === address || t.to === address)
    )
    field("wallet-tx-count").textContent = related.length

    const sinceLine = rightSidebar.querySelector('[data-line="wallet-since"]')
    const showSince = !!node.traced && node.since > 0
    sinceLine.classList.toggle("hidden", !showSince)
    if (showSince) field("wallet-since").textContent = new Date(node.since * 1000).toLocaleDateString("ru-RU")

    rightSidebar.querySelector('[data-action="open-tab"]').classList.toggle("hidden", address === tab.address)

    const assets = summarizeAssets(related.flatMap(n => n.transfers), address)
    const totals = field("wallet-totals")
    if (assets.length === 0) {
        const empty = document.createElement("p")
        empty.className = "transfer-empty"
        empty.textContent = "No transfers in the graph yet"
        totals.replaceChildren(empty)
    } else {
        totals.replaceChildren(...assets.map(createAssetRow))
    }
}

function fillPanel(tab, node) {
    const isTx = node.type === "tx"
    field("panel-title").textContent = isTx ? "Transaction info" : "Wallet info"
    rightSidebar.querySelectorAll(".tx-only").forEach(el => el.classList.toggle("hidden", !isTx))
    rightSidebar.querySelectorAll(".wallet-only").forEach(el => el.classList.toggle("hidden", isTx))

    if (isTx) fillTxPanel(tab, node)
    else fillWalletPanel(tab, node)
}

function renderScreen() {
    const tab = getActiveTab()
    const stage = tab ? tab.stage : null
    const key = tab ? tab.id + ":" + tab.stage : null
    const changed = key !== shownKey
    shownKey = key

    searchMenu.classList.toggle("hidden", stage !== "input")
    limitMenu.classList.toggle("hidden", stage !== "limit")
    loadingMenu.classList.toggle("hidden", stage !== "loading")
    graphView.classList.toggle("hidden", stage !== "graph")

    const selected = stage === "graph" && tab.selectedId
        ? tab.graphData.nodes.find(node => node.id === tab.selectedId)
        : null
    rightSidebar.classList.toggle("closed", !selected)
    rightSidebar.inert = !selected

    if (changed && stage === "input") {
        addressInput.value = ""
        addressWrapper.classList.remove("invalid")
    }

    if (changed && stage === "limit") {
        limitInput.value = tab.limit
        limitError.textContent = tab.error ?? ""
        limitError.classList.toggle("hidden", !tab.error)
    }

    if (selected) {
        try { fillPanel(tab, selected) } catch (err) { reportError("fillPanel", err) }
    }

    if (stage === "graph") {
        try {
            if (shownGraphData !== tab.graphData) {
                shownGraphData = tab.graphData
                setGraphData(tab.graphData)
            }
            selectNode(tab.selectedId)
            setVisibility(computeVisible(tab, getPreview()))
        } catch (err) {
            reportError("graph", err)
        }
    }

    try {
        syncFilterUI(tab, { graphShown: stage === "graph", sidebarOpen: !!selected })
    } catch (err) {
        reportError("filter", err)
    }
}

function submitAddress() {
    const tab = getActiveTab()
    if (!tab) return

    const value = addressInput.value.trim()
    if (!ADDRESS_PATTERN.test(value)) {
        addressWrapper.classList.add("invalid")
        return
    }

    tab.address = value
    tab.stage = "limit"
    tab.error = null
    renderTabs()
}

async function startLoading() {
    const tab = getActiveTab()
    if (!tab) return

    const limit = Math.min(MAX_LIMIT, Math.max(1, parseInt(limitInput.value, 10) || DEFAULT_LIMIT))
    tab.limit = limit
    tab.stage = "loading"
    tab.error = null
    renderTabs()

    try {
        const transactions = await GetWalletTransactions(tab.address, limit)
        if (!findTab(tab.id)) return

        const data = buildGraphData(tab.network, tab.address, transactions)
        if (data.nodes.length === 1) {
            tab.error = "No transfers found in the last " + limit + " transactions"
            tab.stage = "limit"
        } else {
            tab.graphData = data
            tab.selectedId = null
            tab.stage = "graph"
        }
    } catch (err) {
        if (!findTab(tab.id)) return
        tab.error = String(err)
        tab.stage = "limit"
    }

    renderTabs()
}

searchButton.addEventListener("click", submitAddress)
addressInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") submitAddress()
})
addressInput.addEventListener("input", () => addressWrapper.classList.remove("invalid"))

continueButton.addEventListener("click", startLoading)
limitInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") startLoading()
})

onNodeSelect((node) => {
    const tab = getActiveTab()
    if (!tab || tab.stage !== "graph") return
    tab.selectedId = node ? node.id : null
    renderScreen()
})

rightSidebar.addEventListener("click", (event) => {
    const button = event.target.closest("[data-action]")
    if (!button) return
    const address = field("wallet-address").textContent
    if (!ADDRESS_PATTERN.test(address)) return

    if (button.dataset.action === "solscan") {
        BrowserOpenURL("https://solscan.io/account/" + address)
    } else if (button.dataset.action === "open-tab") {
        addTab(address)
    }
})

rightSidebar.addEventListener("click", (event) => {
    const button = event.target.closest(".copy-button")
    if (!button) return
    const value = button.dataset.copyValue ?? field(button.dataset.copyField).textContent
    navigator.clipboard.writeText(value)
    button.classList.add("copied")
    setTimeout(() => button.classList.remove("copied"), 700)
})

function addTab(address = null) {
    flip(() => {
        const id = nextTabId++

        state.tabs.push({
            id: id,
            network: "solana",
            address: address,
            stage: address ? "limit" : "input",
            limit: DEFAULT_LIMIT,
            graphData: null,
            selectedId: null,
            error: null,
            tracing: false,
            filter: newFilterState()
        })

        state.activeTabId = id

        renderTabs()
    })
}

addTabButton.addEventListener("click", () => addTab())

/* Фильтр монет */

initFilter({
    getTab: getActiveTab,
    // пользователь изменил фильтр: если выбранный узел скрыт — снимаем выбор и закрываем правую панель
    onChange: () => {
        const tab = getActiveTab()
        if (!tab || tab.stage !== "graph") return
        const visible = computeVisible(tab)
        if (visible && tab.selectedId && !visible.has(tab.selectedId)) tab.selectedId = null
        renderScreen()
    },
    // временный предпросмотр по Ctrl — только граф, без изменения выбора
    onPreview: () => {
        const tab = getActiveTab()
        if (!tab || tab.stage !== "graph") return
        setVisibility(computeVisible(tab, getPreview()))
    }
})
onNodeHoverChange(setHoveredNode)

if (state.tabs.length === 0) addTab()