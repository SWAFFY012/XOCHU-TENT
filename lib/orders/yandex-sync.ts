import type { Order } from "@/lib/orders/types";
import { lookupYandex, type YandexEvent } from "@/lib/payments/yandexpay";
import { prepareMeasurement } from "@/lib/orders/measurement";
import { afterPaid } from "@/lib/orders/paid";
import { listOrders, updateOrder } from "@/lib/orders/store";

export async function applyYandex(event: YandexEvent, expectedTotal?: number) {
  let becamePaid = false;
  const order = await updateOrder(event.orderId, (o) => {
    if (o.payment.provider !== "yandexpay" || o.payment.events.includes(event.eventId)) return false;
    if (o.payment.status === "refunded") return false;
    if (expectedTotal !== undefined && (!eligible(o) || o.total !== expectedTotal || o.payment.id !== event.paymentId)) return false;
    o.payment.events.push(event.eventId);
    // уведомление о другой попытке оплаты этого заказа (например, начатой заново) не меняет статус
    if (o.payment.id && o.payment.id !== event.paymentId) return;

    if (event.status === "paid") {
      if (o.payment.status === "paid") return;
      const now = new Date().toISOString();
      o.payment.status = "paid";
      o.payment.paidAt = now;
      prepareMeasurement(o);
      if (o.status === "new") {
        o.status = "paid";
        o.history.push({ at: now, status: "paid", note: `Яндекс ${o.payment.method === "split" ? "Сплит" : "Пэй"}, заказ ${event.paymentId}` });
      }
      becamePaid = true;
    } else if (o.payment.status !== "paid") {
      // неудачная попытка не отменяет уже прошедшую оплату (возвраты делаются в кабинете Яндекса)
      o.payment.status = event.status;
    }
  });

  if (order && becamePaid) await afterPaid(order);
  return order;
}

// Старые заказы могли уже отправить вручную. Для восстановления разрешена только проверенная попытка HT-1081.
function eligible(o: Order) {
  const recovery = o.id === "1081" && o.payment.id === "1081-mxyk1pbz" && o.total === 3240;
  return (o.payment.reconcile || recovery) && o.payment.provider === "yandexpay" && o.payment.status === "pending"
    && o.status === "new" && Date.now() - Date.parse(o.createdAt) < 48 * 3600_000;
}

export async function syncYandex(o: Order) {
  if (!eligible(o)) return;
  try {
    const event = await lookupYandex(o);
    if (event) {
      await applyYandex(event, o.total);
      console.info("[yandex] сверка", o.id, event.status);
    }
  } catch (e) {
    console.error("[yandex] сбой сверки", o.id, e instanceof Error ? e.name : "error");
  }
}

export async function reconcileYandex() {
  const pending = (await listOrders()).filter(eligible);
  for (let i = 0; i < pending.length; i += 4) {
    await Promise.all(pending.slice(i, i + 4).map(syncYandex));
  }
}
