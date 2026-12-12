"use client";

import { CalendarCheck, CalendarClock, Download, FileText, Link2, ScanEye } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { ReferralBadge, URGENCY_STYLE } from "@/components/clinical/referral-badge";
import { NearestEyeCare } from "@/components/results/nearest-eye-care";
import { VoiceCounsellor } from "@/components/results/voice-counsellor";
import { Button } from "@/components/ui/button";
import { pdfUrl } from "@/lib/client/api";
import { SECOND_READER_NOTE, URGENCY_INFO } from "@/lib/clinical";
import { formatDate } from "@/lib/format";
import type { Language, ReferralStatus, Urgency } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface PatientScreening {
  id: string;
  created_at: string;
  grade: number | null;
  grade_label: string | null;
  urgency: Urgency | null;
  referable: boolean | null;
  referral_status: ReferralStatus;
  appointment_at: string | null;
  specialist_note: string | null;
  second_read_escalated: boolean;
  quality_ok: boolean;
  patients: { clinics: { name: string } | null } | null;
}

const HEADLINE: Record<Urgency, Record<Language, string>> = {
  routine: {
    en: "Routine: rescreen in 12 months",
    ur: URGENCY_INFO.routine.action.ur,
  },
  refer: {
    en: "Refer to an eye specialist",
    ur: URGENCY_INFO.refer.action.ur,
  },
  urgent: {
    en: "Refer urgently",
    ur: URGENCY_INFO.urgent.action.ur,
  },
};

const COPY = {
  en: {
    title: "My results",
    defaultClinic: "Your retinal screening results",
    qualityPassed: "Photo quality passed",
    screened: "Screened",
    specialistNote: "Note from your eye specialist",
    appointment: "Your appointment",
    addToCalendar: "Add to calendar",
    referralSlipTitle: "Referral slip",
    resultSlipTitle: "Result slip",
    referralSlipBody: "Download your PDF referral slip to take to your eye specialist visit, or read the full report.",
    resultSlipBody: "Download a PDF copy of your screening result, or read the full report.",
    downloadPdf: "Download PDF slip",
    otherPdf: "Slip in Urdu",
    readReport: "Read full report",
    earlierResults: "Earlier results",
    linkPrompt: "Have an access code from another clinic visit?",
    linkAnother: "Link another record",
    arrangedBy: "Arranged by",
  },
  ur: {
    title: "میرے نتائج",
    defaultClinic: "آنکھوں کی اسکریننگ کے نتائج",
    qualityPassed: "تصویر کا معیار درست",
    screened: "اسکریننگ",
    specialistNote: "آنکھوں کے ماہر ڈاکٹر کا نوٹ",
    appointment: "آپ کی ملاقات",
    addToCalendar: "کیلنڈر میں شامل کریں",
    referralSlipTitle: "ریفرل سلپ",
    resultSlipTitle: "نتیجے کی سلپ",
    referralSlipBody: "ماہر ڈاکٹر کے پاس لے جانے کے لیے پی ڈی ایف ریفرل سلپ ڈاؤن لوڈ کریں یا مکمل رپورٹ پڑھیں۔",
    resultSlipBody: "اپنے اسکریننگ نتیجے کی پی ڈی ایف کاپی ڈاؤن لوڈ کریں یا مکمل رپورٹ پڑھیں۔",
    downloadPdf: "پی ڈی ایف سلپ ڈاؤن لوڈ کریں",
    otherPdf: "انگریزی سلپ",
    readReport: "مکمل رپورٹ پڑھیں",
    earlierResults: "پچھلے نتائج",
    linkPrompt: "کیا آپ کے پاس کسی اور کلینک کا کوڈ ہے؟",
    linkAnother: "ایک اور ریکارڈ جوڑیں",
    arrangedBy: "انتظام",
  },
} as const;

function formatAppointment(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Karachi",
  }).format(new Date(iso));
}

