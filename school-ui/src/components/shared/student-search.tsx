"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useStudentSearch, type ApiStudent } from "@/lib/api/students";

/** Type two letters of a name, admission no, father or mobile; pick from the matches. */
export function StudentSearch({ onPick }: { onPick: (s: ApiStudent) => void }) {
  const [q, setQ] = useState("");
  const found = useStudentSearch(q);
  return (
    <div className="grid gap-1.5">
      <div className="relative">
        <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
        <Input
          autoFocus
          className="pl-8"
          placeholder="Name, admission no, father or mobile"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      <div className="grid max-h-44 gap-1.5 overflow-y-auto">
        {(found.data?.items ?? []).map((s) => (
          <button
            key={s.id}
            type="button"
            className="rounded-md border px-2.5 py-1.5 text-left text-sm hover:bg-muted"
            onClick={() => onPick(s)}
          >
            <span className="font-medium">{s.name}</span>{" "}
            <span className="text-xs text-muted-foreground">
              {s.admissionNo} · {s.classLabel}
            </span>
          </button>
        ))}
      </div>
      {q.trim().length >= 2 && found.data && !found.data.items.length ? (
        <p className="text-xs text-muted-foreground">No student matches.</p>
      ) : null}
    </div>
  );
}
