"use client";

import { useEffect, useMemo } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle, Loader2, RefreshCw } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DateTimePicker,
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
} from "@uwdsc/ui";
import type { Term } from "@uwdsc/common/types";
import {
  NEXT_TERM_SHIFT,
  formatTermCode,
  isDateWindowOpen,
  shiftTermCode,
} from "@uwdsc/common/utils";
import { createTermSchema, type CreateTermFormValues } from "@/lib/schemas/term";
import {
  EVENT_TIMEZONE_LABEL,
  formatDateTime,
  pickerValueToUtcIso,
  utcIsoToPickerValue,
} from "@/lib/utils/events";

interface TermsCardProps {
  readonly terms: Term[];
  readonly creating: boolean;
  readonly refreshing: boolean;
  readonly onCreate: (values: CreateTermFormValues) => Promise<Term>;
  readonly onRefresh: () => Promise<void>;
}

type TermStatus = "active" | "upcoming" | "past" | "inactive";

const STATUS_BADGE: Record<
  TermStatus,
  { label: string; variant: "default" | "secondary" | "outline" | "destructive" }
> = {
  active: { label: "Active", variant: "default" },
  upcoming: { label: "Upcoming", variant: "secondary" },
  past: { label: "Past", variant: "outline" },
  inactive: { label: "Not activated", variant: "destructive" },
};

function getTermStatus(term: Term, now: number): TermStatus {
  if (term.is_active) return "active";
  if (isDateWindowOpen(term.start_date, term.end_date, new Date(now))) return "inactive";
  if (term.start_date && Date.parse(term.start_date) > now) return "upcoming";
  return "past";
}

/** `is_active` only updates when a term row is written, so it drifts at rollover. */
function isActiveFlagStale(terms: Term[], now: number): boolean {
  return terms.some(
    (term) => term.is_active !== isDateWindowOpen(term.start_date, term.end_date, new Date(now))
  );
}

function addMonths(date: Date, months: number): Date {
  const next = new Date(date);
  next.setMonth(next.getMonth() + months);
  return next;
}

/**
 * Prefill from the latest term (terms arrive ordered by start date, newest
 * first): next season's code, starting the day after it ends, lasting 4 months.
 */
function nextTermDefaults(terms: Term[]): CreateTermFormValues {
  const latest = terms[0];
  if (!latest) return { code: "", start_date: "", end_date: "" };

  const start = new Date(Date.parse(latest.end_date) + 24 * 60 * 60 * 1000);
  return {
    code: shiftTermCode(latest.code, NEXT_TERM_SHIFT),
    start_date: start.toISOString(),
    end_date: addMonths(start, 4).toISOString(),
  };
}

function formatWindow(term: Term): string {
  const start = term.start_date ? formatDateTime(term.start_date) : "No start date";
  return `${start} – ${formatDateTime(term.end_date)}`;
}

export function TermsCard({
  terms,
  creating,
  refreshing,
  onCreate,
  onRefresh,
}: TermsCardProps) {
  const now = Date.now();
  const stale = isActiveFlagStale(terms, now);
  const defaults = useMemo(() => nextTermDefaults(terms), [terms]);

  const form = useForm<CreateTermFormValues>({
    resolver: zodResolver(createTermSchema),
    mode: "onChange",
    defaultValues: defaults,
  });

  useEffect(() => {
    form.reset(defaults);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaults]);

  const onSubmit = async (values: CreateTermFormValues) => {
    try {
      await onCreate(values);
    } catch {
      // onCreate already surfaced a toast; keep the form so nothing is lost.
    }
  };

  const refreshButton = (variant: "default" | "outline") => (
    <Button
      type="button"
      variant={variant}
      size="sm"
      className="rounded-md"
      disabled={refreshing}
      onClick={() => void onRefresh()}
    >
      {refreshing ? (
        <Loader2 className="mr-2 size-4 animate-spin" />
      ) : (
        <RefreshCw className="mr-2 size-4" />
      )}
      Refresh active term
    </Button>
  );

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4 pb-3">
        <div className="space-y-1.5">
          <CardTitle className="text-base">Terms</CardTitle>
          <CardDescription>
            Memberships, applications, onboarding and returning execs all follow the active
            term. The active term doesn&apos;t switch on its own when dates pass: refresh it on
            the first day of a new term.
          </CardDescription>
        </div>
        {!stale && refreshButton("outline")}
      </CardHeader>
      <CardContent className="space-y-6">
        {stale && (
          <div className="flex flex-col gap-3 rounded-md border border-destructive/30 bg-destructive/5 p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2 text-sm">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" />
              <span>
                The active term is out of date: its dates no longer match today. Refresh it so
                the site switches to the right term.
              </span>
            </div>
            {refreshButton("default")}
          </div>
        )}

        {terms.length === 0 ? (
          <p className="text-sm text-muted-foreground">No terms yet.</p>
        ) : (
          <ul className="divide-y rounded-md border">
            {terms.map((term) => {
              const badge = STATUS_BADGE[getTermStatus(term, now)];
              return (
                <li
                  key={term.id}
                  className="flex flex-col gap-1 px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="text-sm font-medium">
                      {formatTermCode(term.code)}{" "}
                      <span className="text-muted-foreground">({term.code})</span>
                    </p>
                    <p className="text-sm text-muted-foreground">{formatWindow(term)}</p>
                  </div>
                  <Badge variant={badge.variant}>{badge.label}</Badge>
                </li>
              );
            })}
          </ul>
        )}

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <h3 className="text-sm font-semibold">Create next term</h3>
              <p className="text-sm text-muted-foreground">
                Prefilled from the latest term. All times are in {EVENT_TIMEZONE_LABEL}. Set its
                application and returning exec dates below once it&apos;s active.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <FormField
                control={form.control}
                name="code"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Code</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="W27" maxLength={3} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              {(["start_date", "end_date"] as const).map((name) => (
                <FormField
                  key={name}
                  control={form.control}
                  name={name}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{name === "start_date" ? "Start date" : "End date"}</FormLabel>
                      <FormControl>
                        <DateTimePicker
                          value={field.value ? utcIsoToPickerValue(field.value) : ""}
                          onChange={(value) =>
                            field.onChange(value ? pickerValueToUtcIso(value) : "")
                          }
                          placeholder="MM/DD/YYYY HH:MM"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              ))}
            </div>
            <Button
              type="submit"
              className="rounded-md"
              disabled={!form.formState.isValid || creating}
            >
              {creating && <Loader2 className="mr-2 size-4 animate-spin" />}
              Create term
            </Button>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
