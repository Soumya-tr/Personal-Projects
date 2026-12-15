import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Upload, Trash2, Sparkles, LogOut, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { importStatement, getSavingsInsights } from "@/lib/budget.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ErrorNotice } from "@/components/error-notice";
import { userError, type ErrorContext } from "@/lib/user-errors";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Your budget — Ledgerly" },
      { name: "description", content: "Your spending reports across all banks and AI saving tips." },
      { property: "og:title", content: "Your budget — Ledgerly" },
      { property: "og:description", content: "Spending reports across all your banks." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Dashboard,
});

type Txn = { id: string; txn_date: string; description: string; amount: number; category: string; bank_name: string };
type Statement = { id: string; bank_name: string; file_name: string; transaction_count: number; created_at: string };
type Insights = { headline: string; tips: { title: string; detail: string; estimatedMonthlySavings: number }[] };

const COLORS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)", "var(--muted-foreground)"];
const fmt = (n: number) => n.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 });

function fileToBase64(file: File): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(",")[1] ?? "");
    r.onerror = rej;
    r.readAsDataURL(file);
  });
}

function Dashboard() {
  const qc = useQueryClient();
  const router = useRouter();
  const importFn = useServerFn(importStatement);
  const insightsFn = useServerFn(getSavingsInsights);
  const [bank, setBank] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [range, setRange] = useState("all");
  const [insights, setInsights] = useState<Insights | null>(null);
  const [thinking, setThinking] = useState(false);

  function showError(error: unknown, context: ErrorContext, retry: () => void) {
    const info = userError(error, context);
    toast.error(info.title, { description: info.detail, duration: 10000, action: {
      label: info.action,
      onClick: info.kind === "session" ? () => { void router.navigate({ to: "/auth" }); } : retry,
    } });
  }

  const txQ = useQuery({
    queryKey: ["transactions"],
    queryFn: async () => {
      const all: Txn[] = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase.from("transactions").select("id,txn_date,description,amount,category,bank_name").order("txn_date", { ascending: false }).range(from, from + 999);
        if (error) throw error;
        all.push(...(data as Txn[]).map((t) => ({ ...t, amount: Number(t.amount) })));
        if (data.length < 1000) break;
      }
      return all;
    },
  });
  const stQ = useQuery({
    queryKey: ["statements"],
    queryFn: async () => {
      const { data, error } = await supabase.from("statements").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return data as Statement[];
    },
  });

  const txns = useMemo(() => {
    const all = txQ.data ?? [];
    if (range === "all") return all;
    const cutoff = new Date();
    cutoff.setMonth(cutoff.getMonth() - Number(range));
    const c = cutoff.toISOString().slice(0, 10);
    return all.filter((t) => t.txn_date >= c);
  }, [txQ.data, range]);

  const r = useMemo(() => {
    const spend = txns.filter((t) => t.amount < 0 && t.category !== "Transfers");
    const income = txns.filter((t) => t.amount > 0 && t.category !== "Transfers").reduce((s, t) => s + t.amount, 0);
    const spent = spend.reduce((s, t) => s - t.amount, 0);
    const group = (key: (t: Txn) => string) => {
      const m = new Map<string, number>();
      spend.forEach((t) => m.set(key(t), (m.get(key(t)) ?? 0) - t.amount));
      return [...m.entries()].map(([name, value]) => ({ name, value: Math.round(value) })).sort((a, b) => b.value - a.value);
    };
    const byMonth = group((t) => t.txn_date.slice(0, 7)).sort((a, b) => a.name.localeCompare(b.name));
    return { spent, income, byCat: group((t) => t.category), byMonth, byBank: group((t) => t.bank_name), byMerchant: group((t) => t.description).slice(0, 10), months: Math.max(byMonth.length, 1) };
  }, [txns]);

  async function upload() {
    if (!file || !bank.trim()) { toast.error("Choose a file and enter the bank name."); return; }
    setUploading(true);
    try {
      const name = file.name.toLowerCase();
      let kind: "text" | "pdf" = "text";
      let content: string;
      if (name.endsWith(".pdf")) {
        kind = "pdf";
        content = await fileToBase64(file);
      } else if (name.endsWith(".xlsx") || name.endsWith(".xls")) {
        const wb = XLSX.read(await file.arrayBuffer());
        content = wb.SheetNames.flatMap((s) => {
          const sheet = wb.Sheets[s];
          return sheet ? [XLSX.utils.sheet_to_csv(sheet)] : [];
        }).join("\n\n");
      } else {
        content = await file.text();
      }
      const res = await importFn({ data: { bankName: bank.trim(), fileName: file.name, kind, content } });
      toast.success(`Imported ${res.count} transactions from ${bank}.`);
      setFile(null);
      setInsights(null);
      qc.invalidateQueries();
    } catch (e) {
      showError(e, "upload", () => { void upload(); });
    } finally {
      setUploading(false);
    }
  }

  async function removeStatement(id: string) {
    try {
      const { error } = await supabase.from("statements").delete().eq("id", id);
      if (error) throw error;
      setInsights(null);
      qc.invalidateQueries();
    } catch (error) { showError(error, "delete", () => { void removeStatement(id); }); }
  }

  async function askAi() {
    setThinking(true);
    try {
      const summary = [
        `Period: ${r.months} month(s). Total spent ${fmt(r.spent)}, income ${fmt(r.income)}.`,
        `By category: ${r.byCat.map((c) => `${c.name} ${c.value}`).join(", ")}`,
        `Top merchants: ${r.byMerchant.map((c) => `${c.name} ${c.value}`).join(", ")}`,
        `By month: ${r.byMonth.map((c) => `${c.name} ${c.value}`).join(", ")}`,
        `Recurring-looking charges: ${recurring(txns).join(", ") || "none"}`,
      ].join("\n");
      setInsights(await insightsFn({ data: { summary } }));
    } catch (e) {
      showError(e, "tips", () => { void askAi(); });
    } finally {
      setThinking(false);
    }
  }

  const empty = (txQ.data?.length ?? 0) === 0;

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <span className="font-display text-2xl text-primary">Ledgerly</span>
          <Button variant="ghost" size="sm" onClick={async () => {
            await qc.cancelQueries();
            qc.clear();
            await supabase.auth.signOut();
            router.navigate({ to: "/auth", replace: true });
          }}>
            <LogOut className="mr-2 h-4 w-4" /> Sign out
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-6 py-10">
        <Card>
          <CardHeader><CardTitle className="font-display text-xl">Add a statement</CardTitle></CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-[1fr_1.5fr_auto] md:items-end">
            <div className="space-y-1.5">
              <Label htmlFor="bank">Bank or card name</Label>
              <Input id="bank" placeholder="e.g. HDFC, Chase, Amex" value={bank} onChange={(e) => setBank(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="file">Statement file (CSV, Excel or PDF)</Label>
              <Input id="file" type="file" accept=".csv,.txt,.xlsx,.xls,.pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            </div>
            <Button onClick={upload} disabled={uploading}>
              {uploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
              {uploading ? "Reading…" : "Upload"}
            </Button>
          </CardContent>
        </Card>

        {stQ.data && stQ.data.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {stQ.data.map((s) => (
              <span key={s.id} className="inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1 text-sm">
                <strong className="text-foreground">{s.bank_name}</strong>
                <span className="text-muted-foreground">{s.file_name} · {s.transaction_count}</span>
                <button aria-label="Remove statement" onClick={() => removeStatement(s.id)} className="text-muted-foreground hover:text-destructive">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </span>
            ))}
          </div>
        )}

        {txQ.isError || stQ.isError ? (
          <ErrorNotice error={txQ.error ?? stQ.error} context="reports" busy={txQ.isFetching || stQ.isFetching} onRetry={() => {
            if (userError(txQ.error ?? stQ.error).kind === "session") { void router.navigate({ to: "/auth" }); }
            else { void txQ.refetch(); void stQ.refetch(); }
          }} />
        ) : txQ.isLoading || stQ.isLoading ? (
          <p className="text-muted-foreground">Loading…</p>
        ) : empty ? (
          <div className="rounded-xl border border-dashed p-16 text-center text-muted-foreground">
            Upload your first statement to see your reports.
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between">
              <h2 className="font-display text-3xl text-foreground">Your spending</h2>
              <Select value={range} onValueChange={setRange}>
                <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">Last month</SelectItem>
                  <SelectItem value="3">Last 3 months</SelectItem>
                  <SelectItem value="6">Last 6 months</SelectItem>
                  <SelectItem value="12">Last 12 months</SelectItem>
                  <SelectItem value="all">All time</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-4 md:grid-cols-4">
              <Stat label="Total spent" value={fmt(r.spent)} />
              <Stat label="Income" value={fmt(r.income)} />
              <Stat label="Net" value={fmt(r.income - r.spent)} tone={r.income - r.spent >= 0 ? "good" : "bad"} />
              <Stat label="Avg / month" value={fmt(r.spent / r.months)} />
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              <Card>
                <CardHeader><CardTitle className="text-base">By category</CardTitle></CardHeader>
                <CardContent className="flex items-center gap-4">
                  <div className="h-56 w-1/2">
                    <ResponsiveContainer>
                      <PieChart>
                        <Pie data={r.byCat} dataKey="value" nameKey="name" innerRadius={50} outerRadius={90} strokeWidth={2} stroke="var(--card)">
                          {r.byCat.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                        </Pie>
                        <Tooltip formatter={(v: number) => fmt(v)} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <ul className="w-1/2 space-y-1.5 text-sm">
                    {r.byCat.slice(0, 8).map((c, i) => (
                      <li key={c.name} className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />{c.name}</span>
                        <span className="tabular-nums text-muted-foreground">{fmt(c.value)}</span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
              <Card>
                <CardHeader><CardTitle className="text-base">By month</CardTitle></CardHeader>
                <CardContent className="h-64">
                  <ResponsiveContainer>
                    <BarChart data={r.byMonth}>
                      <CartesianGrid vertical={false} stroke="var(--border)" />
                      <XAxis dataKey="name" fontSize={12} stroke="var(--muted-foreground)" />
                      <YAxis fontSize={12} stroke="var(--muted-foreground)" />
                      <Tooltip formatter={(v: number) => fmt(v)} />
                      <Bar dataKey="value" fill="var(--primary)" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
              <Card>
                <CardHeader><CardTitle className="text-base">Top merchants</CardTitle></CardHeader>
                <CardContent><RankList items={r.byMerchant} /></CardContent>
              </Card>
              <Card>
                <CardHeader><CardTitle className="text-base">By bank</CardTitle></CardHeader>
                <CardContent><RankList items={r.byBank} /></CardContent>
              </Card>
            </div>

            <Card className="border-primary/30 bg-secondary">
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="font-display text-xl">Where you can save</CardTitle>
                <Button onClick={askAi} disabled={thinking}>
                  {thinking ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}
                  {insights ? "Refresh tips" : "Get AI tips"}
                </Button>
              </CardHeader>
              <CardContent>
                {!insights ? (
                  <p className="text-sm text-muted-foreground">Get personalized suggestions based on the spending shown above.</p>
                ) : (
                  <div className="space-y-4">
                    <p className="text-foreground">{insights.headline}</p>
                    <div className="grid gap-3 md:grid-cols-2">
                      {insights.tips.map((t) => (
                        <div key={t.title} className="rounded-lg border bg-card p-4">
                          <div className="flex items-start justify-between gap-2">
                            <h4 className="font-semibold text-foreground">{t.title}</h4>
                            {t.estimatedMonthlySavings > 0 && (
                              <span className="shrink-0 rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground">~{fmt(t.estimatedMonthlySavings)}/mo</span>
                            )}
                          </div>
                          <p className="mt-1 text-sm text-muted-foreground">{t.detail}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle className="text-base">Recent transactions</CardTitle></CardHeader>
              <CardContent className="max-h-96 overflow-auto">
                <table className="w-full text-sm">
                  <tbody>
                    {txns.slice(0, 200).map((t) => (
                      <tr key={t.id} className="border-b last:border-0">
                        <td className="py-2 pr-3 tabular-nums text-muted-foreground">{t.txn_date}</td>
                        <td className="py-2 pr-3 text-foreground">{t.description}</td>
                        <td className="py-2 pr-3 text-muted-foreground">{t.category}</td>
                        <td className="py-2 pr-3 text-muted-foreground">{t.bank_name}</td>
                        <td className={`py-2 text-right tabular-nums ${t.amount < 0 ? "text-foreground" : "text-primary"}`}>{t.amount.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </>
        )}
      </main>
    </div>
  );
}

function recurring(txns: Txn[]) {
  const m = new Map<string, Set<string>>();
  txns.filter((t) => t.amount < 0).forEach((t) => {
    const k = `${t.description}|${Math.round(-t.amount)}`;
    if (!m.has(k)) m.set(k, new Set());
    m.get(k)?.add(t.txn_date.slice(0, 7));
  });
  return [...m.entries()].filter(([, s]) => s.size >= 2).map(([k]) => k.replace("|", " ")).slice(0, 20);
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "good" | "bad" }) {
  return (
    <div className="rounded-xl border bg-card p-5">
      <p className="text-xs uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className={`mt-2 font-display text-3xl tabular-nums ${tone === "bad" ? "text-destructive" : tone === "good" ? "text-primary" : "text-foreground"}`}>{value}</p>
    </div>
  );
}

function RankList({ items }: { items: { name: string; value: number }[] }) {
  const max = items[0]?.value || 1;
  return (
    <ul className="space-y-2.5">
      {items.map((i) => (
        <li key={i.name} className="text-sm">
          <div className="flex justify-between"><span className="truncate text-foreground">{i.name}</span><span className="tabular-nums text-muted-foreground">{fmt(i.value)}</span></div>
          <div className="mt-1 h-1.5 rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${(i.value / max) * 100}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}
