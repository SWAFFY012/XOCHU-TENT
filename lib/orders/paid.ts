import "server-only";
import { reportPayment } from "./measurement";
import { after } from "next/server";
import { notifyMax } from "@/lib/notify/max";
import { paidText } from "@/lib/orders/messages";
import { autoShip } from "@/lib/orders/shipment";
import type { Order } from "@/lib/orders/types";
import { bitrixReady, commentBitrixDeal } from "@/lib/notify/bitrix";
import { notifyManager, telegramReady } from "@/lib/notify/telegram";

/**
 * Заказ только что стал оплаченным (любой платёжный сервис): сообщение менеджеру и комментарий в сделку Битрикс24,
 * затем, уже после ответа платёжному сервису, автоматическое отправление в службу доставки (lib/orders/shipment.ts).
 */
export async function afterPaid(order: Order) {
  if (order.measurement) after(() => reportPayment(order.id).catch(() => console.error("[metrika] ошибка записи", order.id)));
  const text = paidText(order);
  const results = await Promise.allSettled([
    notifyMax(order.id, text),
    order.crm?.bitrixDealId ? commentBitrixDeal(order.crm.bitrixDealId, text) : null,
    telegramReady() || !bitrixReady() ? notifyManager(text) : null,
  ]);
  results.forEach((result, i) => {
    if (result.status === "rejected") console.error("[paid] ошибка уведомления", order.id, ["max", "bitrix", "telegram"][i]);
  });
  after(() => autoShip(order).catch((e) => console.error(`[shipment] заказ ${order.id}:`, e)));
}
