import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import demoClipMp4 from "@/assets/ledgerly-demo.mp4.asset.json";
import demoClipWebm from "@/assets/ledgerly-demo.webm.asset.json";
import demoPoster from "@/assets/ledgerly-demo-poster.jpg.asset.json";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Ledgerly — All your bank statements, one clear budget" },
      { name: "description", content: "Upload statements from any bank as CSV, Excel or PDF and get spending reports plus AI tips on where to save." },
      { property: "og:title", content: "Ledgerly — One clear budget from every bank" },
      { property: "og:description", content: "Upload statements from any bank and see where your money goes and how to save." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  const clip = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = clip.current;
    if (!video) return;
    video.muted = true;
    video.play().catch(() => undefined);
  }, []);

  return (
    <div className="min-h-screen bg-background">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <span className="font-display text-2xl text-primary">Ledgerly</span>
        <Button asChild variant="ghost"><Link to="/auth">Sign in</Link></Button>
      </header>
      <main className="mx-auto max-w-6xl px-6 pb-24 pt-16">
        <p className="text-sm uppercase tracking-[0.2em] text-accent-foreground">Every bank. One ledger.</p>
        <h1 className="mt-4 max-w-3xl font-display text-5xl leading-[1.05] text-foreground md:text-7xl">
          See where your money really goes.
        </h1>
        <p className="mt-6 max-w-xl text-lg text-muted-foreground">
          Drop in statements from all your banks and cards — CSV, Excel or PDF. Ledgerly reads them, sorts every
          expense, and shows you exactly where you can save.
        </p>
        <div className="mt-10 flex gap-3">
          <Button asChild size="lg"><Link to="/dashboard">Get started</Link></Button>
        </div>

        <section className="mt-20">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 className="font-display text-3xl text-foreground md:text-4xl">
              Two statements in, a clear picture out.
            </h2>
            <span className="text-sm text-muted-foreground">32 seconds</span>
          </div>
          <div className="mt-6 overflow-hidden rounded-2xl border bg-card shadow-xl">
            <video
              ref={clip}
              className="block h-auto w-full"
              poster={demoPoster.url}
              width={1280}
              height={872}
              autoPlay
              muted
              loop
              playsInline
              aria-label="Demo: upload a bank statement, watch the spending reports fill in, then ask where you can save."
            >
              <source src={demoClipWebm.url} type="video/webm" />
              <source src={demoClipMp4.url} type="video/mp4" />
            </video>
          </div>
          <p className="mt-3 text-sm text-muted-foreground">
            Filmed inside Ledgerly with two sample statements. Your own numbers stay in your account.
          </p>
        </section>

        <div className="mt-24 grid gap-px overflow-hidden rounded-xl border bg-border md:grid-cols-3">
          {[
            ["01", "Upload any statement", "Mix banks and formats. Each file is read and categorized automatically."],
            ["02", "Clear reports", "Spending by category, month, bank and merchant — all in one place."],
            ["03", "Save smarter", "AI-powered suggestions based on your actual spending habits."],
          ].map(([n, t, d]) => (
            <div key={n} className="bg-card p-8">
              <span className="font-display text-3xl text-primary">{n}</span>
              <h3 className="mt-4 text-lg font-semibold text-foreground">{t}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{d}</p>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
