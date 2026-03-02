"use client"

import { useEffect, useState } from "react"

function readInitialSettings() {
  try {
    const s = localStorage.getItem("settings")
    if (!s) return { autoOpenOverlay: true, preferredCapture: "tab" as const }
    const parsed = JSON.parse(s)
    return {
      autoOpenOverlay: typeof parsed.autoOpenOverlay === "boolean" ? parsed.autoOpenOverlay : true,
      preferredCapture: (parsed.preferredCapture as "tab" | "screen" | "mic") ?? ("tab" as const),
    }
  } catch {
    return { autoOpenOverlay: true, preferredCapture: "tab" as const }
  }
}

export default function Settings() {
  const initial = readInitialSettings()
  const [autoOpenOverlay, setAutoOpenOverlay] = useState<boolean>(initial.autoOpenOverlay)
  const [preferredCapture, setPreferredCapture] = useState<"tab" | "screen" | "mic">(initial.preferredCapture)

  useEffect(() => {
    localStorage.setItem("settings", JSON.stringify({ autoOpenOverlay, preferredCapture }))
  }, [autoOpenOverlay, preferredCapture])

  return (
    <div className="p-10 space-y-4">
      <h1 className="text-2xl font-bold">Settings</h1>

      <div className="space-y-4">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={autoOpenOverlay}
            onChange={(e) => setAutoOpenOverlay(e.target.checked)}
          />
          Auto-open overlay on session start
        </label>

        <div className="text-sm">
          <div className="mb-2">Preferred audio capture source</div>
          <div className="flex gap-3">
            {(["tab", "screen", "mic"] as const).map(opt => (
              <label key={opt} className="flex items-center gap-2">
                <input
                  type="radio"
                  name="preferredCapture"
                  checked={preferredCapture === opt}
                  onChange={() => setPreferredCapture(opt)}
                />
                {opt}
              </label>
            ))}
          </div>
          <div className="mt-2 text-xs text-neutral-500">
            “tab” = browser tab audio (best); “screen” = entire screen with system audio;
            “mic” = microphone only.
          </div>
        </div>
      </div>
    </div>
  )
}
