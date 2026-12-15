import { describe, expect, it } from "vitest";
import { classifyError } from "./user-errors";

describe("Error recovery classification", () => {
  it("classifies sign-in HTTP 503 as a temporary service failure", () => {
    expect(classifyError({ status: 503, message: "Service unavailable" })).toBe("unavailable");
  });
  it("recognizes raw 503 messages when no status is supplied", () => {
    expect(classifyError(new Error("Request failed with status 503"))).toBe("unavailable");
  });
  it("keeps wrong passwords distinct from a service outage", () => {
    expect(classifyError({ status: 400, code: "invalid_credentials" })).toBe("credentials");
  });
  it("routes expired sessions to sign-in recovery", () => {
    expect(classifyError({ status: 401 })).toBe("session");
  });
  it("classifies disconnected network errors", () => {
    expect(classifyError(new TypeError("Failed to fetch"))).toBe("network");
  });
});