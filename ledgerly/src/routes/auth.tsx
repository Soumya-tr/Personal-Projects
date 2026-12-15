import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ErrorNotice } from "@/components/error-notice";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — Ledgerly" },
      { name: "description", content: "Sign in to Ledgerly to see your spending reports and saving tips." },
      { property: "og:title", content: "Sign in — Ledgerly" },
      { property: "og:description", content: "Sign in to see your spending reports and saving tips." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<{ error: unknown; retry: () => void } | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate({ to: "/dashboard" }).catch((error: unknown) => {
        setFailure({ error, retry: () => { void openDashboard(); } });
      });
    });
  }, [navigate]);

  async function openDashboard() {
    setBusy(true);
    setFailure(null);
    try { await navigate({ to: "/dashboard" }); }
    catch (error) { setFailure({ error, retry: () => { void openDashboard(); } }); }
    finally { setBusy(false); }
  }

  async function submit(e?: React.FormEvent) {
    e?.preventDefault();
    setBusy(true);
    setFailure(null);
    try {
      const res = mode === "in"
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin + "/auth" } });
      if (res.error) throw res.error;
      if (res.data.session) await navigate({ to: "/dashboard" });
      else if (mode === "up") toast.success("Check your email to confirm your account.");
    } catch (error) {
      setFailure({ error, retry: () => { void submit(); } });
    } finally { setBusy(false); }
  }

  async function google() {
    setBusy(true);
    setFailure(null);
    try {
      const r = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin + "/auth" });
      if (r.error) throw r.error;
      if (!r.redirected) await navigate({ to: "/dashboard" });
    } catch (error) { setFailure({ error, retry: () => { void google(); } }); }
    finally { setBusy(false); }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm">
        <Link to="/" className="font-display text-3xl text-primary">Ledgerly</Link>
        <h1 className="mt-6 font-display text-2xl text-foreground">{mode === "in" ? "Welcome back" : "Create your account"}</h1>
        {failure && <div className="mt-4"><ErrorNotice error={failure.error} context={mode === "in" ? "signin" : "signup"} onRetry={failure.retry} busy={busy} /></div>}
        <form onSubmit={submit} className="mt-6 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pw">Password</Label>
            <Input id="pw" type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <Button type="submit" className="w-full" disabled={busy}>{mode === "in" ? "Sign in" : "Sign up"}</Button>
        </form>
        <Button variant="outline" className="mt-3 w-full" onClick={google} disabled={busy}>Continue with Google</Button>
        <Button variant="link" disabled={busy} className="mt-4 text-sm text-muted-foreground" onClick={() => { setFailure(null); setMode(mode === "in" ? "up" : "in"); }}>
          {mode === "in" ? "No account? Sign up" : "Have an account? Sign in"}
        </Button>
      </div>
    </div>
  );
}
