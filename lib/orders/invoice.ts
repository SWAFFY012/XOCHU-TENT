import { createHmac, timingSafeEqual } from "node:crypto";
import { formatPrice, formatSize } from "@/lib/format";
import { site } from "@/lib/site";
import type { Order } from "./types";

/** Проверка ИНН: 10 цифр (организация) или 12 цифр (ИП) + контрольная сумма по алгоритму ФНС. */
export function isValidInn(raw: string): boolean {
  const inn = raw.replace(/\D/g, "");
  if (inn.length === 10) {
    const w = [2, 4, 10, 3, 5, 9, 4, 6, 8];
    const sum = w.reduce((s, k, i) => s + k * Number(inn[i]), 0);
    return (sum % 11) % 10 === Number(inn[9]);
  }
  if (inn.length === 12) {
    const w1 = [7, 2, 4, 10, 3, 5, 9, 4, 6, 8];
    const w2 = [3, 7, 2, 4, 10, 3, 5, 9, 4, 6, 8];
    const d11 = (w1.reduce((s, k, i) => s + k * Number(inn[i]), 0) % 11) % 10;
    const d12 = (w2.reduce((s, k, i) => s + k * Number(inn[i]), 0) % 11) % 10;
    return d11 === Number(inn[10]) && d12 === Number(inn[11]);
  }
  return false;
}

/** Проверка КПП: 9 цифр (необязательно для ИП). */
export function isValidKpp(raw: string): boolean {
  const kpp = raw.replace(/\D/g, "");
  return kpp.length === 0 || kpp.length === 9;
}

const ONES_M = ["", "один", "два", "три", "четыре", "пять", "шесть", "семь", "восемь", "девять"];
const ONES_F = ["", "одна", "две", "три", "четыре", "пять", "шесть", "семь", "восемь", "девять"];
const TEENS = [
  "десять",
  "одиннадцать",
  "двенадцать",
  "тринадцать",
  "четырнадцать",
  "пятнадцать",
  "шестнадцать",
  "семнадцать",
  "восемнадцать",
  "девятнадцать",
];
const TENS = ["", "", "двадцать", "тридцать", "сорок", "пятьдесят", "шестьдесят", "семьдесят", "восемьдесят", "девяносто"];
const HUNDREDS = ["", "сто", "двести", "триста", "четыреста", "пятьсот", "шестьсот", "семьсот", "восемьсот", "девятьсот"];

function morph(n: number, f1: string, f2: string, f5: string) {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return f5;
  if (b === 1) return f1;
  if (b >= 2 && b <= 4) return f2;
  return f5;
}

function triad(n: number, female: boolean): string[] {
  const res: string[] = [];
  const h = Math.floor(n / 100);
  const t = Math.floor((n % 100) / 10);
  const o = n % 10;
  if (h) res.push(HUNDREDS[h]);
  if (t === 1) {
    res.push(TEENS[o]);
  } else {
    if (t > 1) res.push(TENS[t]);
    if (o) res.push((female ? ONES_F : ONES_M)[o]);
  }
  return res;
}

