"use client";

import { Loader2, ScanEye } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { getScreening } from "@/lib/client/api";
import type { ScreeningRecord } from "@/lib/types";

import { useScreening } from "./screening-context";

/** How long the page waits for the second reader before quietly giving up. */
const WAIT_MS = 120_000;

/**
 * MedSigLIP second reader (Google Health AI Developer Foundations). It reads the same photo independently,
 * after the main result is shown, and can only escalate a decision to "refer", never lower it. The database
 * applies the escalation (public.apply_second_read); this card shows it and picks it up as soon as it lands.
 */
export function SecondReaderCard() {
  const { screening: s, update } = useScreening();
  const updateRef = useRef(update);
  useEffect(() => {
    updateRef.current = update;
  });
  // The API says whether a second read is on its way (feature on, graded, recent, not read yet).
  const [fresh] = useState(() => Boolean(s.second_read_pending));
  const [gaveUp, setGaveUp] = useState(false);
  const read = s.second_read_at != null;

  useEffect(() => {
    if (read || !fresh) return;
    let stopped = false;
    let timer = 0;
    const started = Date.now();
    const again = (ms: number) => {
      if (Date.now() - started < WAIT_MS) timer = window.setTimeout(tick, ms);
      else setGaveUp(true);
    };
    const tick = () => {
      getScreening(s.id)
        .then(({ screening: n }) => {
          if (stopped) return;
          if (!n.second_read_at) return again(3000);
          const patch: Partial<ScreeningRecord> = {
            second_read_score: n.second_read_score,
            second_read_threshold: n.second_read_threshold,
            second_read_flag: n.second_read_flag,
            second_read_escalated: n.second_read_escalated,
            second_read_model: n.second_read_model,
            second_read_at: n.second_read_at,
            second_read_pending: false,
            referable: n.referable,
            urgency: n.urgency,
            referral_status: n.referral_status,
          };
          updateRef.current(patch);
        })
        .catch(() => {
          if (!stopped) again(5000);
        });
    };
    timer = window.setTimeout(tick, 2500);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [read, fresh, s.id]);

  if (!read && (!fresh || gaveUp)) return null;

  let title: string;
  let body: string;
  let tone = "text-foreground";
  if (!read) {
    title = "Second reader is checking this photo";
    body = "MedSigLIP, an independent medical imaging model from Google, reads the same photo. It can only make the decision safer, never lower it.";
  } else if (s.second_read_escalated) {
    title = "Second reader flagged this photo: refer";
    body =
      "MedSigLIP found signs of referable diabetic retinopathy that the main model graded below the referral line. To be safe, the decision is now Refer, and the clinic's eye specialist has been notified.";
    tone = "text-[#ffb547]";
  } else if (s.second_read_flag) {
    title = "Second reader agrees: refer";
    body = "MedSigLIP independently found signs of referable diabetic retinopathy on this photo.";
  } else if (s.referable) {
    title = "Referral stands";
    body = "MedSigLIP did not flag this photo, but it can never clear a referral. Only an eye specialist can.";
  } else {
    title = "Second reader agrees: no referral needed";
    body = "MedSigLIP independently found no signs of referable diabetic retinopathy on this photo.";
  }

  return (
    <section className="rounded-[20px] border border-white/[0.07] bg-[#121418] p-5" aria-live="polite">
      <h2 className={`flex items-center gap-2 font-medium ${tone}`}>
        {read ? <ScanEye className="size-4 shrink-0" aria-hidden /> : <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden />}
        {title}
      </h2>
      <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{body}</p>
      <p className="mt-3 text-xs text-muted-foreground">
        Second reader: MedSigLIP (Google Health AI Developer Foundations), validated on 1,744 Messidor-2 photos
        neither model had seen.
      </p>
    </section>
  );
}
