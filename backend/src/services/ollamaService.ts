// export async function analyzeTranscript(transcript: string) {
//   const response = await fetch("http://localhost:11434/api/generate", {
//     method: "POST",
//     headers: {
//       "Content-Type": "application/json"
//     },
//     body: JSON.stringify({
//       model: "mistral",
//       prompt: `
// You are a professional sales AI assistant.

// From this transcript:

// 1. Extract:
// - Client pain points
// - Budget signals
// - Buying signals
// - Objections

// 2. Generate:
// - 3 intelligent follow-up questions
// - 1 strong closing line

// Transcript:
// """
// ${transcript}
// """
// `,
//       stream: false
//     })
//   })

//   const data = await response.json()
//   return data.response
// }

let rollingContext = ""
const MAX_CONTEXT_CHARS = 4000

export async function analyzeTranscript(newChunk: string) {
    try {
        // Append new speech chunk
        rollingContext += "\n" + newChunk

        // Trim context for Phi-3 stability
        if (rollingContext.length > MAX_CONTEXT_CHARS) {
            rollingContext = rollingContext.slice(-MAX_CONTEXT_CHARS)
        }

        const prompt = `
You are a live automation consultant assistant helping an n8n specialist.

Analyze ONLY the latest context.

Return STRICT JSON only in this format:

{
  "intent": "",
  "risk": "",
  "suggested_response": "",
  "clarifying_question": "",
  "automation_opportunity": "",
  "deal_confidence": ""
}

Rules:
- Be concise
- No explanations
- No extra text
- Output must be valid JSON

Conversation context:
"""
${rollingContext}
"""
`

        const response = await fetch("http://localhost:11434/api/generate", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                model: "phi3",
                prompt,
                stream: false,
                options: {
                    temperature: 0.2,
                    num_predict: 300
                }
            })
        })

        const data = await response.json()

        // Extract JSON safely
        const raw = data.response
        const match = raw.match(/\{[\s\S]*\}/)

        if (!match) {
            throw new Error("Invalid JSON from Phi-3")
        }

        const parsed = JSON.parse(match[0])

        return parsed

    } catch (error) {
        console.error("AI analyze error:", error)

        return {
            intent: "",
            risk: "",
            suggested_response: "",
            clarifying_question: "",
            automation_opportunity: "",
            deal_confidence: ""
        }
    }
}