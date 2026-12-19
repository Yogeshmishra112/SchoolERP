"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle2, Circle, Rocket } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GlassPanel } from "@/components/shared/glass-panel";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { useSetupChecklist, type SetupStep } from "@/lib/api/onboarding";
import { useAuth } from "@/lib/auth/auth-context";
import { cn } from "@/lib/utils";
import { errorMessage } from '@/lib/api/client'
import { ErrorState } from '@/components/shared/error-state'

function StepRow({ step, n }: { step: SetupStep; n: number }) {
  return (
    <li
      className={cn(
        "flex items-start gap-3 rounded-lg border p-3",
        step.done && "bg-muted/30",
      )}
    >
      {step.done ? (
        <CheckCircle2
          className="mt-0.5 size-5 shrink-0 text-emerald-600"
          aria-label="Done"
        />
      ) : (
        <Circle
          className="mt-0.5 size-5 shrink-0 text-muted-foreground"
          aria-label="Not done"
        />
      )}
      <div className="min-w-0 flex-1">
        <p className="font-medium">
          {n}. {step.title}
          {step.optional ? (
            <span className="ml-2 text-xs font-normal text-muted-foreground">
              (can wait)
            </span>
          ) : null}
        </p>
        <p className="text-sm text-muted-foreground">{step.detail}</p>
      </div>
      <Button
        size="sm"
        variant={step.done ? "ghost" : "outline"}
        render={<Link href={step.href} />}
        nativeButton={false}
        className="shrink-0"
      >
        {step.done ? "Open" : "Set up"}
        <ArrowRight data-icon="inline-end" />
      </Button>
    </li>
  );
}

export function GettingStartedPage() {
  const { hasPermission } = useAuth();
  const { data, isLoading, isError, error, refetch } = useSetupChecklist();
  if (!hasPermission("school.manage"))
    return (
      <EmptyState title="Only the school admin or principal can see the setup checklist." />
    );
  const required = data?.steps.filter((s) => !s.optional) ?? [];
  const later = data?.steps.filter((s) => s.optional) ?? [];
  const pct = data ? Math.round((data.done / data.total) * 100) : 0;
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Getting started"
        description="Everything a school sets up before its first day on the system. Steps tick themselves as the work is done."
      />
      <GlassPanel className="grid gap-3 p-4">
        {isError ? (
          <ErrorState description={errorMessage(error)} onRetry={() => void refetch()} />
        ) : isLoading || !data ? (
          <div className="h-40 animate-pulse rounded-xl bg-muted/50" />
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <Rocket className="size-5 text-primary" aria-hidden />
              <p className="font-medium">
                {data.ready
                  ? "All set: the school is ready to go live."
                  : `${data.done} of ${data.total} steps done`}
              </p>
              <div
                className="h-2 min-w-40 flex-1 overflow-hidden rounded-full bg-muted"
                role="progressbar"
                aria-valuenow={pct}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div
                  className="h-full rounded-full bg-primary transition-all"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <span className="text-sm tabular-nums text-muted-foreground">
                {pct}%
              </span>
            </div>
            <ol className="grid gap-2">
              {required.map((s, i) => (
                <StepRow key={s.key} step={s} n={i + 1} />
              ))}
            </ol>
            {later.length ? (
              <>
                <p className="mt-2 text-sm font-medium text-muted-foreground">
                  Can wait until after go-live
                </p>
                <ol className="grid gap-2">
                  {later.map((s, i) => (
                    <StepRow key={s.key} step={s} n={required.length + i + 1} />
                  ))}
                </ol>
              </>
            ) : null}
          </>
        )}
      </GlassPanel>
    </div>
  );
}

/** Dashboard strip for the admin until every required step is done. */
export function SetupBanner() {
  const { data } = useSetupChecklist();
  if (!data || data.ready) return null;
  const next = data.steps.find((s) => !s.optional && !s.done);
  return (
    <GlassPanel className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center">
      <Rocket className="size-5 shrink-0 text-primary" aria-hidden />
      <p className="flex-1 text-sm">
        <b>
          School setup: {data.done} of {data.total} done.
        </b>{" "}
        {next ? (
          <>
            Next: {next.title}. {next.detail}
          </>
        ) : null}
      </p>
      <Button
        size="sm"
        variant="outline"
        render={<Link href="/school-management/getting-started" />}
        nativeButton={false}
      >
        Getting started
        <ArrowRight data-icon="inline-end" />
      </Button>
    </GlassPanel>
  );
}
