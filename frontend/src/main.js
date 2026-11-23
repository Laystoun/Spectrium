import './style.css';
import { GetTransfers } from '../wailsjs/go/main/App'

const closeLeftSidebar = document.querySelector(".close-sidebar")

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
    })

    transition.ready.then(() => {
        document.documentElement.animate(
            { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
            { duration: 600, easing: "ease-in-out", pseudoElement: "::view-transition-new(root)" }
        )
    })
})