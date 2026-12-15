export type ErrorKind = "unavailable" | "network" | "credentials" | "session" | "rate-limit" | "generic";
export type ErrorContext = "signin" | "signup" | "page" | "reports" | "upload" | "tips" | "delete";

export function classifyError(error: unknown): ErrorKind {
  const value = error && typeof error === "object" ? error as { status?: unknown; statusCode?: unknown; code?: unknown; message?: unknown } : {};
  const status = Number(value.status ?? value.statusCode);
  const message = `${value.code ?? ""} ${value.message ?? (typeof error === "string" ? error : "")}`.toLowerCase();
  if (status >= 500 || /\b50[234]\b|service unavailable|temporarily unavailable/.test(message)) return "unavailable";
  if (status === 429 || /rate.limit|too many requests/.test(message)) return "rate-limit";
  if (/invalid.login.credentials|invalid.credentials/.test(message)) return "credentials";
  if (status === 401 || /unauthorized|jwt expired|session expired|refresh.token/.test(message)) return "session";
  if (/failed to fetch|fetch failed|network|load failed|offline/.test(message)) return "network";
  return "generic";
}

export function userError(error: unknown, context: ErrorContext = "page") {
  const kind = classifyError(error);
  const fallback = {
    signin: "We couldn’t sign you in", signup: "We couldn’t create your account",
    page: "This page couldn’t load", reports: "Your reports couldn’t load",
    upload: "Your statement couldn’t be imported", tips: "Saving tips aren’t available right now",
    delete: "Your statement couldn’t be removed",
  }[context];
  if (kind === "unavailable") return { kind, title: "Ledgerly is temporarily unavailable", detail: "We can’t connect to your account right now. Please wait a moment, then try again.", action: "Try again" };
  if (kind === "network") return { kind, title: "We couldn’t connect", detail: "Check your internet connection, then try again.", action: "Try again" };
  if (kind === "credentials") return { kind, title: "Check your sign-in details", detail: "That email and password don’t match. Check both and try again.", action: "Try again" };
  if (kind === "session") return { kind, title: "Please sign in again", detail: "Your session has ended. Sign in again to continue.", action: "Sign in again" };
  if (kind === "rate-limit") return { kind, title: "Please wait a moment", detail: "There have been too many attempts. Wait a minute before trying again.", action: "Try again" };
  return { kind, title: fallback, detail: "Please try again. If it still doesn’t work, come back in a few minutes.", action: "Try again" };
}