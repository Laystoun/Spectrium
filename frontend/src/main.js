import './style.css';
import { GetTransfers } from '../wailsjs/go/main/App'
import sunIcon from './assets/images/ic_sun.svg'
import moonIcon from './assets/images/ic_moon.svg'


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

closeLeftSidebar.addEventListener('click', () => {
    const leftSidebar = document.querySelector(".sidebar.left")
    leftSidebar.classList.toggle("collapsed")
})

swapThemeIcon.addEventListener('click', () => {
    const thisTheme = document.documentElement.dataset.theme
    const newTheme = thisTheme === "dark" ? "light" : "dark"

    const domRect = swapThemeIcon.getBoundingClientRect()
    const x = domRect.left + domRect.width / 2
    const y = domRect.top + domRect.height / 2
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))

    const transition = document.startViewTransition(() => {
        document.documentElement.dataset.theme = newTheme
        localStorage.setItem("theme", newTheme)
    })

    onSetTheme(newTheme)

    transition.ready.then(() => {
        document.documentElement.animate(
            { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
            { duration: 600, easing: "ease-in-out", pseudoElement: "::view-transition-new(root)" }
        )
    })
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

    for (const [id, el] of tabElements) {
        el.classList.toggle("active", id === state.activeTabId)
    }

    tabBar.classList.toggle("empty", tabElements.size === 0)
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

renderTabs()

addTabButton.addEventListener("click", () => {
    flip(() => {
        const id = nextTabId++

        state.tabs.push({
            id: id,
            address: null
        })

        state.activeTabId = id

        renderTabs()
    })
})