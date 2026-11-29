"use client";

import { useEffect, useState } from "react";
import { Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
} from "@uwdsc/ui";
import { ADMIN_ROLES } from "@uwdsc/common/constants";
import type { ExecPositionOption, Member, SubteamOption } from "@uwdsc/common/types";
import { getAllProfiles, updateExecTeam } from "@/lib/api";
import { resolvePosition, type PositionFieldValues } from "@/lib/utils/execTeam";
import { ExecPositionFields } from "./ExecPositionFields";

export interface ExecRolePerson {
  profile_id: string;
  full_name: string;
  email: string | null;
}

interface ExecRoleDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly title: string;
  readonly description?: string;
  readonly submitLabel: string;
  readonly person: ExecRolePerson | null;
  readonly initialValues: PositionFieldValues;
  readonly positions: ExecPositionOption[];
  readonly subteams: SubteamOption[];
  readonly onSaved: () => void;
}

function memberName(m: Member): string {
  return [m.first_name, m.last_name].filter(Boolean).join(" ") || m.email || "Unknown";
}

/**
 * Set one person's position, saving immediately. Their subteam and access level follow
 * from it. With no `person`, it starts with a member search so the president can add
 * someone new.
 */
export function ExecRoleDialog({
  open,
  onOpenChange,
  title,
  description,
  submitLabel,
  person,
  initialValues,
  positions,
  subteams,
  onSaved,
}: ExecRoleDialogProps) {
  const [values, setValues] = useState<PositionFieldValues>(initialValues);
  const [picked, setPicked] = useState<ExecRolePerson | null>(person);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Member[]>([]);
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setValues(initialValues);
    setPicked(person);
    setQuery("");
    setResults([]);
  }, [open, person, initialValues]);

  useEffect(() => {
    if (person || picked) return;
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      return;
    }

    let cancelled = false;
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const members = await getAllProfiles({ searchQuery: q });
        if (!cancelled) setResults(members.filter((m) => !ADMIN_ROLES.has(m.user_role ?? "")));
      } catch {
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, person, picked]);

  const resolved = resolvePosition(values, positions, subteams);

  const handleSave = async () => {
    if (!picked || !resolved) return;

    try {
      setSaving(true);
      await updateExecTeam({
        assign: [
          {
            profile_id: picked.profile_id,
            position_id: resolved.position.id,
            subteam_id: resolved.subteamId,
          },
        ],
        retire: [],
      });
      toast.success(`Saved ${picked.full_name}`);
      onOpenChange(false);
      onSaved();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : null}
        </DialogHeader>

        {picked ? (
          <div className="flex items-center justify-between rounded-md border px-3 py-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{picked.full_name}</p>
              <p className="truncate text-xs text-muted-foreground">{picked.email}</p>
            </div>
            {person ? null : (
              <Button variant="ghost" size="sm" onClick={() => setPicked(null)}>
                Change
              </Button>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            <Label htmlFor="exec-person-search">Person</Label>
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="exec-person-search"
                autoFocus
                placeholder="Search members by name or email..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="pl-8"
              />
            </div>
            <div className="max-h-56 overflow-y-auto rounded-md border">
              {searching ? (
                <p className="px-3 py-2 text-sm text-muted-foreground">Searching...</p>
              ) : results.length === 0 ? (
                <p className="px-3 py-2 text-sm text-muted-foreground">
                  {query.trim().length < 2
                    ? "Type at least 2 characters."
                    : "No matching members."}
                </p>
              ) : (
                results.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className="flex w-full flex-col items-start px-3 py-2 text-left hover:bg-muted"
                    onClick={() =>
                      setPicked({ profile_id: m.id, full_name: memberName(m), email: m.email })
                    }
                  >
                    <span className="text-sm font-medium">{memberName(m)}</span>
                    <span className="text-xs text-muted-foreground">
                      {m.email}
                      {m.user_role === "alum" ? " · alum" : ""}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        <ExecPositionFields
          value={values}
          onChange={setValues}
          positions={positions}
          subteams={subteams}
          disabled={saving}
        />

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={saving || !picked || !resolved}>
            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            {submitLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
