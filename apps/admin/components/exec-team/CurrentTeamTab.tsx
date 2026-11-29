"use client";

import { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  MoreVertical,
  Pencil,
  Search,
  UserMinus,
  UserPlus,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  Checkbox,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Input,
  ScrollArea,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@uwdsc/ui";
import type { ExecTeamMember, ExecTeamRoster } from "@uwdsc/common/types";
import { useAuth } from "@/contexts/AuthContext";
import { ACCESS_LABELS, groupTeamBySubteam, resolvePosition } from "@/lib/utils/execTeam";
import { RetireDialog } from "./RetireDialog";

interface CurrentTeamTabProps {
  readonly roster: ExecTeamRoster;
  readonly onEdit: (member: ExecTeamMember) => void;
  readonly onAdd: () => void;
  readonly onChanged: () => void;
}

const headCell = "px-3 py-3 first:pl-4 last:pr-4";
const bodyCell = "px-3 py-2.5 align-middle first:pl-4 last:pr-4";

export function CurrentTeamTab({ roster, onEdit, onAdd, onChanged }: CurrentTeamTabProps) {
  const { user } = useAuth();
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [retiring, setRetiring] = useState<ExecTeamMember[]>([]);
  const [collapsed, setCollapsed] = useState<Set<number>>(new Set());

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return roster.team;
    return roster.team.filter(
      (m) =>
        m.full_name.toLowerCase().includes(q) ||
        (m.email ?? "").toLowerCase().includes(q) ||
        (m.position_name ?? "").toLowerCase().includes(q)
    );
  }, [roster.team, search]);

  const groups = useMemo(
    () => groupTeamBySubteam(filtered, roster.subteams),
    [filtered, roster.subteams]
  );

  // A search shows every match, so collapsed subteams open while one is active.
  const isCollapsed = (subteamId: number) => !search.trim() && collapsed.has(subteamId);
  const allCollapsed = groups.length > 0 && groups.every((g) => collapsed.has(g.subteam.id));

  const toggleCollapsed = (subteamId: number) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(subteamId)) next.delete(subteamId);
      else next.add(subteamId);
      return next;
    });
  };

  // Flags access that was set outside this page and doesn't match the person's position.
  const accessMismatch = (m: ExecTeamMember) => {
    const expected = resolvePosition(
      { positionId: m.position_id, subteamId: m.subteam_id },
      roster.positions,
      roster.subteams
    )?.role;
    if (!expected || expected === m.role) return null;
    return (
      <p
        className="mt-1 text-xs text-amber-600 dark:text-amber-400"
        title="Their access was set outside this page. Saving their position fixes it."
      >
        Position grants {ACCESS_LABELS[expected]}
      </p>
    );
  };

  // Your own row is read-only here: another president has to change it.
  const isSelf = (m: ExecTeamMember) => m.profile_id === user?.id;
  const selectable = filtered.filter((m) => !isSelf(m));

  const selectedMembers = roster.team.filter((m) => selected.has(m.profile_id) && !isSelf(m));
  const allVisibleSelected =
    selectable.length > 0 && selectable.every((m) => selected.has(m.profile_id));

  const toggle = (ids: string[], on: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev);
      for (const id of ids) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  };

  const handleDone = () => {
    setSelected(new Set());
    onChanged();
  };

  return (
    <div className="flex flex-1 flex-col gap-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search name, email, position..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-8 w-64 pl-8"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedMembers.length > 0 ? (
            <>
              <span className="text-sm text-muted-foreground">
                {selectedMembers.length} selected
              </span>
              <Button
                size="sm"
                variant="destructive"
                onClick={() => setRetiring(selectedMembers)}
              >
                <UserMinus className="mr-1.5 h-3.5 w-3.5" />
                Retire selected
              </Button>
            </>
          ) : null}
          <Button
            size="sm"
            variant="ghost"
            disabled={groups.length === 0 || Boolean(search.trim())}
            onClick={() =>
              setCollapsed(allCollapsed ? new Set() : new Set(groups.map((g) => g.subteam.id)))
            }
          >
            {allCollapsed ? "Expand all" : "Collapse all"}
          </Button>
          <Button size="sm" onClick={onAdd}>
            <UserPlus className="mr-1.5 h-3.5 w-3.5" />
            Add person
          </Button>
        </div>
      </div>

      <Card className="flex-1 overflow-hidden p-0">
        <ScrollArea className="h-full">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className={`w-10 ${headCell}`}>
                  <Checkbox
                    aria-label="Select all"
                    checked={allVisibleSelected}
                    onCheckedChange={(c) =>
                      toggle(
                        selectable.map((m) => m.profile_id),
                        c === true
                      )
                    }
                  />
                </TableHead>
                <TableHead className={`min-w-[220px] ${headCell}`}>Name</TableHead>
                <TableHead className={`min-w-[180px] ${headCell}`}>Position</TableHead>
                <TableHead className={`w-[130px] ${headCell}`}>Access</TableHead>
                <TableHead className={`w-[110px] ${headCell}`}>Membership</TableHead>
                <TableHead className={`w-12 ${headCell}`} />
              </TableRow>
            </TableHeader>
            <TableBody>
              {groups.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-32 text-center text-muted-foreground">
                    {search ? "No one matches your search." : "No one is on the exec team."}
                  </TableCell>
                </TableRow>
              ) : null}

              {groups.flatMap(({ subteam, members }) => [
                <TableRow key={`group-${subteam.id}`} className="bg-muted/40 hover:bg-muted/40">
                  <TableCell colSpan={6} className="p-0">
                    <button
                      type="button"
                      aria-expanded={!isCollapsed(subteam.id)}
                      onClick={() => toggleCollapsed(subteam.id)}
                      className="flex w-full items-center gap-1.5 px-4 py-1.5 text-left text-xs font-semibold uppercase"
                    >
                      {isCollapsed(subteam.id) ? (
                        <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                      )}
                      {subteam.name}
                      <span className="font-normal text-muted-foreground">
                        {members.length}
                      </span>
                    </button>
                  </TableCell>
                </TableRow>,
                ...(isCollapsed(subteam.id) ? [] : members).map((m) => (
                  <TableRow
                    key={m.profile_id}
                    data-state={selected.has(m.profile_id) ? "selected" : undefined}
                  >
                    <TableCell className={bodyCell}>
                      {isSelf(m) ? null : (
                        <Checkbox
                          aria-label={`Select ${m.full_name}`}
                          checked={selected.has(m.profile_id)}
                          onCheckedChange={(c) => toggle([m.profile_id], c === true)}
                        />
                      )}
                    </TableCell>
                    <TableCell className={bodyCell}>
                      <p className="font-medium">
                        {m.full_name}
                        {isSelf(m) ? (
                          <Badge variant="outline" className="ml-2 align-middle">
                            You
                          </Badge>
                        ) : null}
                      </p>
                      <p className="text-xs text-muted-foreground">{m.email}</p>
                    </TableCell>
                    <TableCell className={bodyCell}>
                      {m.position_name ?? (
                        <span className="text-xs text-muted-foreground">
                          No position · hidden from website
                        </span>
                      )}
                    </TableCell>
                    <TableCell className={bodyCell}>
                      <Badge variant={m.role === "exec" ? "secondary" : "default"}>
                        {ACCESS_LABELS[m.role]}
                      </Badge>
                      {accessMismatch(m)}
                    </TableCell>
                    <TableCell className={bodyCell}>
                      {m.has_paid ? (
                        <Badge variant="outline">Paid</Badge>
                      ) : (
                        <Badge variant="outline" className="text-muted-foreground">
                          Unpaid
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className={bodyCell}>
                      {isSelf(m) ? (
                        <span
                          className="text-xs text-muted-foreground"
                          title="Another president has to change your role."
                        >
                          Read-only
                        </span>
                      ) : (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`Actions for ${m.full_name}`}
                            >
                              <MoreVertical className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onSelect={() => onEdit(m)}>
                              <Pencil className="mr-2 h-4 w-4" />
                              Change position
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              className="text-destructive focus:text-destructive"
                              onSelect={() => setRetiring([m])}
                            >
                              <UserMinus className="mr-2 h-4 w-4" />
                              Retire
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}
                    </TableCell>
                  </TableRow>
                )),
              ])}
            </TableBody>
          </Table>
        </ScrollArea>
      </Card>

      <RetireDialog
        members={retiring}
        onOpenChange={(open) => !open && setRetiring([])}
        onRetired={handleDone}
      />
    </div>
  );
}
