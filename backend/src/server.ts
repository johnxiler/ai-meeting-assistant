import express from "express"
import cors from "cors"
import dotenv from "dotenv"
import { createServer } from "http"
import { WebSocketServer, WebSocket } from "ws"
import { prisma } from "./db.js"
import { analyzeTranscript } from "@/services/ollamaService.js"
import { startAudioCapture, stopAudioCapture } from "@/services/audioCaptureService.js"
import { startOverlay, stopOverlay } from "@/services/overlayService.js"
import activeWin from "active-win"
dotenv.config()

const app = express()
const server = createServer(app)
const wss = new WebSocketServer({ server })
const meetingStreams = new Map<string, ReturnType<typeof import("@/services/whisperService.js").createWhisperStream>>()

interface CustomWebSocket extends WebSocket {
    meetingId?: string;
}

const clients = new Map<string, CustomWebSocket[]>();

wss.on("connection", (ws: CustomWebSocket, req) => {
    const url = new URL(req.url || "/", `http://${req.headers.host}`);
    const meetingId = url.searchParams.get("meetingId");

    if (meetingId) {
        ws.meetingId = meetingId;
        if (!clients.has(meetingId)) {
            clients.set(meetingId, []);
        }
        clients.get(meetingId)?.push(ws);
        console.log(`WebSocket client connected for meetingId: ${meetingId}`);

        ws.on("message", async (message) => {
            try {
                if (Buffer.isBuffer(message)) {
                    const id = ws.meetingId as string
                    let stream = meetingStreams.get(id)
                    if (!stream) {
                        const { createWhisperStream } = await import("@/services/whisperService.js")
                        stream = createWhisperStream()
                        meetingStreams.set(id, stream)
                        stream.onTranscription(async (transcription) => {
                            await prisma.transcript.create({
                                data: { meetingId: id, speaker: "Participant", content: transcription }
                            })
                            const aiResponse = await analyzeTranscript(transcription)
                            setLatestAI(id, aiResponse)
                            await prisma.aIAnalysis.create({
                                data: { meetingId: id, notes: aiResponse, dealScore: 75 }
                            })
                        })
                    }
                    stream.sendAudioChunk(message)
                    return
                }
                const parsedMessage = JSON.parse(message.toString());
                if (parsedMessage.type === "start_audio_capture") {
                    console.log(`Received start_audio_capture for meetingId: ${meetingId}`);
                    startOverlay(meetingId)
                    startAudioCapture({
                        meetingId: meetingId,
                        onTranscription: async (transcription) => {
                            console.log(`Transcription for ${meetingId}: ${transcription}`);
                            // Save transcription to DB
                            await prisma.transcript.create({
                                data: {
                                    meetingId,
                                    speaker: "Participant", // Placeholder, will be improved later
                                    content: transcription,
                                },
                            });

                            // Analyze transcription and send AI response
                            const aiResponse = await analyzeTranscript(transcription);
                            setLatestAI(meetingId, aiResponse); // This will push to WebSocket clients

                            // Save AI analysis to DB
                            await prisma.aIAnalysis.create({
                                data: {
                                    meetingId,
                                    notes: aiResponse,
                                    dealScore: 75, // Placeholder
                                },
                            });
                        },
                        onError: (error) => {
                            console.error(`Audio capture error for meetingId ${meetingId}:`, error);
                            // Optionally send error to client
                        },
                    });
                } else if (parsedMessage.type === "stop_audio_capture") {
                    console.log(`Received stop_audio_capture for meetingId: ${meetingId}`);
                    stopOverlay()
                    stopAudioCapture(meetingId);
                    const s = meetingStreams.get(meetingId)
                    if (s) {
                        s.stop()
                        meetingStreams.delete(meetingId)
                    }
                } else if (parsedMessage.type === "start_browser_audio") {
                    const id = ws.meetingId as string
                    startOverlay(id)
                    const { createWhisperStream } = await import("@/services/whisperService.js")
                    const stream = createWhisperStream()
                    meetingStreams.set(id, stream)
                    stream.onTranscription(async (transcription) => {
                        // Send LIVE transcription to overlay immediately
                        const meetingClients = clients.get(id);
                        if (meetingClients) {
                            meetingClients.forEach(ws => {
                                if (ws.readyState === WebSocket.OPEN) {
                                    ws.send(JSON.stringify({ type: "transcription", text: transcription }));
                                }
                            });
                        }

                        await prisma.transcript.create({
                            data: { meetingId: id, speaker: "Participant", content: transcription }
                        })
                        const aiResponse = await analyzeTranscript(transcription)
                        setLatestAI(id, aiResponse)
                        await prisma.aIAnalysis.create({
                            data: { meetingId: id, notes: aiResponse, dealScore: 75 }
                        })
                    })

                    stream.onError((error) => {
                        console.error(`Whisper error for meeting ${id}:`, error)
                        // Optionally notify the client that transcription is failing
                    })
                } else if (parsedMessage.type === "stop_browser_audio") {
                    stopOverlay()
                    const id = ws.meetingId as string
                    const s = meetingStreams.get(id)
                    if (s) {
                        s.stop()
                        meetingStreams.delete(id)
                    }
                }
            } catch (error) {
                console.error("Failed to parse WebSocket message or handle action:", error);
            }
        });

    } else {
        ws.close(1008, "Meeting ID is required");
        console.log("WebSocket client disconnected: Meeting ID missing");
    }

    ws.on("close", () => {
        if (ws.meetingId) {
            stopAudioCapture(ws.meetingId);
            const s = meetingStreams.get(ws.meetingId)
            if (s) {
                s.stop()
                meetingStreams.delete(ws.meetingId)
            }

            const meetingClients = clients.get(ws.meetingId);
            if (meetingClients) {
                const index = meetingClients.indexOf(ws);
                if (index > -1) {
                    meetingClients.splice(index, 1);
                }
                if (meetingClients.length === 0) {
                    clients.delete(ws.meetingId);
                }
            }
            console.log(`WebSocket client disconnected from meetingId: ${ws.meetingId}`);
        }
    });

    ws.on("error", (error) => {
        console.error("WebSocket error:", error);
    });
});

