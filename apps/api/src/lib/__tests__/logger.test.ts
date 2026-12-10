import { describe, expect, it } from "vitest";
import {
  currentContext,
  enrichContext,
  newRequestId,
  newTraceId,
  traceIdFrom,
  traceparentFor,
  withRequestContext,
} from "@/lib/logger";

describe("request correlation", () => {
  it("carries the context into nested calls without threading it through arguments", () => {
    const seen: (string | undefined)[] = [];
    const deepInAService = () => seen.push(currentContext()?.requestId);

    withRequestContext({ requestId: "req-1" }, () => {
      const oneLevel = () => deepInAService();
      oneLevel();
    });

    expect(seen).toEqual(["req-1"]);
  });

  it("keeps two concurrent requests apart", async () => {
    const run = (id: string) =>
      withRequestContext({ requestId: id }, async () => {
        await new Promise((resolve) => setTimeout(resolve, id === "a" ? 10 : 1));
        return currentContext()?.requestId;
      });

    await expect(Promise.all([run("a"), run("b")])).resolves.toEqual(["a", "b"]);
  });

  it("has no context outside a request, so worker lines still log", () => {
    expect(currentContext()).toBeUndefined();
  });

  it("adds the caller to a context already in flight", () => {
    withRequestContext({ requestId: "req-2" }, () => {
      enrichContext({ userId: "u1", role: "partnership" });
      expect(currentContext()).toMatchObject({ requestId: "req-2", userId: "u1", role: "partnership" });
    });
  });
});

describe("request ids", () => {
  it("accepts a well-formed inbound id so a trace started upstream is kept", () => {
    expect(newRequestId("7f3a9c21-0b4e-4c8a-9f21-5c7d8e1a2b3c")).toBe("7f3a9c21-0b4e-4c8a-9f21-5c7d8e1a2b3c");
    expect(newRequestId(["abc-12345678"])).toBe("abc-12345678");
  });

  it("generates one rather than trusting anything odd a client sent", () => {
    // Too short, and a header carrying an injection attempt or newline.
    for (const bad of ["short", "has spaces", "line\nbreak", "a".repeat(200), undefined]) {
      expect(newRequestId(bad)).toMatch(/^[0-9a-f-]{36}$/);
    }
  });
});

describe("W3C trace context", () => {
  it("extracts the trace id from a valid traceparent", () => {
    expect(traceIdFrom("00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01")).toBe(
      "4bf92f3577b34da6a3ce929d0e0e4736"
    );
  });

  it("rejects the all-zero trace id, which the spec defines as no trace", () => {
    expect(traceIdFrom("00-00000000000000000000000000000000-00f067aa0ba902b7-01")).toBeUndefined();
  });

  it("rejects malformed headers instead of propagating junk", () => {
    for (const bad of [
      "not-a-traceparent",
      "00-tooshort-00f067aa0ba902b7-01",
      "01-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01",
      "",
      undefined,
    ]) {
      expect(traceIdFrom(bad)).toBeUndefined();
    }
  });

  it("builds an outbound traceparent that keeps the trace and starts a new span", () => {
    const traceId = newTraceId();
    const header = traceparentFor(traceId);
    expect(header).toMatch(/^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/);
    expect(traceIdFrom(header)).toBe(traceId);
    // A second call is the same trace, a different span.
    expect(traceparentFor(traceId)).not.toBe(header);
  });

  it("generates trace ids of the right shape", () => {
    expect(newTraceId()).toMatch(/^[0-9a-f]{32}$/);
  });
});
