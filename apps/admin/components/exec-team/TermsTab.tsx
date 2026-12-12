"use client";

import { useEffect, useMemo } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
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
  Spinner,
} from "@uwdsc/ui";
import type { Term } from "@uwdsc/common/types";
import { NEXT_TERM_SHIFT, formatTermCode, shiftTermCode } from "@uwdsc/common/utils";
import { useTerms } from "@/hooks/useTerms";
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
  readonly onCreate: (values: CreateTermFormValues) => Promise<Term>;
}

type TermStatus = "active" | "upcoming" | "past";

const STATUS_BADGE: Record<
  TermStatus,
  { label: string; variant: "default" | "secondary" | "outline" | "destructive" }
> = {
  active: { label: "Active", variant: "default" },
  upcoming: { label: "Upcoming", variant: "secondary" },
  past: { label: "Past", variant: "outline" },
};

function getTermStatus(term: Term, now: number): TermStatus {
  if (term.is_active) return "active";
  if (term.start_date && Date.parse(term.start_date) > now) return "upcoming";
  return "past";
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

function TermsCard({ terms, creating, onCreate }: TermsCardProps) {
  const now = Date.now();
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

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Terms</CardTitle>
        <CardDescription>
          Memberships, onboarding and the public team page follow the active term, which
          switches on its own when a term&apos;s start date arrives. Create the next term here
          before starting its hiring cycle in Recruiting.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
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
                Prefilled from the latest term. All times are in {EVENT_TIMEZONE_LABEL}. Its
                application dates are set in Recruiting once a hiring cycle targets it.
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

/** President-only list of terms with a form to create the next one. */
export function TermsTab() {
  const { loadState, load, create, creating } = useTerms();

  if (loadState.status === "loading") {
    return (
      <div className="flex flex-1 items-center justify-center p-8">
        <Spinner />
      </div>
    );
  }

  if (loadState.status === "error") {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8">
        <p className="text-sm text-destructive">{loadState.message}</p>
        <Button variant="outline" size="sm" onClick={() => void load()}>
          Try again
        </Button>
      </div>
    );
  }

  return <TermsCard terms={loadState.terms} creating={creating} onCreate={create} />;
}
