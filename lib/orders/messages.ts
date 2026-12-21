import "server-only";
import { formatPrice, formatSize, formatWeight } from "@/lib/format";
import { esc } from "@/lib/notify/telegram";
import { deliveryPayment, deliveryServices, isQuoteAdvised, site } from "@/lib/site";
import { sourceShort, sourceText } from "./source";
import { STATUS_LABEL, type Order } from "./types";

const CONTACT = { phone: "звонок", telegram: "Telegram", whatsapp: "WhatsApp" } as const;

export const serviceTitle = (id: string) => deliveryServices.find((d) => d.id === id)?.title ?? id;

/** Строка о получении: «Самовывоз…» или «СДЭК до пункта выдачи, Казань, ул. … — 1 250 ₽, 3–5 дн.». */
export function deliveryLine(o: Order) {
  if (o.delivery.method === "pickup") return `Самовывоз: ${site.addressShort}`;
  const d = o.delivery;
  const service = deliveryServices.find((s) => s.id === d.service);
  const how = d.mode === "door" ? "курьером до двери" : (service?.pvzLabel ?? "до пункта выдачи");
  const where = d.point ? `${d.point.address} (${d.point.name}, код ${d.point.id})` : d.address;
  const cost = d.cost ? `${d.note ? "≈ " : ""}${formatPrice(d.cost)}${d.days ? `, ${d.days} дн.` : ""}` : "стоимость рассчитает менеджер";
  return `${serviceTitle(d.service)} ${how}, ${d.city}, ${where} — ${cost}${d.note ? ` (${d.note})` : ""}`;
}

/** Ozon выдаёт заказ только по коду или штрихкоду из приложения Ozon на номер получателя. */
const OZON_NOTE = "📱 Ozon: получатель забирает заказ по коду из приложения Ozon, войдя по номеру из заказа (SMS без приложения не приходит).";
const isOzon = (o: Order) => o.delivery.method === "carrier" && o.delivery.service === "ozon";

/** Мягкие окна оплачены без согласования: менеджеру напоминаем уточнить замер и крепление. */
const WINDOWS_NOTE = "🪟 В заказе мягкие окна: размеры не согласованы с менеджером, свяжитесь с покупателем и уточните замер и крепление.";
const hasAdvised = (o: Order) => o.items.some((i) => isQuoteAdvised(i.slug));

