import { NextResponse } from "next/server";
import { buildOrder, CheckoutError, type CheckoutBody } from "@/lib/orders/build";
import { buildInvoiceEmail, invoiceFullUrl, invoicePath } from "@/lib/orders/invoice";
import { newOrderText } from "@/lib/orders/messages";
import { createOrder, updateOrder } from "@/lib/orders/store";
import type { Order } from "@/lib/orders/types";
import { sendEmail } from "@/lib/notify/email";
import { notifyManager, telegramReady } from "@/lib/notify/telegram";
import { notifyMax } from "@/lib/notify/max";
import { bitrixReady, createBitrixDeal } from "@/lib/notify/bitrix";
import { adminEnabled } from "@/lib/admin-auth";
import { buildPaymentRequest, createPayment } from "@/lib/payments/ozonpay";
import { createYandexPayment, yandexPayConfigured, yandexSplitEnabled } from "@/lib/payments/yandexpay";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { paymentsEnabled } from "@/lib/site";

// Не больше 5 заказов с одного IP за 10 минут
const limited = rateLimit(5, 10 * 60_000);

/**
 * Оформление заказа (intent "pay") или заявки на расчёт (intent "lead").
 * Заказ сохраняется, менеджер получает его сделкой в Битрикс24 и/или в Telegram; при включённой оплате
 * в ответе приходит ссылка на платёжную форму Ozon Pay.
 */
export async function POST(req: Request) {
  const ip = clientIp(req);
  if (limited(ip)) {
    return NextResponse.json({ error: "Слишком много заказов подряд. Попробуйте через 10 минут." }, { status: 429 });
  }

  // Менеджер не узнает о заказе ни из Битрикс24, ни из Telegram, ни из /admin — не принимаем, чтобы заказ не потерялся
  if (process.env.NODE_ENV === "production" && !bitrixReady() && !telegramReady() && !adminEnabled()) {
    console.error("[orders] не настроены ни BITRIX_WEBHOOK_URL, ни TELEGRAM_*, ни ADMIN_PASSWORD");
    return NextResponse.json({ error: "Приём заказов временно не работает." }, { status: 503 });
  }

  let body: CheckoutBody;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Не удалось прочитать заказ." }, { status: 400 });
  }
  // Ловушка для ботов: делаем вид, что всё хорошо
  if (body.website) return NextResponse.json({ ok: true, id: "0", kind: "order" });

  let draft: Omit<Order, "id">;
  try {
    draft = await buildOrder(body, ip);
  } catch (e) {
    if (e instanceof CheckoutError) return NextResponse.json({ error: e.message }, { status: 400 });
    throw e;
  }

  // Не сохранили (диск недоступен) — всё равно передаём менеджеру, номер берём из времени
  let order: Order;
  let saved = true;
  try {
    order = await createOrder(draft);
  } catch (e) {
    console.error("[orders] не удалось сохранить заказ", e);
    saved = false;
    order = { ...draft, id: "T" + Date.now().toString(36).slice(-5).toUpperCase() };
  }

  // способ оплаты: счёт юрлицу (invoice) или онлайн-оплата (Ozon Pay, Яндекс Пэй, Яндекс Сплит)
  const isInvoice = order.kind === "order" && order.payerType === "company";
  const method = body.method === "yandex" || body.method === "split" ? body.method : "ozon";
  const payOnline = !isInvoice && (method === "ozon" ? paymentsEnabled : method === "split" ? yandexSplitEnabled() : yandexPayConfigured());
  const paymentLabel = method === "split" ? "Яндекс Сплит" : method === "yandex" ? "Яндекс Пэй" : "Ozon Pay";

  let paymentUrl: string | undefined;
  let paymentError: string | undefined;
  let invoiceUrl: string | undefined;
  let invoiceEmailSent = false;

  if (isInvoice) {
    invoiceUrl = invoicePath(order);
    const fullInvoiceUrl = invoiceFullUrl(order);
    if (saved) {
      await updateOrder(order.id, (o) => {
        o.payment = { ...o.payment, provider: "invoice", method: "invoice", url: fullInvoiceUrl, status: "pending" };
      }).catch((err) => console.error("[orders] не записали ссылку на счёт", err));
    }
    if (order.customer.email) {
      const mail = buildInvoiceEmail(order);
      invoiceEmailSent = await sendEmail(order.customer.email, mail.subject, mail.text, mail.html);
    }
  } else if (order.kind === "order" && payOnline && saved) {
    try {
      const { paymentId, url } = method === "ozon" ? await createPayment(buildPaymentRequest(order)) : await createYandexPayment(order, method);
      paymentUrl = url;
      await updateOrder(order.id, (o) => {
        o.payment = { ...o.payment, provider: method === "ozon" ? "ozonpay" : "yandexpay", method: method === "split" ? "split" : "pay", id: paymentId, url, reconcile: method !== "ozon", status: "pending" };
      });
    } catch (e) {
      console.error("[orders] платёж не создался", e);
      paymentError = e instanceof Error ? e.message.slice(0, 300) : "ошибка";
      const reason = paymentError;
      await updateOrder(order.id, (o) => {
        o.payment = { ...o.payment, error: reason };
      }).catch((err) => console.error("[orders] не записали ошибку платежа", err));
    }
  }

  const text = newOrderText(order, {
    saved,
    paymentUrl,
    paymentError,
    paymentLabel,
    invoiceUrl: isInvoice ? invoiceFullUrl(order) : undefined,
    invoiceEmailSent,
  });
  // Telegram пишет в консоль в разработке и молчит в продакшене без настроек — зовём его, только если Битрикс не настроен или Telegram задан
  const [crm, toTelegram] = await Promise.all([
    createBitrixDeal(order, text),
    telegramReady() || !bitrixReady() ? notifyManager(text) : Promise.resolve(false),
    notifyMax(order.id, text),
  ]);
  if (crm && saved) {
    await updateOrder(order.id, (o) => {
      o.crm = "dealId" in crm ? { bitrixDealId: crm.dealId } : { bitrixError: crm.error };
    }).catch((e) => console.error("[orders] не записали результат Битрикс24", e));
  }
  const notified = (crm !== null && "dealId" in crm) || toTelegram;
  if (!saved && !notified) {
    return NextResponse.json({ error: "Заказ не отправился." }, { status: 502 });
  }

  return NextResponse.json({ ok: true, id: order.id, kind: order.kind, paymentUrl, paymentFailed: Boolean(paymentError), invoiceUrl, invoiceEmailSent });
}