function downloadAppointmentIcs(appointmentAt: string, clinicName: string | null) {
  const start = new Date(appointmentAt);
  if (Number.isNaN(start.getTime())) return;
  const end = new Date(start.getTime() + 30 * 60_000);
  const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//NazarAI//Patient Results//EN",
    "BEGIN:VEVENT",
    `UID:nazarai-appt-${start.getTime()}@nazarai`,
    `DTSTAMP:${fmt(new Date())}`,
    `DTSTART:${fmt(start)}`,
    `DTEND:${fmt(end)}`,
    "SUMMARY:Eye specialist appointment (NazarAI screening)",
    clinicName ? `LOCATION:${clinicName.replace(/[\r\n,;]/g, " ")}` : "",
    "DESCRIPTION:Follow-up eye specialist appointment arranged after your retinal screening.",
    "END:VEVENT",
    "END:VCALENDAR",
  ]
    .filter(Boolean)
    .join("\r\n");

  const blob = new Blob([lines], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "nazarai-appointment.ics";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function PatientResults({
  results,
  clinicFallback,
}: {
  results: PatientScreening[];
  clinicFallback: string | null;
}) {
  const [lang, setLang] = useState<Language>("en");
  const rtl = lang === "ur";
  const t = COPY[lang];

  const latest = results[0]!;
  const latestUrgency: Urgency = latest.urgency ?? "routine";
  const floodStyle = URGENCY_STYLE[latestUrgency].solid;
  const clinicName = latest.patients?.clinics?.name ?? clinicFallback;

  const scheduled = results.filter((r) => r.referral_status === "scheduled" && r.appointment_at);
  const now = Date.now();
  const appointment = scheduled.find((r) => new Date(r.appointment_at!).getTime() >= now) ?? scheduled[0] ?? null;
  const earlier = results.slice(1);

  return (
    <div className="space-y-5">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1" dir={rtl ? "rtl" : "ltr"} lang={lang}>
          <h1 className={cn("font-display text-2xl text-foreground sm:text-[1.75rem]", rtl && "urdu text-3xl font-semibold")}>
            {t.title}
          </h1>
          <p className={cn("mt-0.5 truncate text-sm text-muted-foreground", rtl && "urdu text-base")}>
            {clinicName ?? t.defaultClinic}
          </p>
        </div>

        <div
          role="radiogroup"
          aria-label="Language"
          className="inline-flex shrink-0 items-center rounded-full border border-white/[0.09] bg-secondary p-1"
        >
          {(["en", "ur"] as const).map((code) => {
            const active = lang === code;
            return (
              <button
                key={code}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setLang(code)}
                className={cn(
                  "rounded-full px-3.5 py-1 text-xs font-medium transition-colors",
                  active ? "bg-card text-foreground ring-1 ring-white/10" : "text-muted-foreground hover:text-foreground",
                  code === "ur" && "urdu py-0 text-sm leading-7",
                )}
              >
                {code === "en" ? "English" : "اردو"}
              </button>
            );
          })}
        </div>
      </header>

      <section aria-labelledby="latest-decision-title" className="space-y-3">
        <div className={cn("flood-in rounded-[20px] px-5 py-6 sm:px-8 sm:py-8", floodStyle)}>
          {rtl ? (
            <>
              <h2 id="latest-decision-title" dir="rtl" lang="ur" className="urdu text-2xl font-semibold sm:text-3xl">
                {HEADLINE[latestUrgency].ur}
              </h2>
              <p className="mt-3 text-base font-medium opacity-85">{HEADLINE[latestUrgency].en}</p>
            </>
          ) : (
            <>
              <h2
                id="latest-decision-title"
                className="font-display text-[clamp(1.75rem,5.5vw,2.5rem)] leading-[1.08] tracking-[-0.035em]"
              >
                {HEADLINE[latestUrgency].en}
              </h2>
              <p dir="rtl" lang="ur" className="urdu mt-4 text-xl font-medium sm:text-2xl">
                {HEADLINE[latestUrgency].ur}
              </p>
            </>
          )}
          <p className={cn("mt-5 text-[0.8125rem] font-medium opacity-85", rtl && "urdu text-sm")} dir={rtl ? "rtl" : "ltr"}>
            {t.screened} <span dir="ltr">{formatDate(latest.created_at)}</span> · {t.qualityPassed}
          </p>
        </div>

        {latest.second_read_escalated && (
          <div
            className="flex items-start gap-3 rounded-[20px] border border-white/[0.08] bg-popover p-4"
            dir={rtl ? "rtl" : "ltr"}
            lang={lang}
          >
            <ScanEye className="mt-0.5 size-4 shrink-0 text-refer" aria-hidden="true" />
            <p className={cn("text-sm leading-relaxed text-muted-foreground", rtl && "urdu text-base")}>
              {SECOND_READER_NOTE[lang]}
            </p>
          </div>
        )}

        {latest.specialist_note && (
          <div
            className="rounded-[20px] border border-white/[0.08] bg-card p-4"
            dir={rtl ? "rtl" : "ltr"}
            lang={lang}
          >
            <p className={cn("text-xs font-medium text-muted-foreground", rtl && "urdu text-sm")}>{t.specialistNote}</p>
            <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-foreground">{latest.specialist_note}</p>
          </div>
        )}
      </section>

      {appointment && appointment.appointment_at && (
        <section aria-labelledby="appointment-heading" className="space-y-2.5">
          <h2
            id="appointment-heading"
            dir={rtl ? "rtl" : "ltr"}
            lang={lang}
            className={cn("text-base font-medium tracking-tight text-foreground", rtl && "urdu text-lg")}
          >
            {t.appointment}
          </h2>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-white/[0.07] bg-card p-4">
            <div className="flex min-w-0 items-center gap-3">
              <CalendarCheck className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">{formatAppointment(appointment.appointment_at)}</p>
                {appointment.patients?.clinics?.name && (
                  <p className={cn("mt-0.5 truncate text-xs text-muted-foreground", rtl && "urdu text-sm")} dir={rtl ? "rtl" : "ltr"}>
                    {t.arrangedBy} <span dir="ltr">{appointment.patients.clinics.name}</span>
                  </p>
                )}
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => downloadAppointmentIcs(appointment.appointment_at!, appointment.patients?.clinics?.name ?? clinicName)}
            >
              <CalendarClock aria-hidden="true" />
              <span className={cn(rtl && "urdu text-sm")}>{t.addToCalendar}</span>
            </Button>
          </div>
        </section>
      )}

      {latest.referable && <NearestEyeCare screeningId={latest.id} urgency={latestUrgency} />}

      <VoiceCounsellor screeningId={latest.id} lang={lang} />

      <section
        aria-labelledby="slip-heading"
        dir={rtl ? "rtl" : "ltr"}
        lang={lang}
        className="rounded-[20px] border border-white/[0.07] bg-card p-5"
      >
        <h2 id="slip-heading" className={cn("text-lg font-medium tracking-tight text-foreground", rtl && "urdu text-xl")}>
          {latest.referable ? t.referralSlipTitle : t.resultSlipTitle}
        </h2>
        <p className={cn("mt-1 text-sm text-muted-foreground", rtl && "urdu text-base")}>
          {latest.referable ? t.referralSlipBody : t.resultSlipBody}
        </p>
        <div className="mt-4 flex flex-wrap gap-2.5">
          <Button asChild size="sm">
            <a href={pdfUrl(latest.id, lang)} download>
              <Download aria-hidden="true" />
              <span className={cn(rtl && "urdu text-sm")}>{t.downloadPdf}</span>
            </a>
          </Button>
          <Button asChild variant="outline" size="sm">
            <a href={pdfUrl(latest.id, lang === "en" ? "ur" : "en")} download>
              <Download aria-hidden="true" />
              <span className={cn(rtl && "urdu text-sm")}>{t.otherPdf}</span>
            </a>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href={`/screenings/${latest.id}/report`}>
              <FileText aria-hidden="true" />
              <span className={cn(rtl && "urdu text-sm")}>{t.readReport}</span>
            </Link>
          </Button>
        </div>
      </section>

      {earlier.length > 0 && (
        <section aria-labelledby="earlier-heading" className="space-y-3">
          <h2
            id="earlier-heading"
            dir={rtl ? "rtl" : "ltr"}
            lang={lang}
            className={cn("text-base font-medium tracking-tight text-foreground", rtl && "urdu text-lg")}
          >
            {t.earlierResults}
          </h2>
          <div className="space-y-3">
            {earlier.map((r) => {
              const urgency: Urgency = r.urgency ?? "routine";
              return (
                <article
                  key={r.id}
                  className="space-y-3 rounded-[20px] border border-white/[0.07] bg-card p-4 sm:p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium text-foreground">{formatDate(r.created_at)}</p>
                      {r.patients?.clinics?.name && (
                        <p className="mt-0.5 text-xs text-muted-foreground">{r.patients.clinics.name}</p>
                      )}
                    </div>
                    <ReferralBadge urgency={urgency} lang={lang} />
                  </div>
                  <p dir={rtl ? "rtl" : "ltr"} lang={lang} className={cn("text-sm text-muted-foreground", rtl && "urdu text-base")}>
                    {URGENCY_INFO[urgency].action[lang]}
                  </p>
                  {r.second_read_escalated && (
                    <p
                      dir={rtl ? "rtl" : "ltr"}
                      lang={lang}
                      className={cn("flex items-start gap-2 rounded-xl bg-popover p-3 text-xs text-muted-foreground", rtl && "urdu text-sm")}
                    >
                      <ScanEye className="mt-0.5 size-3.5 shrink-0 text-refer" aria-hidden="true" />
                      <span>{SECOND_READER_NOTE[lang]}</span>
                    </p>
                  )}
                  {r.specialist_note && (
                    <div className="rounded-xl border border-border bg-muted/40 p-3 text-sm" dir={rtl ? "rtl" : "ltr"} lang={lang}>
                      <p className={cn("text-xs font-medium text-muted-foreground", rtl && "urdu text-sm")}>{t.specialistNote}</p>
                      <p className="mt-1 whitespace-pre-wrap">{r.specialist_note}</p>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <Button asChild variant="outline" size="sm">
                      <Link href={`/screenings/${r.id}/report`}>
                        <FileText aria-hidden="true" />
                        <span className={cn(rtl && "urdu text-sm")}>{t.readReport}</span>
                      </Link>
                    </Button>
                    <Button asChild variant="outline" size="sm">
                      <a href={pdfUrl(r.id, lang)} download>
                        <Download aria-hidden="true" />
                        <span>PDF</span>
                      </a>
                    </Button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      <div
        dir={rtl ? "rtl" : "ltr"}
        lang={lang}
        className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-white/[0.07] bg-card p-4"
      >
        <p className={cn("text-sm text-muted-foreground", rtl && "urdu text-base")}>{t.linkPrompt}</p>
        <Button asChild variant="outline" size="sm">
          <Link href="/my/link">
            <Link2 aria-hidden="true" />
            <span className={cn(rtl && "urdu text-sm")}>{t.linkAnother}</span>
          </Link>
        </Button>
      </div>
    </div>
  );
}
