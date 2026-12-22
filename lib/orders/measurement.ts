import "server-only";
import type { Order } from "./types";
import { updateOrder } from "./store";
import { YM_ID, goals } from "../metrika";

// Выбираем один канал в той же транзакции, где фиксируется оплата.
export function prepareMeasurement(o: Order) {
  if (o.payment.status === "paid" && !o.measurement && YM_ID && o.source?.clientId && process.env.HT_METRIKA_MP_TOKEN?.trim()) {
    o.measurement = { purchase: "pending", goal: "pending" };
  }
}

export async function reportPayment(id: string) {
  const ms = process.env.HT_METRIKA_MP_TOKEN?.trim();
  if (!ms || !YM_ID) return;
  for (const kind of ["purchase", "goal"] as const) {
    let claimed = false;
    const o = await updateOrder(id, order => {
      if (order.payment.status !== "paid" || !order.payment.paidAt || !order.source?.clientId ||
          order.measurement?.[kind] !== "pending") return false;
      order.measurement[kind] = "sending";
      claimed = true;
    });
    if (!claimed || !o?.source?.clientId || !o.payment.paidAt) continue;
    const body = new URLSearchParams({ tid: String(YM_ID), ms, cid: o.source.clientId, t: "event",
      dl: "https://xn----jtbybvccot.xn--p1ai/order/success",
      et: String(Math.floor(Date.parse(o.payment.paidAt) / 1000)), cu: "RUB" });
    if (kind === "goal") {
      body.set("ea", goals.orderPaid);
      body.set("ev", String(o.total));
    } else {
      body.set("pa", "purchase");
      body.set("ti", id);
      body.set("tr", String(o.total));
      o.items.forEach((item, i) => {
        const prefix = "pr" + (i + 1);
        body.set(prefix + "id", item.slug);
        body.set(prefix + "nm", item.title);
        body.set(prefix + "pr", String(item.price));
        body.set(prefix + "qt", String(item.qty));
        if (item.size) body.set(prefix + "va", item.size);
      });
    }
    let status: "accepted" | "rejected" | "unknown" = "unknown";
    try {
      const r = await fetch("https://mc.yandex.ru/collect/", {
        method: "POST", body, redirect: "error", signal: AbortSignal.timeout(4500),
      });
      if (r.status === 200 && (await r.text()).trim() === "<!-- OK -->") status = "accepted";
      else if (r.status >= 400 && r.status < 500) status = "rejected";
    } catch { /* При неопределённом результате не повторяем покупку автоматически. */ }
    await updateOrder(id, order => {
      if (order.measurement?.[kind] === "sending") order.measurement[kind] = status;
    });
  }
}
