"""NazarAI voice counsellor relay: browser <-> Gemini Live on Vertex AI.

Why a relay: Vertex AI's Live API is a WebSocket that needs a Google OAuth token. Vercel functions cannot
hold WebSockets, and the browser must never hold a Google credential. This small Cloud Run service does
three things only:

1. Admits a browser that presents a short-lived, single-use ticket signed by the Vercel gateway
   (HMAC-SHA256). The gateway issues tickets only to users who may read the screening (Supabase RLS), and
   the ticket carries the system instruction, built there from the STORED model result.
2. Opens a Gemini Live session with its own service identity (no keys) and sets that instruction. The
   browser cannot send setup messages, so it cannot change the instruction or the model.
3. Passes audio both ways (16 kHz PCM up, 24 kHz PCM down) plus transcripts, within a time limit.

Gemini explains the stored result. It never grades, and nothing it says changes the decision.

Environment: VERTEX_PROJECT, LIVE_MODEL, LIVE_TICKET_SECRET (required); LIVE_LOCATION (us-central1),
LIVE_VOICE, LIVE_MAX_SESSION_SECONDS (300), LIVE_MAX_CONCURRENT (4), LIVE_MAX_SESSIONS_PER_DAY (150),
ALLOWED_ORIGINS (comma-separated; empty = no Origin check), VERTEX_ACCESS_TOKEN (local testing only).
"""
from __future__ import annotations

import asyncio
import base64
import binascii
import datetime as dt
import hashlib
import hmac
import json
import logging
import os
import time
from http import HTTPStatus

from websockets.asyncio.client import connect
from websockets.asyncio.server import ServerConnection, serve
from websockets.exceptions import ConnectionClosed

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
log = logging.getLogger("nazarai.live")

PROJECT = os.environ["VERTEX_PROJECT"]
MODEL = os.environ["LIVE_MODEL"]
SECRET = os.environ["LIVE_TICKET_SECRET"].encode()
LOCATION = os.environ.get("LIVE_LOCATION", "us-central1")
VOICE = os.environ.get("LIVE_VOICE", "").strip()
MAX_SESSION_S = int(os.environ.get("LIVE_MAX_SESSION_SECONDS", "300"))
MAX_CONCURRENT = int(os.environ.get("LIVE_MAX_CONCURRENT", "4"))
MAX_PER_DAY = int(os.environ.get("LIVE_MAX_SESSIONS_PER_DAY", "150"))
ORIGINS = [o.strip() for o in os.environ.get("ALLOWED_ORIGINS", "").split(",") if o.strip()]

UPSTREAM = f"wss://{LOCATION}-aiplatform.googleapis.com/ws/google.cloud.aiplatform.v1.LlmBidiService/BidiGenerateContent"
MAX_AUDIO_B64 = 64_000      # one browser chunk (~250 ms at 16 kHz is ~11 KB of base64)
MAX_TEXT = 500
TICKET_WAIT_S = 5

_slots = asyncio.Semaphore(MAX_CONCURRENT)
_used_nonces: dict[str, float] = {}
_day = {"date": "", "count": 0}


# ---------------------------------------------------------------- tickets

def _b64url_decode(s: str) -> bytes:
    return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))


def verify_ticket(ticket: str, now: float | None = None) -> dict:
    """Returns the payload of a valid, unexpired, unused ticket; raises ValueError otherwise."""
    now = time.time() if now is None else now
    try:
        body, sig = ticket.split(".")
        expected = hmac.new(SECRET, body.encode(), hashlib.sha256).digest()
        if not hmac.compare_digest(expected, _b64url_decode(sig)):
            raise ValueError("bad signature")
        payload = json.loads(_b64url_decode(body))
    except (ValueError, binascii.Error, json.JSONDecodeError) as exc:
        raise ValueError("invalid ticket") from exc
    if payload.get("v") != 1 or not isinstance(payload.get("instruction"), str):
        raise ValueError("invalid ticket")
    if float(payload.get("exp", 0)) < now:
        raise ValueError("ticket expired")
    for n, exp in list(_used_nonces.items()):
        if exp < now:
            del _used_nonces[n]
    nonce = str(payload.get("nonce", ""))
    if not nonce or nonce in _used_nonces:
        raise ValueError("ticket already used")
    _used_nonces[nonce] = float(payload["exp"])
    return payload


def _take_daily_slot() -> bool:
    today = dt.date.today().isoformat()
    if _day["date"] != today:
        _day.update(date=today, count=0)
    if _day["count"] >= MAX_PER_DAY:
        return False
    _day["count"] += 1
    return True


# ---------------------------------------------------------------- Google credentials

_creds = None


def _access_token() -> str:
    """Service-identity OAuth token (Cloud Run metadata server). Blocking; call in a thread."""
    global _creds
    if os.environ.get("VERTEX_ACCESS_TOKEN"):
        return os.environ["VERTEX_ACCESS_TOKEN"]
    import google.auth
    import google.auth.transport.requests

    if _creds is None:
        _creds, _ = google.auth.default(scopes=["https://www.googleapis.com/auth/cloud-platform"])
    if not _creds.valid or (_creds.expiry and _creds.expiry - dt.datetime.utcnow() < dt.timedelta(minutes=5)):
        _creds.refresh(google.auth.transport.requests.Request())
    return _creds.token


