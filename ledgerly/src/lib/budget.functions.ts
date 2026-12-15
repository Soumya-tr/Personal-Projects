import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const CATEGORIES = [
  "Groceries", "Dining", "Shopping", "Transport", "Fuel", "Housing", "Utilities",
  "Subscriptions", "Entertainment", "Health", "Travel", "Education", "Insurance",
  "Fees & Charges", "Transfers", "Income", "Other",
] as const;

const uploadInput = z.object({
  bankName: z.string().min(1).max(80),
  fileName: z.string().min(1).max(200),
  kind: z.enum(["text", "pdf"]),
  content: z.string().min(1).max(15_000_000),
});

export const importStatement = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => uploadInput.parse(d))
  .handler(async ({ data, context }) => {
    const { aiObject, AiError } = await import("./ai.server");
    const schema = z.object({
      transactions: z.array(
        z.object({
          date: z.string(),
          description: z.string(),
          amount: z.number(),
          category: z.enum(CATEGORIES),
        }),
      ),
    });
    const system = `You extract bank/credit card statement transactions. Return every transaction row.
- date: ISO YYYY-MM-DD.
- description: short clean merchant/payee name.
- amount: NEGATIVE for money going out (purchases, debits, fees, payments to others), POSITIVE for money coming in (salary, refunds, deposits). For credit card statements, purchases are negative and card payments received are positive with category "Transfers".
- category: best fit from the allowed list.
Skip opening/closing balance lines and totals.`;
    const content =
      data.kind === "pdf"
        ? [
            { type: "text" as const, text: `Statement from ${data.bankName}. Extract transactions.` },
            { type: "file" as const, data: data.content, mediaType: "application/pdf" },
          ]
        : [{ type: "text" as const, text: `Statement from ${data.bankName} (file ${data.fileName}):\n\n${data.content.slice(0, 300_000)}` }];
    let parsed;
    try {
      parsed = await aiObject(schema, system, [{ role: "user", content }]);
    } catch (e) {
      throw new Error(e instanceof AiError ? e.message : "Could not read the statement.");
    }
    const rows = parsed.transactions.filter((t) => /^\d{4}-\d{2}-\d{2}$/.test(t.date) && Number.isFinite(t.amount));
    if (rows.length === 0) throw new Error("No transactions found in this file.");

    const { supabase, userId } = context;
    const { data: st, error } = await supabase
      .from("statements")
      .insert({ user_id: userId, bank_name: data.bankName, file_name: data.fileName, transaction_count: rows.length })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    const { error: e2 } = await supabase.from("transactions").insert(
      rows.map((r) => ({
        user_id: userId,
        statement_id: st.id,
        bank_name: data.bankName,
        txn_date: r.date,
        description: r.description.slice(0, 200),
        amount: Math.round(r.amount * 100) / 100,
        category: r.category,
      })),
    );
    if (e2) {
      await supabase.from("statements").delete().eq("id", st.id);
      throw new Error(e2.message);
    }
    return { count: rows.length };
  });

const insightsInput = z.object({ summary: z.string().min(1).max(20000) });

export const getSavingsInsights = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => insightsInput.parse(d))
  .handler(async ({ data }) => {
    const { aiObject, AiError } = await import("./ai.server");
    const schema = z.object({
      headline: z.string(),
      tips: z.array(
        z.object({
          title: z.string(),
          detail: z.string(),
          estimatedMonthlySavings: z.number(),
        }),
      ),
    });
    try {
      return await aiObject(
        schema,
        "You are a practical personal finance coach. Using the spending summary, give a one-sentence headline and 4-6 specific, actionable ways to save money, citing the actual merchants, categories and amounts. Estimate realistic monthly savings in the same currency units. Be concise and non-judgmental.",
        [{ role: "user", content: data.summary }],
      );
    } catch (e) {
      throw new Error(e instanceof AiError ? e.message : "Could not generate suggestions.");
    }
  });
