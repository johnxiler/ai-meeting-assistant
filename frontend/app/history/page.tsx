"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { listMeetings } from "@/src/lib/api"

type Meeting = { id: string; title?: string | null; createdAt: string }

export default function History() {
  const [meetings, setMeetings] = useState<Meeting[]>([])

  useEffect(() => {
    const load = async () => {
      try {
        const data = await listMeetings()
        setMeetings(data)
      } catch (err) {
        console.error("Failed to load meetings", err)
      }
    }
    load()
  }, [])

  return (
    <div className="p-10 space-y-6">
      <h1 className="text-2xl font-bold">Meeting History</h1>
      <div className="space-y-3">
        {meetings.length === 0 ? (
          <p className="text-sm text-neutral-600">No meetings yet.</p>
        ) : (
          meetings.map(m => (
            <Link key={m.id} href={`/history/${m.id}`} className="block p-4 border rounded bg-white hover:bg-neutral-50">
              <div className="text-sm font-medium">{m.title || "Untitled"}</div>
              <div className="text-xs text-neutral-500 mt-1">{new Date(m.createdAt).toLocaleString()}</div>
              <div className="text-xs text-neutral-500 mt-1">ID: <code>{m.id}</code></div>
            </Link>
          ))
        )}
      </div>
    </div>
  )
}
