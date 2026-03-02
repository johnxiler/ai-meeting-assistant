"use client"
import { useEffect, useState } from "react"

interface AISuggestion {
    intent: string
    risk: string
    suggested_response: string
    clarifying_question: string
    automation_opportunity: string
    deal_confidence: string
}

export default function Overlay() {
    const [data, setData] = useState<AISuggestion | null>(null)
    const [transcript, setTranscript] = useState<string>("")
    const [isAnalyzing, setIsAnalyzing] = useState(false)

    useEffect(() => {
        // Fallback to URL query param if localStorage is empty (Electron context)
        const urlParams = new URLSearchParams(window.location.search)
        const storedMeetingId = localStorage.getItem("activeMeetingId") || urlParams.get("meetingId")

        if (!storedMeetingId) {
            console.log("No active meeting ID found. Overlay will not connect to WebSocket.")
            return
        }

        const ws = new WebSocket(`ws://localhost:4000?meetingId=${storedMeetingId}`)

        ws.onopen = () => {
            console.log("WebSocket connected for meetingId:", storedMeetingId)
        }

        ws.onmessage = (event: MessageEvent) => {
            try {
                const message = JSON.parse(event.data as string)

                if (message.type === "transcription") {
                    setTranscript(prev => (prev + " " + message.text).trim())
                    setIsAnalyzing(true) // Show analyzing state when new text comes in
                } else if (message.type === "analysis") {
                    setData(message)
                    setIsAnalyzing(false) // Analysis complete
                }
            } catch (e) {
                console.error("Failed to parse WS message", e)
            }
        }

        ws.onclose = () => {
            console.log("WebSocket disconnected for meetingId:", storedMeetingId)
        }

        ws.onerror = () => {
            console.error("WebSocket error")
        }

        return () => {
            ws.close()
        }
    }, [])

    return (
        <div className="h-screen w-full glass-effect-dark text-slate-100 p-6 overflow-hidden flex flex-col rounded-2xl border border-white/10 shadow-2xl">
            <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-2">
                    <div className="h-2 w-2 bg-rose-500 rounded-full animate-pulse shadow-[0_0_8px_rgba(244,63,94,0.8)]"></div>
                    <span className="text-[10px] uppercase font-bold tracking-[0.2em] text-rose-400">Live Assistant</span>
                </div>
                <div className="text-[10px] text-slate-400 font-medium">Alt+Shift+H to Hide</div>
            </div>

            <div className="space-y-6 flex-1 overflow-y-auto pr-2 custom-scrollbar">
                {/* Real-time Voice Feed */}
                <div className="bg-white/5 rounded-xl p-4 border border-white/5 mb-2">
                    <div className="flex justify-between items-center mb-3">
                        <h3 className="text-[10px] uppercase font-bold tracking-wider text-primary">Real-time Voice</h3>
                        {isAnalyzing && (
                            <div className="flex items-center gap-1.5">
                                <span className="w-1 h-1 bg-primary rounded-full animate-bounce"></span>
                                <span className="w-1 h-1 bg-primary rounded-full animate-bounce [animation-delay:-0.15s]"></span>
                                <span className="w-1 h-1 bg-primary rounded-full animate-bounce [animation-delay:-0.3s]"></span>
                            </div>
                        )}
                    </div>
                    <p className="text-sm font-medium leading-relaxed text-slate-300 min-h-[3em]">
                        {transcript || <span className="text-slate-600 italic">Waiting for speech...</span>}
                    </p>
                </div>

                {data ? (
                    <>
                        <div className="grid grid-cols-2 gap-4">
                            <KPICard title="Confidence" value={data.deal_confidence || "0%"} />
                            <KPICard title="Intent" value={data.intent || "Unknown"} />
                        </div>

                        <Section title="Live Suggestion" content={data.suggested_response} primary />

                        <div className="grid grid-cols-1 gap-4">
                            <Section title="Risk Alert" content={data.risk} variant="warning" />
                            <Section title="Clarifying Question" content={data.clarifying_question} variant="info" />
                        </div>

                        <div className="pt-4 border-t border-white/5">
                            <Section title="Automation Opportunity" content={data.automation_opportunity} variant="dim" />
                        </div>
                    </>
                ) : !transcript && (
                    <div className="flex-1 flex flex-col items-center justify-center text-center space-y-4 py-12">
                        <div className="w-12 h-12 rounded-full border-2 border-primary/20 border-t-primary animate-spin"></div>
                        <p className="text-slate-400 text-sm font-medium animate-pulse">
                            Connecting...
                        </p>
                    </div>
                )}
            </div>
        </div>
    )
}

function KPICard({ title, value }: { title: string; value: string }) {
    return (
        <div className="bg-white/5 rounded-lg p-3 border border-white/5">
            <p className="text-[10px] uppercase text-slate-400 mb-1 font-semibold">{title}</p>
            <p className="text-sm font-bold text-primary">{value}</p>
        </div>
    )
}

type SectionProps = {
    title: string;
    content: string;
    primary?: boolean;
    variant?: "default" | "warning" | "info" | "dim"
}

function Section({ title, content, primary = false, variant = "default" }: SectionProps) {
    if (!content || content === "—") return null

    const colors = {
        default: "text-slate-100",
        warning: "text-amber-400",
        info: "text-sky-400",
        dim: "text-slate-400"
    }

    return (
        <div className={`transition-all duration-300 ${primary ? "bg-primary/10 p-4 rounded-xl border border-primary/20 shadow-[0_0_15px_rgba(59,130,246,0.1)]" : ""}`}>
            <h3 className={`text-[10px] uppercase font-bold tracking-wider mb-2 ${primary ? "text-primary" : "text-slate-500"}`}>
                {title}
            </h3>
            <p className={`text-sm leading-relaxed font-medium ${colors[variant]}`}>
                {content}
            </p>
        </div>
    )
}

