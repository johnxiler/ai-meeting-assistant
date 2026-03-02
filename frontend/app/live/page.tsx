"use client"

import { useState } from "react"

export default function Live() {
  const [activeMeetingId] = useState<string | null>(() => localStorage.getItem("activeMeetingId"))

  return (
    <div className="p-10 space-y-4">
      <h1 className="text-2xl font-bold">Live Copilot</h1>
      {activeMeetingId ? (
        <div className="space-y-3">
          <p className="text-sm text-neutral-600">
            Live session is active for meeting:
          </p>
          <code className="px-2 py-1 bg-neutral-100 border rounded text-xs">{activeMeetingId}</code>
          <p className="text-sm text-neutral-600">
            The overlay displays real-time AI assistance. Use Dashboard to stop the session.
          </p>
        </div>
      ) : (
        <p className="text-sm text-neutral-600">
          No active session. Start one from the Dashboard.
        </p>
      )}
    </div>
  )
}
