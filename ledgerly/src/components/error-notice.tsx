import { AlertCircle, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { userError, type ErrorContext } from "@/lib/user-errors";

export function ErrorNotice({ error, context, onRetry, busy = false }: {
  error: unknown; context?: ErrorContext; onRetry: () => void; busy?: boolean;
}) {
  const info = userError(error, context);
  return (
    <section role="alert" className="space-y-3 rounded-lg border border-destructive/30 bg-background p-5 text-left">
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
        <div className="min-w-0">
          <h2 className="font-semibold text-foreground">{info.title}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{info.detail}</p>
        </div>
      </div>
      <Button variant="outline" onClick={onRetry} disabled={busy}>
        <RotateCw className={busy ? "animate-spin" : ""} />{busy ? "Trying again…" : info.action}
      </Button>
    </section>
  );
}