/** Сумма прописью в рублях: «Двенадцать тысяч пятьсот рублей 00 копеек». */
export function rublesInWords(amount: number): string {
  const rub = Math.max(0, Math.floor(amount));
  const kop = Math.round((Math.max(0, amount) - rub) * 100);
  const kopStr = `${String(kop).padStart(2, "0")} ${morph(kop, "копейка", "копейки", "копеек")}`;

  if (rub === 0) return `Ноль рублей ${kopStr}`;

  const parts: string[] = [];
  const millions = Math.floor(rub / 1_000_000);
  const thousands = Math.floor((rub % 1_000_000) / 1_000);
  const rest = rub % 1_000;

  if (millions) {
    parts.push(...triad(millions, false), morph(millions, "миллион", "миллиона", "миллионов"));
  }
  if (thousands) {
    parts.push(...triad(thousands, true), morph(thousands, "тысяча", "тысячи", "тысяч"));
  }
  if (rest) {
    parts.push(...triad(rest, false));
  }

  parts.push(morph(rub, "рубль", "рубля", "рублей"), kopStr);
  const text = parts.join(" ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Секрет для подписи ссылок на счёт (чтобы нельзя было перебирать чужие счета по номеру). */
function invoiceSecret(): string {
  return process.env.INVOICE_SECRET || process.env.ADMIN_PASSWORD || `${site.inn}:${site.ogrn}:invoice`;
}

export function invoiceToken(orderId: string, createdAt: string): string {
  return createHmac("sha256", invoiceSecret()).update(`${orderId}:${createdAt}`).digest("base64url").slice(0, 22);
}

export function verifyInvoiceToken(orderId: string, createdAt: string, token: string): boolean {
  if (!token) return false;
  const expected = invoiceToken(orderId, createdAt);
  const a = Buffer.from(expected);
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function invoicePath(order: Pick<Order, "id" | "createdAt">): string {
  return `/order/invoice?order=${encodeURIComponent(order.id)}&t=${encodeURIComponent(invoiceToken(order.id, order.createdAt))}`;
}

export function invoiceFullUrl(order: Pick<Order, "id" | "createdAt">): string {
  return `${site.url}${invoicePath(order)}`;
}

const dateRu = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Moscow" });

export function formatInvoiceDate(iso: string): string {
  return dateRu.format(new Date(iso));
}

const escHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Письмо покупателю-юрлицу с готовым счётом и ссылкой на печатную версию / PDF. */
export function buildInvoiceEmail(order: Order): { subject: string; text: string; html: string } {
  const url = invoiceFullUrl(order);
  const dateStr = formatInvoiceDate(order.createdAt);
  const co = order.company;
  const buyerLine = co
    ? [co.name, `ИНН ${co.inn}`, co.kpp ? `КПП ${co.kpp}` : "", co.address || ""].filter(Boolean).join(", ")
    : order.customer.name;

  const subject = `Счёт на оплату № ${order.id} от ${dateStr} — ${site.name}`;

  const itemLinesText = order.items.map(
    (i, idx) =>
      `${idx + 1}. ${i.title} (${formatSize(i.size)}, ${i.color}${i.option !== "Стандарт" ? `, ${i.option}` : ""}) — ${i.qty} шт × ${formatPrice(i.price)} = ${formatPrice(i.price * i.qty)}`,
  );

  const text = [
    `Счёт на оплату № ${order.id} от ${dateStr}`,
    `Печатная версия (PDF): ${url}`,
    "",
    `Поставщик: ${site.legalName}`,
    `ИНН: ${site.inn} | ОГРНИП: ${site.ogrn}`,
    `Банк: ${site.bank.name}`,
    `БИК: ${site.bank.bik} | К/с: ${site.bank.corrAccount}`,
    `Р/с: ${site.bank.account}`,
    "",
    `Покупатель: ${buyerLine}`,
    "",
    "Состав заказа:",
    ...itemLinesText,
    "",
    `Итого к оплате (без НДС): ${formatPrice(order.total)}`,
    `Сумма прописью: ${rublesInWords(order.total)}`,
    "",
    `Назначение платежа: Оплата по счёту № ${order.id} от ${dateStr}. Без НДС.`,
    "Счёт действителен в течение 5 банковских дней.",
    "",
    `${site.name} · ${site.phone} · ${site.email}`,
  ].join("\n");

  const rowsHtml = order.items
    .map(
      (i, idx) => `
        <tr>
          <td style="border:1px solid #d4d9d0;padding:8px 10px;text-align:center;">${idx + 1}</td>
          <td style="border:1px solid #d4d9d0;padding:8px 10px;">
            <strong>${escHtml(i.title)}</strong><br/>
            <span style="color:#555;font-size:12px;">${escHtml(formatSize(i.size))}${i.custom ? " (свой размер)" : ""}, ${escHtml(i.color)}${i.option !== "Стандарт" ? `, ${escHtml(i.option)}` : ""}</span>
          </td>
          <td style="border:1px solid #d4d9d0;padding:8px 10px;text-align:center;">${i.qty} шт</td>
          <td style="border:1px solid #d4d9d0;padding:8px 10px;text-align:right;white-space:nowrap;">${escHtml(formatPrice(i.price))}</td>
          <td style="border:1px solid #d4d9d0;padding:8px 10px;text-align:right;white-space:nowrap;"><strong>${escHtml(formatPrice(i.price * i.qty))}</strong></td>
        </tr>`,
    )
    .join("");

  const html = `<!DOCTYPE html>
<html lang="ru">
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:24px;background:#e8ece5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#161b15;font-size:14px;line-height:1.5;">
  <div style="max-width:720px;margin:0 auto;background:#ffffff;border-radius:16px;padding:28px;border:1px solid #d4d9d0;">
    <div style="display:flex;justify-content:space-between;align-items:baseline;border-bottom:2px solid #161b15;padding-bottom:12px;margin-bottom:20px;">
      <h1 style="margin:0;font-size:20px;">Счёт на оплату № ${escHtml(order.id)} от ${escHtml(dateStr)}</h1>
    </div>

    <p style="margin:0 0 16px;">
      <a href="${escHtml(url)}" style="display:inline-block;background:#f4b400;color:#161b15;font-weight:700;text-decoration:none;padding:12px 20px;border-radius:10px;">
        Открыть счёт для печати / PDF
      </a>
    </p>

    <table style="width:100%;border-collapse:collapse;margin-bottom:18px;font-size:13px;">
      <tr>
        <td style="border:1px solid #d4d9d0;padding:8px 10px;width:55%;">
          <div style="color:#666;font-size:11px;">Банк получателя</div>
          <strong>${escHtml(site.bank.name)}</strong><br/>
          <span style="color:#666;font-size:11px;">ИНН банка ${escHtml(site.bank.inn)}</span>
        </td>
        <td style="border:1px solid #d4d9d0;padding:8px 10px;width:15%;">БИК</td>
        <td style="border:1px solid #d4d9d0;padding:8px 10px;width:30%;"><strong>${escHtml(site.bank.bik)}</strong></td>
      </tr>
      <tr>
        <td style="border:1px solid #d4d9d0;padding:8px 10px;">
          <div style="color:#666;font-size:11px;">Получатель</div>
          <strong>${escHtml(site.legalName)}</strong><br/>
          ИНН ${escHtml(site.inn)} · ОГРНИП ${escHtml(site.ogrn)}
        </td>
        <td style="border:1px solid #d4d9d0;padding:8px 10px;">Сч. № (к/с)<br/>Сч. № (р/с)</td>
        <td style="border:1px solid #d4d9d0;padding:8px 10px;">${escHtml(site.bank.corrAccount)}<br/><strong>${escHtml(site.bank.account)}</strong></td>
      </tr>
    </table>

    <p style="margin:0 0 6px;"><strong>Поставщик:</strong> ${escHtml(site.legalName)}, ИНН ${escHtml(site.inn)}, ОГРНИП ${escHtml(site.ogrn)}, ${escHtml(site.address)}</p>
    <p style="margin:0 0 18px;"><strong>Покупатель:</strong> ${escHtml(buyerLine)}</p>

    <table style="width:100%;border-collapse:collapse;margin-bottom:16px;font-size:13px;">
      <thead>
        <tr style="background:#f8f9f6;">
          <th style="border:1px solid #d4d9d0;padding:8px;width:36px;">№</th>
          <th style="border:1px solid #d4d9d0;padding:8px;text-align:left;">Товары (работы, услуги)</th>
          <th style="border:1px solid #d4d9d0;padding:8px;width:72px;">Кол-во</th>
          <th style="border:1px solid #d4d9d0;padding:8px;text-align:right;width:100px;">Цена</th>
          <th style="border:1px solid #d4d9d0;padding:8px;text-align:right;width:110px;">Сумма</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>

    <div style="text-align:right;margin-bottom:14px;">
      <div>Итого: <strong>${escHtml(formatPrice(order.total))}</strong></div>
      <div>Без налога (НДС): <strong>—</strong></div>
      <div style="font-size:16px;margin-top:4px;">Всего к оплате: <strong>${escHtml(formatPrice(order.total))}</strong></div>
    </div>

    <p style="margin:0 0 12px;"><strong>${escHtml(rublesInWords(order.total))}</strong></p>
    <p style="margin:0 0 16px;color:#555;font-size:12px;">
      Назначение платежа: Оплата по счёту № ${escHtml(order.id)} от ${escHtml(dateStr)}. Без НДС.<br/>
      Счёт действителен в течение 5 банковских дней. После поступления оплаты мы запустим заказ в работу.
    </p>
    <div style="border-top:1px solid #d4d9d0;padding-top:12px;color:#666;font-size:12px;">
      ${escHtml(site.name)} · ${escHtml(site.phone)} · ${escHtml(site.email)}
    </div>
  </div>
</body>
</html>`;

  return { subject, text, html };
}
