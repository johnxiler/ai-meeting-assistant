const { app, BrowserWindow, screen, Tray, Menu, globalShortcut, nativeImage } = require("electron")
const activeWin = require("active-win")
const path = require("path")

let win = null
let tray = null
let isVisible = false

function createWindow() {
    win = new BrowserWindow({
        width: 420,
        height: 600,
        alwaysOnTop: true,
        frame: false,
        transparent: true,
        resizable: false,
        show: false, // Start hidden
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true
        }
    })

    const meetingId = process.env.MEETING_ID || ""
    win.loadURL(`http://localhost:3000/overlay?meetingId=${meetingId}`)
    win.setContentProtection(true)
    win.setSkipTaskbar(true)
    win.setIgnoreMouseEvents(true)

    // Initial position: Top-right of primary display
    const { workArea } = screen.getPrimaryDisplay()
    const margin = 16
    const x = workArea.x + workArea.width - 420 - margin
    const y = workArea.y + margin
    win.setPosition(x, y)

    setupTray()
    setupShortcuts()
    startTicking()
}

function setupTray() {
    // Using a placeholder for the tray icon
    // In a real app, you'd have a dedicated icon.ico/png
    const iconPath = path.join(__dirname, "icon.png")
    tray = new Tray(nativeImage.createEmpty()) // Start with empty if file missing

    const contextMenu = Menu.buildFromTemplate([
        { label: "Show/Hide Overlay", click: toggleVisibility },
        { type: "separator" },
        { label: "Quit", click: () => app.quit() }
    ])

    tray.setToolTip("AutomationCopilot Overlay")
    tray.setContextMenu(contextMenu)
    tray.on("click", toggleVisibility)
}

function setupShortcuts() {
    // Alt+Shift+H to toggle visibility
    globalShortcut.register("Alt+Shift+H", toggleVisibility)
}

function toggleVisibility() {
    if (!win) return
    if (win.isVisible()) {
        win.hide()
        isVisible = false
    } else {
        win.showInactive()
        win.setAlwaysOnTop(true, "screen-saver")
        isVisible = true
    }
}

const targets = [
    { process: /zoom/i, title: /zoom/i },
    { process: /teams/i, title: /teams/i },
    { process: /webex/i, title: /webex/i },
    { process: /discord/i, title: /voice|stage|call/i },
    { process: /chrome|msedge|brave|firefox/i, title: /meet|zoom|teams|webex|hangouts|google meet/i },
]

async function tick() {
    if (!win) return
    try {
        const info = await activeWin()
        const proc = info?.owner?.name || ""
        const title = info?.title || ""
        const matched = targets.some(t => t.process.test(proc) && (!t.title || t.title.test(title)))

        if (matched) {
            // Only auto-show if not manually hidden? 
            // For now, let's keep it simple and follow the active window if matched.
            if (!win.isVisible()) win.showInactive()
            win.setAlwaysOnTop(true, "screen-saver")

            const b = info?.bounds
            if (b && typeof b.x === "number" && typeof b.y === "number" && typeof b.width === "number") {
                const margin = 12
                const targetX = Math.round(b.x + b.width - 420 - margin)
                const targetY = Math.round(b.y + margin)

                const [curX, curY] = win.getPosition()
                // Use a larger threshold or lerping for "smooth" feel, 
                // but setPosition is immediate. We'll just reduce jitter.
                if (Math.abs(curX - targetX) > 2 || Math.abs(curY - targetY) > 2) {
                    win.setPosition(targetX, targetY)
                }
            }
        } else {
            // If no meeting app active, hide it (unless we want it to persist?)
            // Usually for an overlay, we want it to hide when the "target" is gone.
            if (win.isVisible()) win.hide()
        }
    } catch (e) {
        // console.error(e)
    }
}

function startTicking() {
    setInterval(tick, 1500)
}

app.whenReady().then(createWindow)

app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit()
})

app.on("will-quit", () => {
    globalShortcut.unregisterAll()
})
