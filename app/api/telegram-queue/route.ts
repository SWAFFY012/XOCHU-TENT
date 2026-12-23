import { after } from "next/server";
import { reconcileYandex } from "@/lib/orders/yandex-sync";
import { timingSafeEqual } from "node:crypto";
import { claim, finish } from "@/lib/notify/queue";

export async function POST(request: Request) {
  const key = process.env.TELEGRAM_QUEUE_KEY;
  const auth = Buffer.from(request.headers.get("authorization") || "");
  const expected = Buffer.from("Bearer " + key);
  if (!key || auth.length !== expected.length || !timingSafeEqual(auth, expected)) {
    return new Response(null, { status: 403 });
  }
  const data = await request.json().catch(() => null);
  if (data?.action === "claim") {
    // Авторизованный Worker опрашивает очередь каждую минуту, даже когда покупатель закрыл сайт.
    after(() => reconcileYandex().catch(() => console.error("[yandex] ошибка чтения заказов")));
    return Response.json(claim(), { headers: { "Cache-Control": "no-store" } });
  }
  if (data?.action === "finish" && typeof data.id === "string" && typeof data.lease === "string"
      && Number.isSafeInteger(data.messageId) && Number.isSafeInteger(data.retryAfter)) {
    const ok = finish(data.id, data.lease, data.messageId, data.retryAfter);
    return new Response(null, { status: ok ? 204 : 409 });
  }
  return new Response(null, { status: 400 });
}
