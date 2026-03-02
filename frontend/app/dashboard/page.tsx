"use client"

import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import { createMeeting, openOverlay, closeOverlay, detectConference } from "@/src/lib/api"

export default function Dashboard() {
  const [live, setLive] = useState(false)
  const wsRef = useRef<WebSocket | null>(null)
  const mediaRef = useRef<MediaStream | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const [detected, setDetected] = useState<{ matched: boolean; app: string } | null>(null)
  useConferenceDetection(setDetected)

  const handleToggleLive = async () => {
    if (!live) {
      // Start session
      try {
        const newMeeting = await createMeeting("Live Session") // You might want to make the title dynamic
        localStorage.setItem("activeMeetingId", newMeeting.id)
        await openOverlay(newMeeting.id)
        wsRef.current = new WebSocket(`ws://localhost:4000?meetingId=${newMeeting.id}`)
        wsRef.current.onopen = () => {
          wsRef.current?.send(JSON.stringify({ type: "start_browser_audio" }))
          startBrowserCapture()
        }
        setLive(true)
      } catch (error) {
        console.error("Failed to create meeting:", error)
      }
    } else {
      // Stop session
      localStorage.removeItem("activeMeetingId")
      await closeOverlay()
      if (wsRef.current) {
        wsRef.current.send(JSON.stringify({ type: "stop_browser_audio" }))
        wsRef.current.close()
        wsRef.current = null
      }
      stopBrowserCapture()
      setLive(false)
    }
  }

  function startBrowserCapture() {
    const start = async () => {
      try {
        const settingsRaw = localStorage.getItem("settings")
        const preferred = settingsRaw ? (JSON.parse(settingsRaw).preferredCapture as "tab" | "screen" | "mic") : "tab"
        let stream: MediaStream

        if (preferred === "mic") {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true })
        } else {
          // getDisplayMedia often returns both video and audio if 'Share system audio' is checked
          stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true })
        }

        // We only want to send audio to the backend for transcription
        const audioTracks = stream.getAudioTracks()
        if (audioTracks.length === 0) {
          throw new Error("No audio track found in the captured stream. Please ensure you enable 'Share system audio' if sharing a screen/tab.")
        }

        // Create a new stream with only audio tracks to avoid MediaRecorder errors
        // when forcing an audio-only MIME type on a stream containing video.
        const audioStream = new MediaStream(audioTracks)
        mediaRef.current = stream // Keep the original stream to stop all tracks later

        // Determine supported MIME type
        const types = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"]
        let selectedType = ""
        for (const type of types) {
          if (MediaRecorder.isTypeSupported(type)) {
            selectedType = type
            break
          }
        }

        if (!selectedType) {
          throw new Error("No supported audio MIME type found for MediaRecorder.")
        }

        const rec = new MediaRecorder(audioStream, { mimeType: selectedType })
        recorderRef.current = rec

        rec.ondataavailable = async (e) => {
          if (!wsRef.current || !e.data || e.data.size === 0) return
          const buf = new Uint8Array(await e.data.arrayBuffer())
          wsRef.current.send(buf)
        }

        rec.start(1000)
      } catch (err: any) {
        console.error("Capture error:", err)
        alert(err.message || "Failed to start capture")
        setLive(false) // Reset live state if capture fails
      }
    }
    start()
  }

  function stopBrowserCapture() {
    try {
      const rec = recorderRef.current
      if (rec && rec.state !== "inactive") rec.stop()
      recorderRef.current = null
      const s = mediaRef.current
      if (s) {
        s.getTracks().forEach(t => t.stop())
      }
      mediaRef.current = null
    } catch (err) {
      console.error(err)
    }
  }

  return (
    <div className="flex h-screen bg-accent text-foreground selection:bg-primary/20">

      {/* Sidebar */}
      <aside className="w-72 bg-white border-r border-border p-8 flex flex-col justify-between">
        <div className="space-y-10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-primary rounded-xl flex items-center justify-center text-white font-bold shadow-lg shadow-primary/20">
              AC
            </div>
            <h1 className="text-xl font-bold tracking-tight">
              Copilot
            </h1>
          </div>

          <nav className="space-y-1">
            <SidebarItem label="Dashboard" href="/dashboard" active />
            <SidebarItem label="Live Session" href="/live" />
            <SidebarItem label="History" href="/history" />
            <SidebarItem label="Blueprints" href="/blueprints" />
            <SidebarItem label="Settings" href="/settings" />
          </nav>
        </div>

        <div className="p-4 bg-slate-50 rounded-xl border border-slate-100">
          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-1">Status</p>
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 bg-highlight rounded-full"></div>
            <span className="text-xs font-semibold text-slate-600">v2.0 Beta Running</span>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col overflow-hidden">

        {/* Top Header */}
        <header className="flex justify-between items-center px-12 py-8 bg-white/80 backdrop-blur-md border-b border-border z-10">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">
              Welcome back
            </h2>
            <p className="text-sm text-slate-500 font-medium mt-1">
              Your real-time meeting intelligence is ready.
            </p>
          </div>

          <button
            onClick={handleToggleLive}
            className={`px-8 py-3 rounded-xl text-sm font-bold tracking-wide shadow-xl transition-all duration-300 active:scale-95
              ${live
                ? "bg-rose-500 text-white hover:bg-rose-600 shadow-rose-500/20"
                : "bg-primary text-white hover:bg-primary-hover shadow-primary/20"
              }`}
          >
            {live ? "Stop Session" : "Start Live Session"}
          </button>
        </header>

        {/* Content Area */}
        <div className="p-12 space-y-12 overflow-y-auto custom-scrollbar">

          {/* Live Status Card */}
          <div className="premium-card p-8 flex justify-between items-center group">
            <div className="max-w-2xl">
              <div className="flex items-center gap-3 mb-3">
                <StatusBadge active={live} />
                {detected?.matched && (
                  <span className="text-xs font-bold text-primary px-2 py-0.5 bg-primary/10 rounded-full">
                    {detected.app} Detected
                  </span>
                )}
              </div>
              <h3 className="text-xl font-bold mb-2">
                Intelligent Interview Mode
              </h3>
              <p className="text-slate-500 leading-relaxed font-medium">
                Our AI actively listens to provide real-time suggestions, risk analysis, and automation opportunities directly in your overlay.
              </p>

              {!live && (
                <div className="mt-6 flex items-start gap-4 p-4 bg-slate-50 rounded-lg border border-slate-100">
                  <div className="mt-1 flex-shrink-0">
                    <svg className="w-5 h-5 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                  </div>
                  <div className="text-xs text-slate-500 space-y-2">
                    <p className="font-bold text-slate-700">Quick Tips for Best Results:</p>
                    <ul className="list-disc ml-4 space-y-1">
                      <li>Check <span className="text-primary font-bold">"Share system audio"</span> when sharing your screen.</li>
                      <li>Use <span className="text-primary font-bold">Alt+Shift+H</span> to hide the overlay on sensitive screens.</li>
                    </ul>
                  </div>
                </div>
              )}
            </div>

            <div className="w-24 h-24 rounded-full border-4 border-slate-50 flex items-center justify-center bg-white shadow-inner">
              <div className={`w-12 h-12 rounded-full transition-all duration-500 ${live ? "bg-rose-500 scale-110 animate-pulse" : "bg-primary/20 scale-100"}`}></div>
            </div>
          </div>

          {/* System Status Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <DashboardCard
              title="Intelligence Layer"
              value="Phi-3.5"
              description="Real-time semantic reasoning"
              icon="🧠"
              trend="98% Acc."
            />
            <DashboardCard
              title="Recognition Engine"
              value="Whisper V3"
              description="Continuous streaming audio"
              icon="🎙️"
              trend="150ms Latency"
            />
            <DashboardCard
              title="Core Foundation"
              value="PostgreSQL"
              description="Secure meeting persistence"
              icon="🛡️"
              trend="Encrypted"
            />
          </div>

        </div>
      </main>
    </div>
  )
}

function SidebarItem({ label, href, active = false }: { label: string; href: string; active?: boolean }) {
  return (
    <Link href={href} className={`flex items-center gap-3 px-4 py-3 rounded-xl font-bold tracking-tight transition-all duration-200
      ${active
        ? "bg-primary/10 text-primary"
        : "text-slate-500 hover:text-slate-900 hover:bg-slate-50"
      }`}>
      {label}
    </Link>
  )
}

function DashboardCard({ title, value, description, icon, trend }: { title: string; value: string; description: string; icon: string; trend: string }) {
  return (
    <div className="premium-card p-6 flex flex-col justify-between group">
      <div>
        <div className="flex justify-between items-start mb-4">
          <span className="text-2xl">{icon}</span>
          <span className="text-[10px] font-bold text-primary uppercase bg-primary/5 px-2 py-1 rounded-md">{trend}</span>
        </div>
        <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">{title}</h4>
        <p className="text-xl font-bold text-slate-900">{value}</p>
      </div>
      <p className="text-xs text-slate-500 font-medium mt-4 pt-4 border-t border-slate-50">{description}</p>
    </div>
  )
}

function StatusBadge({ active }: { active: boolean }) {
  return (
    <div className={`flex items-center gap-2 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider
      ${active
        ? "bg-rose-100 text-rose-600 shadow-sm shadow-rose-200"
        : "bg-slate-100 text-slate-500"
      }`}>
      <span className={`w-1.5 h-1.5 rounded-full ${active ? "bg-rose-500 animate-pulse" : "bg-slate-400"}`}></span>
      {active ? "Live & Listening" : "System Idle"}
    </div>
  )
}

// Poll conferencing detection
function useConferenceDetection(setDetected: (v: { matched: boolean; app: string } | null) => void) {
  useEffect(() => {
    let mounted = true
    const tick = async () => {
      try {
        const result = await detectConference()
        if (mounted) setDetected({ matched: result.matched, app: result.app })
      } catch {
        if (mounted) setDetected(null)
      }
    }
    const id = setInterval(tick, 3000)
    tick()
    return () => {
      mounted = false
      clearInterval(id)
    }
  }, [setDetected])
}
