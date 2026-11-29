// Трекер помилок сервера без Sentry (WS11, трек B): Next.js викликає onRequestError на кожну необроблену помилку
// сервера, а ми шлемо КОРОТКЕ повідомлення в той самий Telegram-чат, що й алерт smoke: середовище, маршрут, назва
// помилки, digest, до 5 верхніх рядків стеку, деплой. Взято з
// https://github.com/koldovsky/2026-quitcode-11-devops-operations-hw/blob/main/materials/ops-kit/src/instrumentation.ts.example
// (логіку винесено в src/lib/ops, щоб її можна було протестувати).
//
// Що НЕ надсилаємо ніколи: заголовки запиту (там cookie сесії), тіло запиту, рядок запиту (?query) і error.message
// (може містити дані користувача, зокрема текст документа). Зі стеку беремо лише рядки «at …».
// Секрети — лише назви: TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID (змінні Vercel, без NEXT_PUBLIC_). Немає змінних —
// функція мовчки нічого не робить.

const TIMEOUT_MS = 2_500; // Telegram недоступний — повідомлення пропадає, відповідь користувачу не тримаємо
const SAME_ERROR_PAUSE_MS = 60_000; // та сама помилка на тому самому маршруті — не частіше разу на хвилину
const STACK_FRAMES = 5;
const lastSent = new Map<string, number>();

export type ErrorRequest = { path: string; method: string };
export type ErrorContext = { routerKind: string; routePath: string; routeType: string };

/**
 * Лише рядки «at …» зі стеку: заголовок «Назва: текст помилки» відрізаємо цілим, абсолютний шлях скорочуємо до
 * .next/…, src/… чи node_modules/… (щоб у чат не потрапило ім'я користувача ОС).
 */
export function stackFrames(error: unknown): string[] {
  if (!(error instanceof Error) || typeof error.stack !== "string") return [];
  const header = error.message ? `${error.name}: ${error.message}` : error.name;
  const body = error.stack.startsWith(header)
    ? error.stack.slice(header.length)
    : error.stack.split("\n").slice(header.split("\n").length).join("\n");
  return body
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.startsWith("at ") && /:\d+:\d+\)?$/.test(line))
    .map((line) => line.replace(/(?:[A-Za-z]:)?[\\/][^\s()]*?[\\/](\.next|src|node_modules)[\\/]/g, "$1/"))
    .map((line) => line.replaceAll("\\", "/"))
    .slice(0, STACK_FRAMES)
    .map((line) => line.slice(0, 160));
}

export function buildErrorAlert(
  error: unknown,
  request: ErrorRequest,
  context: ErrorContext,
  env: Record<string, string | undefined> = process.env,
): string {
  const name = error instanceof Error ? error.name : typeof error;
  const rawDigest = (error as { digest?: unknown } | null)?.digest;
  const digest = typeof rawDigest === "string" ? rawDigest.slice(0, 40) : "";
  const appEnv = env.APP_ENV ?? env.VERCEL_ENV ?? "local"; // APP_ENV=staging — змінна лише для гілки staging
  const branch = env.VERCEL_GIT_COMMIT_REF;
  const frames = stackFrames(error);
  return [
    "ПОМИЛКА СЕРВЕРА",
    `Середовище: ${appEnv}${branch ? ` (гілка ${branch})` : ""}`,
    // routePath — шаблон маршруту (/runs/[id]), без id і без ?query; request.path не беремо.
    `Маршрут: ${request.method} ${context.routePath} (${context.routeType}, ${context.routerKind})`,
    `Помилка: ${name}${digest ? `, digest ${digest}` : ""}`,
    `Деплой: ${env.VERCEL_DEPLOYMENT_ID ?? "?"}, коміт ${(env.VERCEL_GIT_COMMIT_SHA ?? "local").slice(0, 7)}`,
    ...(frames.length ? ["Стек (верхні рядки):", ...frames] : []),
  ].join("\n");
}

export async function sendErrorAlert(error: unknown, request: ErrorRequest, context: ErrorContext): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) {
    // Без значень: лише факт, чого бракує. Так у Vercel → Logs видно, чому повідомлення не пішло.
    console.warn("error-alert: TELEGRAM_BOT_TOKEN чи TELEGRAM_CHAT_ID не задано в цьому середовищі, повідомлення пропущено");
    return;
  }

  const rawDigest = (error as { digest?: unknown } | null)?.digest;
  const key = `${context.routePath}|${typeof rawDigest === "string" ? rawDigest : error instanceof Error ? error.name : typeof error}`;
  const now = Date.now();
  if (now - (lastSent.get(key) ?? 0) < SAME_ERROR_PAUSE_MS) return;
  lastSent.set(key, now);

  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text: buildErrorAlert(error, request, context) }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) console.warn(`error-alert: Telegram не прийняв повідомлення, HTTP ${response.status}`);
  } catch {
    // Текст помилки fetch не пишемо: він містить адресу запиту, а в ній — токен бота.
    console.warn("error-alert: не вдалося надіслати повідомлення в Telegram (мережа чи тайм-аут)");
  }
}
