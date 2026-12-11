# Probe Gemini Live on Vertex AI: one Urdu question, audio out + transcript.
#   python scripts/vertex_live_probe.py "$(gcloud auth print-access-token)"
import asyncio, json, sys, time, websockets
TOKEN, PROJECT = sys.argv[1], "nazarai-gdg"
async def probe(model, loc):
    host = "aiplatform.googleapis.com" if loc == "global" else f"{loc}-aiplatform.googleapis.com"
    url = f"wss://{host}/ws/google.cloud.aiplatform.v1.LlmBidiService/BidiGenerateContent"
    t0 = time.time()
    try:
        async with websockets.connect(url, additional_headers={"Authorization": f"Bearer {TOKEN}"}, open_timeout=10) as ws:
            await ws.send(json.dumps({"setup": {"model": f"projects/{PROJECT}/locations/{loc}/publishers/google/models/{model}",
                "generationConfig": {"responseModalities": ["AUDIO"]},
                "outputAudioTranscription": {},
                "systemInstruction": {"parts": [{"text": "Answer in simple Urdu, one sentence."}]}}}))
            first = json.loads(await asyncio.wait_for(ws.recv(), 10))
            if "setupComplete" not in first: return f"setup failed: {str(first)[:150]}"
            await ws.send(json.dumps({"clientContent": {"turns": [{"role": "user", "parts": [{"text": "Mera result refer aya hai, iska kya matlab hai?"}]}], "turnComplete": True}}))
            audio, text = 0, ""
            while True:
                m = json.loads(await asyncio.wait_for(ws.recv(), 20))
                sc = m.get("serverContent", {})
                for p in sc.get("modelTurn", {}).get("parts", []):
                    if "inlineData" in p: audio += len(p["inlineData"]["data"])
                text += sc.get("outputTranscription", {}).get("text", "")
                if sc.get("turnComplete"): break
            return f"OK {time.time()-t0:.1f}s audio_b64={audio} transcript={text[:90]!r}"
    except Exception as e:
        return f"{type(e).__name__}: {str(e)[:160]}"
async def main():
    for model in ["gemini-3.8-live", "gemini-live-2.5-flash-native-audio"]:
        for loc in ["us-central1", "global"]:
            print(model, loc, "->", await probe(model, loc), flush=True)
asyncio.run(main())
