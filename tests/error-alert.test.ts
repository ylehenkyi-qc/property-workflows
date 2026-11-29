import { describe, expect, it } from "vitest";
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
