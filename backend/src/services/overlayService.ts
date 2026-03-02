import { spawn, ChildProcess } from "child_process"
import { fileURLToPath } from "url"
import path, { dirname } from "path"

let overlayProcess: ChildProcess | null = null

export function startOverlay(meetingId: string): boolean {
  if (overlayProcess) {
    return true
  }
  const __filename = fileURLToPath(import.meta.url)
  const __dirnameLocal = dirname(__filename)
  const electronDir = path.resolve(__dirnameLocal, "../../../electron")
  try {
    overlayProcess = spawn("npm", ["run", "electron"], {
      cwd: electronDir,
      stdio: "ignore",
      shell: true,
      env: { ...process.env, MEETING_ID: meetingId }
    })
    overlayProcess.on("exit", () => {
      overlayProcess = null
    })
    return true
  } catch {
    overlayProcess = null
    return false
  }
}

export function stopOverlay(): void {
  if (overlayProcess) {
    overlayProcess.kill()
    overlayProcess = null
  }
}
