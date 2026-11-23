import './style.css';
import { GetTransfers } from '../wailsjs/go/main/App'

const closeLeftSidebar = document.querySelector(".close-sidebar")
const savedTheme = localStorage.getItem("theme")

if (savedTheme != null) {
    document.documentElement.dataset.theme = savedTheme
}

closeLeftSidebar.addEventListener('click', () => {
    const leftSidebar = document.querySelector(".sidebar.left")
    leftSidebar.classList.toggle("collapsed")
})

const swapThemeIcon = document.querySelector(".theme-icon")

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