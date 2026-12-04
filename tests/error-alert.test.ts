import { afterEach, describe, expect, it, vi } from "vitest";
import { buildErrorAlert } from "@/lib/ops/error-alert";

const MARKER = "ТЕКСТ-КОРИСТУВАЧА-МАРКЕР-9137";
const context = { routerKind: "App Router", routePath: "/runs/[id]", routeType: "render" };

function failure() {
  const error = new Error(`Не вдалося розібрати: ${MARKER}`);
  error.stack = [
    `Error: Не вдалося розібрати: ${MARKER}`,
    String.raw`    at parse (C:\Users\Someone\app\src\lib\ai\parse.ts:10:5)`,
    "    at run (/vercel/path0/.next/server/chunks/a.js:1:2)",
  ].join("\n");
  return Object.assign(error, { digest: "abc123" });
}

describe("повідомлення про помилку сервера", () => {
  it("містить середовище, маршрут-шаблон, назву, digest і рядки стеку", () => {
    const text = buildErrorAlert(failure(), { method: "GET", path: "/runs/42?x=1" }, context, {
      APP_ENV: "staging",
      VERCEL_GIT_COMMIT_SHA: "0123456789abcdef",
    });
    expect(text).toContain("Середовище: staging");
    expect(text).toContain("GET /runs/[id]");
    expect(text).toContain("Error, digest abc123");
    expect(text).toContain("коміт 0123456");
    expect(text).toContain("at parse (src/lib/ai/parse.ts:10:5)");
  });

  it("не містить тексту помилки, адреси запиту з id і query, імені користувача ОС", () => {
    const text = buildErrorAlert(failure(), { method: "GET", path: "/runs/42?x=1" }, context, {});
    expect(text).not.toContain(MARKER);
    expect(text).not.toContain("/runs/42");
    expect(text).not.toContain("x=1");
    expect(text).not.toContain("Someone");
  });
});

describe("надсилання повідомлення про помилку", () => {
  const request = { method: "GET", path: "/x" };
  const context = { routerKind: "App Router", routePath: "/x", routeType: "route" };

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it("без TELEGRAM_* не звертається до мережі й пише в журнал, чого бракує, без значень", async () => {
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "");
    vi.stubEnv("TELEGRAM_CHAT_ID", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { sendErrorAlert } = await import("@/lib/ops/error-alert");

    await sendErrorAlert(new Error("x"), request, context);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("коли Telegram відповів помилкою, журнал містить лише код відповіді, а не токен", async () => {
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "TOKEN-МАРКЕР-5521");
    vi.stubEnv("TELEGRAM_CHAT_ID", "-100");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 400 }));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { sendErrorAlert } = await import("@/lib/ops/error-alert");

    await sendErrorAlert(new Error("y"), request, context);

    expect(warn).toHaveBeenCalledWith("error-alert: Telegram не прийняв повідомлення, HTTP 400");
    expect(JSON.stringify(warn.mock.calls)).not.toContain("TOKEN-МАРКЕР-5521");
  });
});
