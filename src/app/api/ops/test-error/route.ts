// Навмисна помилка сервера для перевірки трекера (WS11, трек B): лише адміністратор, інакше 404 (маршрут не видно).
// Використання: увійти на staging адміністратором і відкрити /api/ops/test-error — у Telegram має прийти ПОМИЛКА СЕРВЕРА.
import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/require-role";

export const dynamic = "force-dynamic";

export async function GET() {
  const check = await requireRole("admin");
  if (check.status !== "ok") return new NextResponse(null, { status: 404 });
  throw new Error("Навмисна помилка для перевірки трекера");
}
