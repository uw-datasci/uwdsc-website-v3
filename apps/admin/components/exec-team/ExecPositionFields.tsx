"use client";

import {
  Badge,
  Label,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@uwdsc/ui";
import type { ExecPositionOption, SubteamOption } from "@uwdsc/common/types";
import {
  ACCESS_LABELS,
  groupPositionsBySubteam,
  resolvePosition,
  type PositionFieldValues,
} from "@/lib/utils/execTeam";

interface ExecPositionFieldsProps {
  readonly value: PositionFieldValues;
  readonly onChange: (next: PositionFieldValues) => void;
  readonly positions: ExecPositionOption[];
  readonly subteams: SubteamOption[];
  readonly disabled?: boolean;
}

/**
 * The position is the only thing a president sets. Its subteam and the access level it
 * grants are shown read-only; a subteam picker appears only for positions without one.
 */
export function ExecPositionFields({
  value,
  onChange,
  positions,
  subteams,
  disabled,
}: ExecPositionFieldsProps) {
  const groups = groupPositionsBySubteam(positions, subteams);
  const position = positions.find((p) => p.id === value.positionId);
  const needsSubteam = position !== undefined && position.subteam_id === null;
  const resolved = resolvePosition(value, positions, subteams);

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label>Position</Label>
        <Select
          disabled={disabled}
          value={value.positionId === null ? undefined : String(value.positionId)}
          onValueChange={(v) => onChange({ positionId: Number(v), subteamId: value.subteamId })}
        >
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Select a position" />
          </SelectTrigger>
          <SelectContent position="popper" className="max-h-72">
            {groups.map((g) => (
              <SelectGroup key={g.label}>
                <SelectLabel>{g.label}</SelectLabel>
                {g.positions.map((p) => (
                  <SelectItem key={p.id} value={String(p.id)}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectGroup>
            ))}
          </SelectContent>
        </Select>
      </div>

      {needsSubteam ? (
        <div className="space-y-2">
          <Label>Subteam</Label>
          <Select
            disabled={disabled}
            value={value.subteamId === null ? undefined : String(value.subteamId)}
            onValueChange={(v) => onChange({ ...value, subteamId: Number(v) })}
          >
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Select a subteam" />
            </SelectTrigger>
            <SelectContent position="popper">
              {subteams.map((s) => (
                <SelectItem key={s.id} value={String(s.id)}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : null}

      {resolved ? (
        <div className="flex flex-wrap items-center gap-2 rounded-md bg-muted/50 px-3 py-2 text-sm">
          <span className="text-muted-foreground">Subteam</span>
          <span className="font-medium">{resolved.subteamName}</span>
          <span className="text-muted-foreground">· Access</span>
          <Badge variant={resolved.role === "exec" ? "secondary" : "default"}>
            {ACCESS_LABELS[resolved.role]}
          </Badge>
        </div>
      ) : null}
    </div>
  );
}