def setup_message(instruction: str) -> dict:
    gen: dict = {"responseModalities": ["AUDIO"]}
    if VOICE:
        gen["speechConfig"] = {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": VOICE}}}
    return {
        "setup": {
            "model": f"projects/{PROJECT}/locations/{LOCATION}/publishers/google/models/{MODEL}",
            "generationConfig": gen,
            "systemInstruction": {"parts": [{"text": instruction}]},
            "inputAudioTranscription": {},
            "outputAudioTranscription": {},
        }
    }


# ---------------------------------------------------------------- relay

async def _send(ws: ServerConnection, **msg) -> None:
    try:
        await ws.send(json.dumps(msg))
    except ConnectionClosed:
        pass


async def browser_to_gemini(browser: ServerConnection, gemini) -> None:
    """Forwards only audio, typed questions and end-of-audio. Anything else is ignored."""
    async for raw in browser:
        if not isinstance(raw, str):
            continue
        try:
            msg = json.loads(raw)
        except json.JSONDecodeError:
            continue
        kind = msg.get("type")
        if kind == "audio" and isinstance(msg.get("data"), str) and len(msg["data"]) <= MAX_AUDIO_B64:
            await gemini.send(json.dumps({"realtimeInput": {"audio": {"data": msg["data"], "mimeType": "audio/pcm;rate=16000"}}}))
        elif kind == "audioEnd":
            await gemini.send(json.dumps({"realtimeInput": {"audioStreamEnd": True}}))
        elif kind == "text" and isinstance(msg.get("text"), str) and msg["text"].strip():
            await gemini.send(json.dumps({"clientContent": {
                "turns": [{"role": "user", "parts": [{"text": msg["text"].strip()[:MAX_TEXT]}]}], "turnComplete": True}}))


async def gemini_to_browser(gemini, browser: ServerConnection) -> None:
    async for raw in gemini:
        msg = json.loads(raw)
        sc = msg.get("serverContent")
        if sc:
            for part in sc.get("modelTurn", {}).get("parts", []):
                data = part.get("inlineData", {}).get("data")
                if data:
                    await _send(browser, type="audio", data=data)
            if sc.get("inputTranscription", {}).get("text"):
                await _send(browser, type="input", text=sc["inputTranscription"]["text"])
            if sc.get("outputTranscription", {}).get("text"):
                await _send(browser, type="output", text=sc["outputTranscription"]["text"])
            if sc.get("interrupted"):
                await _send(browser, type="interrupted")
            if sc.get("turnComplete"):
                await _send(browser, type="turnComplete")
        elif "goAway" in msg:
            await _send(browser, type="ended", reason="model_session_ending")
            return


async def handle(browser: ServerConnection) -> None:
    peer = browser.remote_address
    try:
        first = json.loads(await asyncio.wait_for(browser.recv(), TICKET_WAIT_S))
        ticket = verify_ticket(str(first.get("ticket", "")))
    except (asyncio.TimeoutError, json.JSONDecodeError, ValueError, AttributeError) as exc:
        log.info("refused %s: %s", peer, exc)
        await _send(browser, type="error", message="Not authorised. Reload the page and try again.")
        return
    except ConnectionClosed:
        return

    if _slots.locked():
        await _send(browser, type="error", message="The counsellor is busy. Try again in a minute.")
        return
    if not _take_daily_slot():
        await _send(browser, type="error", message="The counsellor has reached today's limit. The written report has the same information.")
        return

    async with _slots:
        t0 = time.perf_counter()
        try:
            token = await asyncio.to_thread(_access_token)
            async with connect(UPSTREAM, additional_headers={"Authorization": f"Bearer {token}"},
                               open_timeout=10, max_size=None) as gemini:
                await gemini.send(json.dumps(setup_message(ticket["instruction"])))
                reply = json.loads(await asyncio.wait_for(gemini.recv(), 10))
                if "setupComplete" not in reply:
                    raise RuntimeError(f"setup refused: {str(reply)[:200]}")
                await _send(browser, type="ready", maxSeconds=MAX_SESSION_S)
                # The counsellor speaks first: a short explanation of the stored result.
                opener = ticket.get("opener")
                if isinstance(opener, str) and opener:
                    await gemini.send(json.dumps({"clientContent": {
                        "turns": [{"role": "user", "parts": [{"text": opener}]}], "turnComplete": True}}))
                tasks = [asyncio.create_task(browser_to_gemini(browser, gemini)),
                         asyncio.create_task(gemini_to_browser(gemini, browser))]
                done, pending = await asyncio.wait(tasks, timeout=MAX_SESSION_S, return_when=asyncio.FIRST_COMPLETED)
                for t in pending:
                    t.cancel()
                if not done:
                    await _send(browser, type="ended", reason="time_limit")
                for t in done:
                    if t.exception() and not isinstance(t.exception(), ConnectionClosed):
                        raise t.exception()
        except ConnectionClosed:
            pass
        except Exception:
            log.exception("session failed for %s", peer)
            await _send(browser, type="error", message="The voice counsellor is unavailable right now. The written report has the same information.")
        finally:
            log.info("session %s ended after %.0f s (sid=%s)", peer, time.perf_counter() - t0, ticket.get("sid"))


def process_request(connection: ServerConnection, request):
    """Plain HTTP (health checks, keep-warm pings) gets a 200; only WebSocket upgrades reach the relay."""
    if request.headers.get("Upgrade", "").lower() != "websocket":
        return connection.respond(HTTPStatus.OK, "ok\n")
    return None


async def main() -> None:
    port = int(os.environ.get("PORT", "8080"))
    async with serve(handle, "0.0.0.0", port, process_request=process_request,
                     origins=ORIGINS or None, max_size=2**20, ping_interval=20) as server:
        log.info("relay listening on :%d (model=%s, location=%s)", port, MODEL, LOCATION)
        await server.serve_forever()


if __name__ == "__main__":
    asyncio.run(main())
