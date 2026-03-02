import { spawn } from "child_process"
import { EventEmitter } from "events"

interface WhisperStream {
    sendAudioChunk: (chunk: Buffer) => void;
    onTranscription: (callback: (transcription: string) => void) => void;
    onClose: (callback: () => void) => void;
    onError: (callback: (error: Error) => void) => void;
    stop: () => void;
}

export function createWhisperStream(): WhisperStream {
    const emitter = new EventEmitter()
    const pythonProcess = spawn("python", ["../python/transcribe.py"])

    pythonProcess.stdout.on("data", (data) => {
        try {
            const result = JSON.parse(data.toString())
            if (result.text) {
                emitter.emit("transcription", result.text)
            } else if (result.error) {
                emitter.emit("error", new Error(result.error))
            }
        } catch (e) {
            const msg = e instanceof Error ? e.message : String(e)
            emitter.emit("error", new Error("Failed to parse transcription result: " + msg))
        }
    })

    pythonProcess.stderr.on("data", (data) => {
        console.error(`Whisper stderr: ${data.toString()}`)
        emitter.emit("error", new Error(`Whisper process error: ${data.toString()}`))
    })

    pythonProcess.on("close", (code) => {
        console.log(`Whisper process exited with code ${code}`)
        emitter.emit("close")
    })

    pythonProcess.on("error", (err) => {
        console.error("Failed to start Whisper process:", err)
        emitter.emit("error", err)
    })

    return {
        sendAudioChunk: (chunk: Buffer) => {
            // Prepend chunk length as a 4-byte little-endian integer
            const lengthBuffer = Buffer.alloc(4)
            lengthBuffer.writeInt32LE(chunk.length, 0)
            pythonProcess.stdin.write(lengthBuffer)
            pythonProcess.stdin.write(chunk)
        },
        onTranscription: (callback: (transcription: string) => void) => {
            emitter.on("transcription", callback)
        },
        onClose: (callback: () => void) => {
            emitter.on("close", callback)
        },
        onError: (callback: (error: Error) => void) => {
            emitter.on("error", callback)
        },
        stop: () => {
            pythonProcess.stdin.end()
            pythonProcess.kill()
        }
    }
}
