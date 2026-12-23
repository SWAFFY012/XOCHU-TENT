import { NextResponse } from "next/server";
import { applyYandex } from "@/lib/orders/yandex-sync";
import { parseYandexWebhook } from "@/lib/payments/yandexpay";

/**
 * Уведомления Яндекс Пэй о статусе заказа. Callback URL в кабинете: https://<домен>/api/payments/yandexpay (путь /v1/webhook добавляет Яндекс).
 * Тело — JWT (ES256), подпись и срок проверяет parseYandexWebhook; без верной подписи — 401.
 * Идемпотентность: id события запоминается в заказе, повтор не меняет статус и не шлёт сообщение.
 */
export async function POST(req: Request) {
  const event = await parseYandexWebhook(await req.text());
  if (!event) console.warn("[yandex] webhook rejected");
  if (!event) return NextResponse.json({ status: "fail", reasonCode: "UNAUTHORIZED", reason: "bad token" }, { status: 401 });
  if ("ignore" in event) return NextResponse.json({ status: "success" });

  const order = await applyYandex(event);
  if (!order) return NextResponse.json({ status: "fail", reasonCode: "ORDER_NOT_FOUND", reason: "order not found" }, { status: 404 });
  return NextResponse.json({ status: "success" });
}
