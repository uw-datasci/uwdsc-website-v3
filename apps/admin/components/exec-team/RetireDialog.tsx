"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@uwdsc/ui";
import type { ExecTeamMember } from "@uwdsc/common/types";
import { updateExecTeam } from "@/lib/api";
import { ACCESS_LABELS } from "@/lib/utils/execTeam";

interface RetireDialogProps {
  readonly members: ExecTeamMember[];
  readonly onOpenChange: (open: boolean) => void;
  readonly onRetired: () => void;
}

/** Confirm, then move everyone listed to `alum` in one transaction. */
export function RetireDialog({ members, onOpenChange, onRetired }: RetireDialogProps) {
  const [saving, setSaving] = useState(false);
  const count = members.length;

  const handleRetire = async () => {
    try {
      setSaving(true);
      await updateExecTeam({ assign: [], retire: members.map((m) => m.profile_id) });
      toast.success(`Retired ${count} ${count === 1 ? "person" : "people"}`);
      onOpenChange(false);
      onRetired();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to retire");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={count > 0} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            Retire {count} {count === 1 ? "person" : "people"}?
          </DialogTitle>
          <DialogDescription>
            They become alumni: they lose admin-app access right away and are removed from the
            public team page. You can reinstate them from the Alumni tab.
          </DialogDescription>
        </DialogHeader>

        <ul className="max-h-64 space-y-1 overflow-y-auto rounded-md bg-muted/50 p-3 text-sm">
          {members.map((m) => (
            <li key={m.profile_id} className="flex justify-between gap-3">
              <span className="truncate font-medium">{m.full_name}</span>
              <span className="shrink-0 text-muted-foreground">
                {m.position_name ?? ACCESS_LABELS[m.role]} · {m.subteam_name}
              </span>
            </li>
          ))}
        </ul>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={handleRetire} disabled={saving}>
            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Retire
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
