import { CheckCircle2, Link2, Stethoscope } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { SafetyDisclaimer } from "@/components/clinical/notices";
import { EmptyState, PageContainer, TableSkeleton } from "@/components/site/page-bits";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { requireViewer } from "@/lib/server/auth";

import { PatientResults, type PatientScreening } from "./patient-results";

export const metadata: Metadata = { title: "My results" };

export default function MyPage(props: PageProps<"/my">) {
  return (
    <PageContainer className="max-w-2xl">
      <Suspense fallback={<TableSkeleton rows={3} />}>
        <MyResults searchParams={props.searchParams} />
      </Suspense>
    </PageContainer>
  );
}

async function MyResults({ searchParams }: { searchParams: PageProps<"/my">["searchParams"] }) {
  const { viewer, db } = await requireViewer({ next: "/my", roles: ["patient"] });
  const [{ data: records }, { data }, sp] = await Promise.all([
    db.from("patients").select("id"),
    db
      .from("screenings")
      .select(
        "id, created_at, grade, grade_label, urgency, referable, referral_status, appointment_at, specialist_note, second_read_escalated, quality_ok, patients(clinics(name))",
      )
      .eq("quality_ok", true)
      .order("created_at", { ascending: false })
      .limit(30),
    searchParams,
  ]);
  const results = (data ?? []) as unknown as PatientScreening[];

  return (
    <div className="space-y-6">
      {sp.linked && (
        <Alert className="border-routine/30 bg-routine-soft" role="status">
          <CheckCircle2 className="text-routine" />
          <AlertDescription className="text-foreground">Your clinic record is now linked to this account.</AlertDescription>
        </Alert>
      )}

      {(records ?? []).length === 0 ? (
        <>
          <header>
            <h1 className="font-display text-2xl text-foreground sm:text-[1.75rem]">My results</h1>
            {viewer.clinicName && <p className="mt-0.5 text-sm text-muted-foreground">{viewer.clinicName}</p>}
          </header>
          <EmptyState
            icon={Link2}
            title="Link your clinic record"
            description="Enter the access code from your clinic to see your results here."
            action={
              <Button asChild>
                <Link href="/my/link">Enter access code</Link>
              </Button>
            }
          />
        </>
      ) : results.length === 0 ? (
        <>
          <header className="flex items-start justify-between gap-3">
            <div>
              <h1 className="font-display text-2xl text-foreground sm:text-[1.75rem]">My results</h1>
              {viewer.clinicName && <p className="mt-0.5 text-sm text-muted-foreground">{viewer.clinicName}</p>}
            </div>
            <Button asChild variant="outline" size="sm">
              <Link href="/my/link">
                <Link2 /> Link another record
              </Link>
            </Button>
          </header>
          <EmptyState
            icon={Stethoscope}
            title="No results yet"
            description="Your results appear here after your clinic screens your eyes."
          />
        </>
      ) : (
        <PatientResults results={results} clinicFallback={viewer.clinicName} />
      )}

      <SafetyDisclaimer />
    </div>
  );
}
