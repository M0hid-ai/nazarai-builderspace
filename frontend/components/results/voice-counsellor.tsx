"use client";

import { Loader2, Mic, MicOff, PhoneOff, Send, Volume2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { ApiError, getCounselTicket } from "@/lib/client/api";
import type { Language } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * Voice counsellor: Gemini Live (Vertex AI, through the Cloud Run relay) explains this screening out loud
 * and answers spoken or typed questions. For patients who cannot read their report.
 * Half duplex on purpose: the microphone is not sent while the counsellor speaks, so it never hears itself.
 */

type Status = "idle" | "connecting" | "live" | "ended" | "error";
type Line = { who: "patient" | "counsellor"; text: string };

const COPY = {
  en: {
    title: "Listen to this report",
    body: "A voice counsellor explains this result out loud and answers questions. It cannot change the result.",
    start: "Start listening",
    end: "End",
    speaking: "Speaking…",
    listening: "Listening. Ask a question.",
    muted: "Microphone off. Type a question below.",
    ask: "Type a question",
    over: "The conversation has ended.",
    again: "Listen again",
  },
  ur: {
    title: "یہ رپورٹ سنیں",
    body: "آواز والا مشیر یہ نتیجہ بول کر سمجھاتا ہے اور آپ کے سوالوں کے جواب دیتا ہے۔ یہ نتیجہ نہیں بدل سکتا۔",
    start: "سننا شروع کریں",
    end: "ختم کریں",
    speaking: "بول رہا ہے…",
    listening: "سن رہا ہے۔ اپنا سوال پوچھیں۔",
    muted: "مائیک بند ہے۔ نیچے سوال لکھیں۔",
    ask: "سوال لکھیں",
    over: "بات چیت ختم ہو گئی۔",
    again: "دوبارہ سنیں",
  },
} as const;

function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

function pcm16ToFloat(b64: string): Float32Array<ArrayBuffer> {
  const bin = atob(b64);
  const view = new DataView(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) view.setUint8(i, bin.charCodeAt(i));
  const out = new Float32Array(bin.length >> 1);
  for (let i = 0; i < out.length; i++) out[i] = view.getInt16(i * 2, true) / 0x8000;
  return out;
}

interface Session {
  ws: WebSocket;
  ctx: AudioContext;
  stream: MediaStream | null;
  sources: Set<AudioBufferSourceNode>;
  playUntil: number;
}

export function VoiceCounsellor({ screeningId, lang }: { screeningId: string; lang: Language }) {
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [speaking, setSpeaking] = useState(false);
  const [micOn, setMicOn] = useState(false);
  const [hasMic, setHasMic] = useState(false);
  const [question, setQuestion] = useState("");
  const [sessionLang, setSessionLang] = useState<Language>(lang);
  const session = useRef<Session | null>(null);
  const speakTimer = useRef<number | null>(null);

  const t = COPY[status === "idle" ? lang : sessionLang];
  const rtl = (status === "idle" ? lang : sessionLang) === "ur";

  function append(who: Line["who"], text: string) {
    setLines((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.who === who && !last.text.endsWith("\n")) {
        return [...prev.slice(0, -1), { who, text: last.text + text }];
      }
      return [...prev, { who, text }];
    });
  }

  function closeTurn() {
    setLines((prev) => (prev.length ? [...prev.slice(0, -1), { ...prev[prev.length - 1], text: prev[prev.length - 1].text + "\n" }] : prev));
  }

  function play(s: Session, b64: string) {
    const samples = pcm16ToFloat(b64);
    if (!samples.length) return;
    const buf = s.ctx.createBuffer(1, samples.length, 24000);
    buf.copyToChannel(samples, 0);
    const src = s.ctx.createBufferSource();
    src.buffer = buf;
    src.connect(s.ctx.destination);
    const at = Math.max(s.ctx.currentTime + 0.05, s.playUntil);
    src.start(at);
    s.playUntil = at + buf.duration;
    s.sources.add(src);
    src.onended = () => s.sources.delete(src);
    setSpeaking(true);
    if (speakTimer.current) window.clearTimeout(speakTimer.current);
    speakTimer.current = window.setTimeout(() => setSpeaking(false), (s.playUntil - s.ctx.currentTime) * 1000 + 300);
  }

  function stopPlayback(s: Session) {
    for (const src of s.sources) {
      try {
        src.stop();
      } catch {
        /* already stopped */
      }
    }
    s.sources.clear();
    s.playUntil = 0;
    setSpeaking(false);
  }

  function teardown(next: Status) {
    const s = session.current;
    session.current = null;
    if (speakTimer.current) window.clearTimeout(speakTimer.current);
    if (s) {
      s.ws.onclose = null;
      if (s.ws.readyState <= WebSocket.OPEN) s.ws.close();
      s.stream?.getTracks().forEach((tr) => tr.stop());
      void s.ctx.close().catch(() => {});
    }
    setSpeaking(false);
    setMicOn(false);
    setHasMic(false);
    setStatus(next);
  }

  async function start() {
    setError(null);
    setLines([]);
    setSessionLang(lang);
    setStatus("connecting");
    let ctx: AudioContext | null = null;
    try {
      ctx = new AudioContext();
      await ctx.resume();
      const ticket = await getCounselTicket(screeningId, lang);
      // The microphone is optional: without it the patient can still listen and type questions.
      let stream: MediaStream | null = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
      } catch {
        stream = null;
      }
      const ws = new WebSocket(ticket.url);
      const s: Session = { ws, ctx, stream, sources: new Set(), playUntil: 0 };
      session.current = s;

      if (stream) {
        await ctx.audioWorklet.addModule("/audio/pcm-capture.js");
        const node = new AudioWorkletNode(ctx, "pcm-capture");
        node.port.onmessage = (e: MessageEvent<ArrayBuffer>) => {
          // Half duplex: never send the microphone while the counsellor's voice is playing.
          if (ws.readyState !== WebSocket.OPEN || s.ctx.currentTime < s.playUntil + 0.3) return;
          ws.send(JSON.stringify({ type: "audio", data: toBase64(e.data) }));
        };
        ctx.createMediaStreamSource(stream).connect(node);
        setHasMic(true);
        setMicOn(true);
      }

      ws.onopen = () => ws.send(JSON.stringify({ ticket: ticket.ticket }));
      ws.onmessage = (ev) => {
        const m = JSON.parse(String(ev.data)) as { type: string; data?: string; text?: string; message?: string; reason?: string };
        if (m.type === "ready") setStatus("live");
        else if (m.type === "audio" && m.data) play(s, m.data);
        else if (m.type === "output" && m.text) append("counsellor", m.text);
        else if (m.type === "input" && m.text) append("patient", m.text);
        else if (m.type === "turnComplete") closeTurn();
        else if (m.type === "interrupted") stopPlayback(s);
        else if (m.type === "error") {
          setError(m.message ?? "The voice counsellor is unavailable right now.");
          teardown("error");
        } else if (m.type === "ended") teardown("ended");
      };
      ws.onerror = () => {
        setError("Could not reach the voice counsellor. Check the connection and try again.");
        teardown("error");
      };
      ws.onclose = () => teardown("ended");
    } catch (e) {
      if (!session.current) void ctx?.close().catch(() => {});
      setError(e instanceof ApiError ? e.message : "Could not start the voice counsellor.");
      teardown("error");
    }
  }

  function send(e: React.FormEvent) {
    e.preventDefault();
    const s = session.current;
    const text = question.trim();
    if (!s || !text || s.ws.readyState !== WebSocket.OPEN) return;
    stopPlayback(s);
    s.ws.send(JSON.stringify({ type: "text", text }));
    append("patient", text + "\n");
    setQuestion("");
  }

  function toggleMic() {
    const s = session.current;
    if (!s?.stream) return;
    const next = !micOn;
    s.stream.getAudioTracks().forEach((tr) => (tr.enabled = next));
    setMicOn(next);
  }

  // Close the session when the page goes away.
  useEffect(() => () => teardown("ended"), []);

  const live = status === "live";
  const busy = status === "connecting";
  const transcript = lines.filter((l) => l.text.trim());

  return (
    <section
      dir={rtl ? "rtl" : "ltr"}
      lang={rtl ? "ur" : "en"}
      className="mx-auto max-w-3xl rounded-[20px] border border-border bg-card p-5 sm:p-6"
      aria-live="polite"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <h2 className={cn("flex items-center gap-2 text-xl font-medium tracking-tight", rtl && "urdu text-2xl")}>
            <Volume2 className="size-5 shrink-0 text-muted-foreground" aria-hidden />
            {t.title}
          </h2>
          <p className={cn("mt-1 text-sm text-muted-foreground", rtl && "urdu text-base leading-loose")}>
            {live ? (speaking ? t.speaking : micOn ? t.listening : t.muted) : status === "ended" ? t.over : t.body}
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          {live && hasMic && (
            <Button variant="outline" size="icon" onClick={toggleMic} aria-label={micOn ? "Turn microphone off" : "Turn microphone on"}>
              {micOn ? <Mic /> : <MicOff />}
            </Button>
          )}
          {live || busy ? (
            <Button variant="outline" onClick={() => teardown("ended")} disabled={busy}>
              {busy ? <Loader2 className="animate-spin" /> : <PhoneOff />} <span className={cn(rtl && "urdu")}>{t.end}</span>
            </Button>
          ) : (
            <Button onClick={() => void start()}>
              <Volume2 /> <span className={cn(rtl && "urdu")}>{status === "idle" ? t.start : t.again}</span>
            </Button>
          )}
        </div>
      </div>

      {transcript.length > 0 && (
        <ol className="mt-4 max-h-64 space-y-2 overflow-y-auto">
          {transcript.slice(-8).map((l, i) => (
            <li
              key={i}
              dir="auto"
              className={cn(
                "rounded-2xl px-3.5 py-2.5 text-[15px] leading-relaxed",
                l.who === "counsellor" ? "bg-white/[0.04]" : "border border-white/[0.07] text-muted-foreground",
                rtl && "urdu text-lg leading-loose",
              )}
            >
              {l.text.trim()}
            </li>
          ))}
        </ol>
      )}

      {live && (
        <form onSubmit={send} className="mt-4 flex gap-2">
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={500}
            placeholder={t.ask}
            aria-label={t.ask}
            className={cn(
              "h-10 min-w-0 flex-1 rounded-full border border-border bg-transparent px-4 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
              rtl && "urdu",
            )}
          />
          <Button type="submit" variant="outline" size="icon" aria-label="Send question" disabled={!question.trim()}>
            <Send className={cn(rtl && "-scale-x-100")} />
          </Button>
        </form>
      )}

      {error && <p className="mt-3 text-sm text-muted-foreground">{error}</p>}
      <p className="mt-4 text-xs text-muted-foreground" dir="ltr">
        Voice by Gemini Live on Vertex AI. It explains the stored result and cannot change it.
      </p>
    </section>
  );
}
