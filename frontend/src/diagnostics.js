const MAX_LINES = 6
const lines = []
let box = null

function ensureBox() {
    if (box) return box
    box = document.createElement("pre")
    box.title = "Click to hide"
    box.style.cssText =
        "position:fixed;left:12px;right:12px;bottom:12px;max-height:40vh;overflow:auto;" +
        "margin:0;padding:10px 14px;border-radius:12px;background:#3a0d12;color:#ffd5d8;" +
        "font:12px/1.4 'Roboto Mono',monospace;white-space:pre-wrap;z-index:99999;" +
        "cursor:pointer;display:none"
    box.addEventListener("click", () => {
        lines.length = 0
        box.style.display = "none"
    })
    document.body.append(box)
    return box
}

export function reportError(where, err) {
    const text = err instanceof Error ? (err.stack || err.message) : String(err)
    lines.push(`[${new Date().toLocaleTimeString()}] ${where}: ${text}`)
    if (lines.length > MAX_LINES) lines.shift()
    const el = ensureBox()
    el.textContent = lines.join("\n\n")
    el.style.display = "block"
}

window.addEventListener("error", (e) => reportError("window", e.error ?? e.message))
window.addEventListener("unhandledrejection", (e) => reportError("promise", e.reason))