/** Сообщение менеджеру о новом заказе или заявке. */
export function newOrderText(
  o: Order,
  opts: { saved: boolean; paymentUrl?: string; paymentError?: string; paymentLabel?: string; invoiceUrl?: string; invoiceEmailSent?: boolean },
) {
  const lines = o.items.map(
    (i, n) =>
      `${n + 1}. <b>${esc(i.title)}</b>\n   ${esc(formatSize(i.size))}${i.custom ? " (свой размер)" : ""}, ${esc(i.color)}${i.option !== "Стандарт" ? `, ${esc(i.option)}` : ""}\n   ${i.qty} шт × ${formatPrice(i.price)} = <b>${formatPrice(i.price * i.qty)}</b>${i.weight ? `\n   ${formatWeight(i.weight)}/шт${i.box ? `, упаковка ${i.box} см` : ""}` : ""}`,
  );
  const c = o.customer;
  const co = o.company;
  return [
    o.kind === "order"
      ? o.payerType === "company"
        ? `🧾 <b>Заказ №${o.id} (юрлицо / счёт)</b> с сайта`
        : `🛒 <b>Заказ №${o.id}</b> с сайта`
      : `🧵 <b>Заявка №${o.id}</b> на расчёт`,
    "",
    co ? `🏢 <b>${esc(co.name)}</b>` : null,
    co ? `📋 ИНН ${esc(co.inn)}${co.kpp ? ` · КПП ${esc(co.kpp)}` : ""}${co.address ? `\n📍 ${esc(co.address)}` : ""}` : null,
    `👤 ${esc(c.name)}`,
    `📞 ${esc(c.phone)} — предпочитает ${CONTACT[c.contact]}`,
    c.email ? `✉️ ${esc(c.email)}` : null,
    c.telegram ? `✈️ Telegram: ${esc(c.telegram)}` : null,
    `${o.delivery.method === "pickup" ? "🏭" : "🚚"} ${esc(deliveryLine(o))}`,
    o.comment ? `💬 ${esc(o.comment)}` : null,
    "",
    ...lines,
    "",
    o.kind === "order" && hasAdvised(o) ? WINDOWS_NOTE : null,
    isOzon(o) ? OZON_NOTE : null,
    "",
    `Товары: <b>${formatPrice(o.itemsTotal)}</b>`,
    o.total !== o.itemsTotal ? `К оплате с доставкой: <b>${formatPrice(o.total)}</b>` : null,
    o.weight ? `⚖️ Вес заказа ≈ ${formatWeight(o.weight)}` : null,
    "",
    sourceText(o),
    "",
    o.kind === "order"
      ? o.payerType === "company"
        ? `🧾 Выставлен счёт юрлицу${opts.invoiceUrl ? `: ${esc(opts.invoiceUrl)}` : ""}${opts.invoiceEmailSent ? " (копия отправлена на email)" : " (SMTP не настроен — при необходимости продублируйте счёт клиенту)"}.`
        : opts.paymentUrl
          ? `💳 Покупатель ушёл на оплату ${opts.paymentLabel ?? "Ozon Pay"} — придёт уведомление об оплате.`
          : opts.paymentError
            ? `⚠️ Платёж не создался (${esc(opts.paymentError)}) — отправьте покупателю ссылку на оплату.`
            : "💳 Онлайн-оплата выключена — отправьте покупателю ссылку на оплату."
      : null,
    o.delivery.method === "carrier"
      ? deliveryPayment === "on_receipt"
        ? "Доставку покупатель оплачивает при получении в ТК."
        : !o.delivery.cost || o.delivery.note
          ? "Посчитайте доставку и добавьте к оплате."
          : null
      : null,
    opts.saved ? null : "⚠️ Заказ не сохранился на сервере — внесите вручную.",
  ]
    // null — строки, которых в этом заказе нет; "" — намеренные пустые строки между блоками
    .filter((l): l is string => l !== null)
    .filter((l, i, a) => l !== "" || a[i - 1] !== "")
    .join("\n");
}

const providerLabel = (o: Order) => (o.payment.provider === "yandexpay" ? (o.payment.method === "split" ? " (Яндекс Сплит)" : " (Яндекс Пэй)") : "");

export const paidText = (o: Order) =>
  `✅ <b>Заказ №${o.id} оплачен${providerLabel(o)}</b>: ${formatPrice(o.total)}\n${esc(o.customer.name)}, ${esc(o.customer.phone)}\n${esc(deliveryLine(o))}${hasAdvised(o) ? `\n${WINDOWS_NOTE}` : ""}${isOzon(o) ? `\n${OZON_NOTE}` : ""}${sourceShort(o) ? `\n${sourceShort(o)}` : ""}`;

export const statusText = (o: Order, note?: string) =>
  `🔄 Заказ №${o.id}: <b>${STATUS_LABEL[o.status]}</b>${note ? `\n${esc(note)}` : ""}`;

/** Письмо покупателю при смене статуса; null — для статуса письма нет. */
export function customerNotice(o: Order): { subject: string; text: string } | null {
  const sign = `\n\n${site.name}\n${site.phone}\n${site.domain}`;
  if (o.status === "ready_for_pickup") {
    return {
      subject: `Заказ №${o.id} готов к самовывозу`,
      text: `Здравствуйте, ${o.customer.name}!\n\nВаш заказ №${o.id} готов. Забрать можно по адресу: ${site.address}.\n${site.hours}. Если удобнее приехать в другое время — позвоните: ${site.phone}.${sign}`,
    };
  }
  if (o.status === "handed_to_carrier" && o.delivery.method === "carrier") {
    const track = o.delivery.track ? `\nТрек-номер: ${o.delivery.track}` : "";
    return {
      subject: `Заказ №${o.id} передан в ${serviceTitle(o.delivery.service)}`,
      text: `Здравствуйте, ${o.customer.name}!\n\nЗаказ №${o.id} передан в службу доставки «${serviceTitle(o.delivery.service)}».${track}\nОтследить отправление можно на сайте службы.${sign}`,
    };
  }
  return null;
}
