import whisper
import sys
import json
import tempfile
import os

model = whisper.load_model("base")

# Continuously read audio data from stdin
while True:
    # Read the length of the incoming audio chunk (e.g., 4 bytes for an integer length)
    # This assumes the Node.js side will prepend the chunk length
    length_bytes = sys.stdin.buffer.read(4)
    if not length_bytes:
        break # End of stream

    chunk_length = int.from_bytes(length_bytes, 'little') # Assuming little-endian

    audio_chunk_bytes = sys.stdin.buffer.read(chunk_length)
    if not audio_chunk_bytes:
        break # Should not happen if length was read correctly, but good for safety

    # Create a temporary WAV file
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as temp_audio_file:
        temp_audio_file.write(audio_chunk_bytes)
        temp_file_path = temp_audio_file.name

    try:
        result = model.transcribe(temp_file_path)
        print(json.dumps({"text": result["text"]}))
        sys.stdout.flush() # Ensure output is sent immediately
    except Exception as e:
        print(json.dumps({"error": str(e)}))
        sys.stdout.flush()
    finally:
        os.remove(temp_file_path) # Clean up the temporary file