app.use(cors({
    origin: "http://localhost:3000"
}))
app.use(express.json())


app.get("/", (req, res) => {
    res.send("Backend running")
})

app.post("/overlay/open", (req, res) => {
    const { meetingId } = req.body
    if (!meetingId) {
        res.status(400).json({ ok: false, error: "meetingId is required" })
        return
    }
    const ok = startOverlay(meetingId)
    if (!ok) {
        res.status(500).json({ ok: false, error: "Failed to launch Electron overlay" })
        return
    }
    res.json({ ok: true })
})

app.post("/overlay/close", (_req, res) => {
    stopOverlay()
    res.json({ ok: true })
})

app.get("/detect-conference", async (_req, res) => {
    try {
        const info = await activeWin()
        const proc = info?.owner?.name || ""
        const title = info?.title || ""
        const targets = [
            { process: /zoom/i, title: /zoom/i, label: "Zoom" },
            { process: /teams/i, title: /teams/i, label: "Microsoft Teams" },
            { process: /webex/i, title: /webex/i, label: "Webex" },
            { process: /discord/i, title: /voice|stage|call/i, label: "Discord" },
            { process: /chrome|msedge|brave|firefox/i, title: /meet|zoom|teams|webex|hangouts|google meet/i, label: "Browser (Meet/Zoom/Teams)" },
        ]
        const matched = targets.find(t => t.process.test(proc) && (!t.title || t.title.test(title)))
        res.json({
            matched: Boolean(matched),
            app: matched?.label || "",
            process: proc,
            title
        })
    } catch {
        res.json({ matched: false, app: "", process: "", title: "" })
    }
})

app.get("/meeting", async (req, res) => {
    const meetings = await prisma.meeting.findMany({
        orderBy: { createdAt: "desc" }
    })
    res.json(meetings)
})

app.post("/meeting", async (req, res) => {
    if (!req.body) {
        return res.status(400).json({ error: "Missing request body" })
    }
    const meeting = await prisma.meeting.create({
        data: {
            title: req.body.title || "Untitled Meeting",
            status: "active"
        }
    })

    res.json(meeting)
})

app.post("/transcript", async (req, res) => {
    const { meetingId, speaker, content } = req.body

    const transcript = await prisma.transcript.create({
        data: {
            meetingId,
            speaker,
            content
        }
    })

    res.json(transcript)
})

app.get("/transcript/:meetingId", async (req, res) => {
    const transcripts = await prisma.transcript.findMany({
        where: { meetingId: req.params.meetingId },
        orderBy: { createdAt: "asc" }
    })

    res.json(transcripts)
})

// Removed the /transcribe endpoint as it's replaced by WebSocket audio streaming
// app.post("/transcribe", async (req, res) => {
//     const { filePath } = req.body

//     try {
//         const text = await transcribeAudio(filePath)
//         res.json({ text })
//     } catch (err) {
//         res.status(500).json({ error: "Transcription failed" })
//     }
// })

const latestAI: Map<string, Record<string, unknown>> = new Map()

export function setLatestAI(meetingId: string, data: Record<string, unknown>) {
    latestAI.set(meetingId, data)
    // Send update to WebSocket clients with type "analysis"
    const meetingClients = clients.get(meetingId);
    if (meetingClients) {
        meetingClients.forEach(ws => {
            if (ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({ type: "analysis", ...data }));
            }
        });
    }
}

app.get("/latest-ai", (req, res) => {
    const { meetingId } = req.query
    if (meetingId && typeof meetingId === "string") {
        res.json(latestAI.get(meetingId) || {})
    } else {
        res.json({})
    }
})

app.post("/analyze", async (req, res) => {
    const { meetingId } = req.body

    const transcripts = await prisma.transcript.findMany({
        where: { meetingId }
    })

    const fullText = transcripts.map(t => t.content).join("\n")

    const aiResponse = await analyzeTranscript(fullText)
    setLatestAI(meetingId, aiResponse)
    await prisma.aIAnalysis.create({
        data: {
            meetingId,
            notes: aiResponse,
            dealScore: 75
        }
    })
    res.json({ analysis: aiResponse })
})

server.listen(4000, () => {
    console.log("Server running on port 4000")
})
