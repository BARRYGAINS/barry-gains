import { ArrowDownLeft, ArrowUpRight, Inbox } from "lucide-react";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { Badge } from "@/components/ui/badge";
import { KIND_LABELS, STATUS_LABELS, formatGNF, payoutLabel, type TransactionRow } from "@/lib/wallet";
import { cn } from "@/lib/utils";

export function StatusBadge({ status }: { status: TransactionRow["status"] }) {
  return (
    <Badge
      variant="outline"
      className={cn(
        "rounded-full border-transparent text-[10px] font-semibold",
        status === "valide" && "bg-success/15 text-success",
        status === "en_attente" && "bg-warning/15 text-warning",
        status === "rejete" && "bg-destructive/15 text-destructive",
      )}
    >
      {STATUS_LABELS[status]}
    </Badge>
  );
}

export function TransactionList({
  items,
  emptyText = "Aucune opération pour l'instant.",
}: {
  items: TransactionRow[];
  emptyText?: string;
}) {
  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border px-6 py-10 text-center">
        <Inbox className="size-7 text-muted-foreground" />
        <p className="text-sm text-muted-foreground">{emptyText}</p>
      </div>
    );
  }
  return (
    <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
      {items.map((t) => {
        const credit = t.direction === "credit";
        return (
          <li key={t.id} className="flex items-center gap-3 px-4 py-3.5">
            <span
              className={cn(
                "grid size-10 shrink-0 place-items-center rounded-xl",
                credit ? "bg-success/12 text-success" : "bg-accent text-primary-glow",
              )}
            >
              {credit ? <ArrowDownLeft className="size-5" /> : <ArrowUpRight className="size-5" />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">
                {KIND_LABELS[t.kind]}
                {t.payout_method ? ` · ${payoutLabel(t.payout_method)}` : ""}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {format(new Date(t.created_at), "d MMM yyyy, HH:mm", { locale: fr })}
                {t.description ? ` · ${t.description}` : ""}
              </p>
            </div>
            <div className="flex flex-col items-end gap-1">
              <span className={cn("text-sm font-bold tabular-nums", credit ? "text-success" : "text-foreground")}>
                {credit ? "+" : "−"}
                {formatGNF(t.amount)}
              </span>
              <StatusBadge status={t.status} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
