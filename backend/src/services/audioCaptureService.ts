import AudioRecorder from "node-audiorecorder"
import { createWhisperStream } from "./whisperService.js"

interface AudioCaptureOptions {
    meetingId: string;
    onTranscription: (transcription: string) => void;
    onError: (error: Error) => void;
}

type RecorderLike = { stop: () => void } & { stream: () => NodeJS.ReadableStream }
const activeRecorders: Map<string, { recorder: RecorderLike, whisperStream: ReturnType<typeof createWhisperStream> }> = new Map();

export function startAudioCapture(options: AudioCaptureOptions) {
    const { meetingId, onTranscription, onError } = options;

    if (activeRecorders.has(meetingId)) {
        onError(new Error(`Audio capture already active for meetingId: ${meetingId}`));
        return;
    }

    const audioRecorderOptions = {
        program: `rec`, // Use 'rec' (SoX) for cross-platform compatibility
        device: null, // Default device. User might need to configure a virtual audio cable (e.g., VB-Audio Cable) and specify its name/ID here.
        
        bits: 16,         // Sample size.
        channels: 1,      // Channel count.
        encoding: `signed-integer`, // Encoding type.
        rate: 16000,      // Sample rate. Whisper recommends 16kHz
        type: `wav`,      // Format type.
    };

    const audioRecorder = new AudioRecorder(audioRecorderOptions, console); // Use console for logging

    const whisperStream = createWhisperStream();

    whisperStream.onTranscription((transcription) => {
        onTranscription(transcription);
    });

    whisperStream.onError((error) => {
        onError(error);
    });

    whisperStream.onClose(() => {
        console.log(`Whisper stream closed for meetingId: ${meetingId}`);
        stopAudioCapture(meetingId);
    });

    audioRecorder.stream().on("data", (chunk: Buffer) => {
        whisperStream.sendAudioChunk(chunk);
    });

    audioRecorder.stream().on("error", (error: Error) => {
        onError(error);
        stopAudioCapture(meetingId);
    });

    audioRecorder.start();
    activeRecorders.set(meetingId, { recorder: audioRecorder, whisperStream });

    console.log(`Audio capture started for meetingId: ${meetingId}`);

    return {
        stop: () => stopAudioCapture(meetingId),
    };
}

export function stopAudioCapture(meetingId: string) {
    const recorderEntry = activeRecorders.get(meetingId);
    if (recorderEntry) {
        recorderEntry.recorder.stop();
        recorderEntry.whisperStream.stop();
        activeRecorders.delete(meetingId);
        console.log(`Audio capture stopped for meetingId: ${meetingId}`);
    }
}

export function getAudioDevices(): Promise<string[]> {
    console.warn("Listing audio devices is not directly supported by node-audiorecorder. Manual configuration or a separate utility might be needed.");
    return Promise.resolve(["Default Audio Device (configure virtual cable if needed)"]);
}
