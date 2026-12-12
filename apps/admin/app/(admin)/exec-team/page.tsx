"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Badge, Button, Spinner, Tabs, TabsContent, TabsList, TabsTrigger } from "@uwdsc/ui";
import type { ExecTeamRoster } from "@uwdsc/common/types";
import {
  AlumniTab,
  CurrentTeamTab,
  ExecRoleDialog,
  TermsTab,
  type ExecRolePerson,
} from "@/components/exec-team";
import { getExecTeamRoster } from "@/lib/api";
import type { PositionFieldValues } from "@/lib/utils/execTeam";

interface DialogState {
  title: string;
  description?: string;
  submitLabel: string;
  person: ExecRolePerson | null;
  initialValues: PositionFieldValues;
}

const EMPTY_VALUES: PositionFieldValues = { positionId: null, subteamId: null };

export default function ExecTeamPage() {
  const [roster, setRoster] = useState<ExecTeamRoster | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const load = useCallback(async () => {
    try {
      setError(null);
      setRoster(await getExecTeamRoster());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load the exec team");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const refresh = () => {
    setRefreshKey((k) => k + 1);
    load();
  };

  const counts = useMemo(() => {
    const team = roster?.team ?? [];
    return {
      pres: team.filter((m) => m.role === "pres").length,
      admin: team.filter((m) => m.role === "admin").length,
      exec: team.filter((m) => m.role === "exec").length,
    };
  }, [roster]);

  if (error) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8">
        <p className="text-sm text-destructive">{error}</p>
        <Button variant="outline" size="sm" onClick={load}>
          Try again
        </Button>
      </div>
    );
  }

  if (!roster) {
    return (
      <div className="flex flex-1 items-center justify-center p-8">
        <Spinner />
      </div>
    );
  }

  return (
    <div className="mt-8 flex h-[calc(100vh-130px)] flex-col">
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="mb-1 text-3xl font-bold">Exec Team</h1>
          <p className="text-sm text-muted-foreground">
            Assign each person a position. Their subteam and access follow from it, and changes
            save immediately, including on the public team page.
          </p>
        </div>
        <div className="flex gap-2">
          <Badge variant="outline">{counts.pres} Presidents</Badge>
          <Badge variant="outline">{counts.admin} VPs</Badge>
          <Badge variant="outline">{counts.exec} Execs</Badge>
        </div>
      </div>

      <Tabs defaultValue="current" className="flex flex-1 flex-col">
        <TabsList className="mb-3">
          <TabsTrigger value="current">Current team ({roster.team.length})</TabsTrigger>
          <TabsTrigger value="alumni">Alumni</TabsTrigger>
          <TabsTrigger value="terms">Terms</TabsTrigger>
        </TabsList>

        <TabsContent value="current" className="flex flex-1 flex-col">
          <CurrentTeamTab
            roster={roster}
            onChanged={refresh}
            onAdd={() =>
              setDialog({
                title: "Add to exec team",
                description: "Search for a member or alum, then choose their position.",
                submitLabel: "Add",
                person: null,
                initialValues: EMPTY_VALUES,
              })
            }
            onEdit={(m) =>
              setDialog({
                title: "Change position",
                submitLabel: "Save",
                person: m,
                initialValues: { positionId: m.position_id, subteamId: m.subteam_id },
              })
            }
          />
        </TabsContent>

        <TabsContent value="alumni" className="flex flex-1 flex-col">
          <AlumniTab
            refreshKey={refreshKey}
            onReinstate={(a) =>
              setDialog({
                title: "Reinstate to exec team",
                description: "Choose the position they're returning to.",
                submitLabel: "Reinstate",
                person: a,
                initialValues: EMPTY_VALUES,
              })
            }
          />
        </TabsContent>

        <TabsContent value="terms" className="flex flex-1 flex-col">
          <TermsTab />
        </TabsContent>
      </Tabs>

      <ExecRoleDialog
        open={dialog !== null}
        onOpenChange={(open) => !open && setDialog(null)}
        title={dialog?.title ?? ""}
        description={dialog?.description}
        submitLabel={dialog?.submitLabel ?? "Save"}
        person={dialog?.person ?? null}
        initialValues={dialog?.initialValues ?? EMPTY_VALUES}
        positions={roster.positions}
        subteams={roster.subteams}
        onSaved={refresh}
      />
    </div>
  );
}
