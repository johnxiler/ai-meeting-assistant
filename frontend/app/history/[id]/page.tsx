"use client"

import { useEffect, useState } from "react"
import { useParams } from "next/navigation"

type Transcript = { id: string; speaker?: string | null; content: string; createdAt: string }
type AISuggestion = {
  intent?: string
  risk?: string
  suggested_response?: string
  clarifying_question?: string
  automation_opportunity?: string
  deal_confidence?: string
}

export default function MeetingDetails() {
  const params = useParams<{ id: string }>()
  const meetingId = params.id
  const [transcripts, setTranscripts] = useState<Transcript[]>([])
  const [ai, setAI] = useState<AISuggestion | null>(null)

  useEffect(() => {
    let mounted = true
    const load = async () => {
      try {
        const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/transcript/${meetingId}`)
        if (res.ok) {
          const data = await res.json()
          if (mounted) setTranscripts(data)
        }
      } catch (err) {
        // ignore
      }
    }
    const pollAI = async () => {
      try {
        const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/latest-ai?meetingId=${meetingId}`)
        if (res.ok) {
          const data = await res.json()
          setAI(data)
        }
      } catch {
        // ignore
      }
    }
    load()
    const id = setInterval(pollAI, 2000)
    pollAI()
    return () => {
      mounted = false
      clearInterval(id)
    }
  }, [meetingId])

  return (
    <div className="p-10 space-y-5">
      <h1 className="text-2xl font-bold">Meeting Details</h1>

      <div className="grid grid-cols-2 gap-6">
        <div className="space-y-3">
          <h2 className="text-lg font-semibold">Transcripts</h2>
          {transcripts.length === 0 ? (
            <p className="text-sm text-neutral-600">No transcripts yet.</p>
          ) : (
            <div className="space-y-2">
              {transcripts.map(t => (
                <div key={t.id} className="p-3 border rounded bg-white">
                  <div className="text-xs text-neutral-500">
                    {new Date(t.createdAt).toLocaleString()} · {t.speaker || "Unknown"}
                  </div>
                  <div className="text-sm mt-1">{t.content}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-3">
          <h2 className="text-lg font-semibold">AI Insights (Live)</h2>
          <div className="p-3 border rounded bg-white text-sm space-y-2">
            <Insight title="🎯 Intent" value={ai?.intent} />
            <Insight title="⚠ Risk" value={ai?.risk} />
            <Insight title="💬 Suggested Response" value={ai?.suggested_response} highlight />
            <Insight title="❓ Clarifying Question" value={ai?.clarifying_question} highlight />
            <Insight title="⚙️ Automation Opportunity" value={ai?.automation_opportunity} />
            <Insight title="🤝 Deal Confidence" value={ai?.deal_confidence} />
          </div>
        </div>
      </div>
    </div>
  )
}

function Insight({ title, value, highlight = false }: { title: string; value?: string; highlight?: boolean }) {
  return (
    <div>
      <div className="text-neutral-500">{title}</div>
      <div className={`${highlight ? "text-green-600" : "text-black"}`}>{value || "—"}</div>
    </div>
  )
}
