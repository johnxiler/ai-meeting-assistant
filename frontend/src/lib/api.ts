const API_URL = process.env.NEXT_PUBLIC_API_URL

export async function createMeeting(title: string) {
    const res = await fetch(`${API_URL}/meeting`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify({ title })
    })

    if (!res.ok) {
        throw new Error("Failed to create meeting")
    }

    return res.json()
}

export async function openOverlay(meetingId: string) {
    const res = await fetch(`${API_URL}/overlay/open`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify({ meetingId })
    })
    if (!res.ok) throw new Error("Failed to open overlay")
    return res.json()
}

export async function closeOverlay() {
    try {
        const res = await fetch(`${API_URL}/overlay/close`, { method: "POST" })
        if (!res.ok) throw new Error("Failed to close overlay")
        return res.json()
    } catch (err) {
        console.warn("Overlay close request failed (likely due to server shutdown):", err)
        return { ok: true } // Return success to avoid UI popups during exit
    }
}

export async function listMeetings() {
    const res = await fetch(`${API_URL}/meeting`, { method: "GET" })
    if (!res.ok) throw new Error("Failed to fetch meetings")
    return res.json()
}

export async function detectConference() {
    const res = await fetch(`${API_URL}/detect-conference`)
    if (!res.ok) throw new Error("Failed to detect conferencing app")
    return res.json() as Promise<{ matched: boolean; app: string; process: string; title: string }>
}
