"use client";

import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { toast } from "sonner";
import {
  Button,
  Card,
  Input,
  ScrollArea,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@uwdsc/ui";
import type { ExecAlum } from "@uwdsc/common/types";
import { getExecAlumni } from "@/lib/api";

interface AlumniTabProps {
  readonly onReinstate: (alum: ExecAlum) => void;
  readonly refreshKey: number;
}

const headCell = "px-3 py-3 first:pl-4 last:pr-4";
const bodyCell = "px-3 py-2.5 align-middle first:pl-4 last:pr-4";

export function AlumniTab({ onReinstate, refreshKey }: AlumniTabProps) {
  const [search, setSearch] = useState("");
  const [alumni, setAlumni] = useState<ExecAlum[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        setLoading(true);
        const rows = await getExecAlumni(search);
        if (!cancelled) setAlumni(rows);
      } catch (err) {
        if (!cancelled)
          toast.error(err instanceof Error ? err.message : "Failed to load alumni");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [search, refreshKey]);

  return (
    <div className="flex flex-1 flex-col gap-3">
      <div className="relative">
        <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Search alumni..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="h-8 w-64 pl-8"
        />
      </div>

      <Card className="flex-1 overflow-hidden p-0">
        <ScrollArea className="h-full">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className={headCell}>Name</TableHead>
                <TableHead className={headCell}>Email</TableHead>
                <TableHead className={`w-28 ${headCell}`} />
              </TableRow>
            </TableHeader>
            <TableBody>
              {!loading && alumni.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={3} className="h-32 text-center text-muted-foreground">
                    {search ? "No alumni match your search." : "No alumni yet."}
                  </TableCell>
                </TableRow>
              ) : null}
              {alumni.map((a) => (
                <TableRow key={a.profile_id}>
                  <TableCell className={`font-medium ${bodyCell}`}>{a.full_name}</TableCell>
                  <TableCell className={`text-muted-foreground ${bodyCell}`}>
                    {a.email}
                  </TableCell>
                  <TableCell className={bodyCell}>
                    <Button size="sm" variant="outline" onClick={() => onReinstate(a)}>
                      Reinstate
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </ScrollArea>
      </Card>
    </div>
  );
}
