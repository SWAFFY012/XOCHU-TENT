import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { formatPrice, formatSize } from "@/lib/format";
import { formatInvoiceDate, rublesInWords, verifyInvoiceToken } from "@/lib/orders/invoice";
import { getOrder } from "@/lib/orders/store";
import { site } from "@/lib/site";
import { InvoiceActions } from "./InvoiceActions";

export const metadata: Metadata = {
  title: "Счёт на оплату",
  robots: { index: false, follow: false },
};

export default function InvoicePage({
  searchParams,
}: {
  searchParams: Promise<{ order?: string; t?: string }>;
}) {
  return (
    <div className="wrap max-w-4xl pt-[4.5rem] pb-16 md:pt-24 print:m-0 print:max-w-none print:p-0">
      <style>{`@media print { header, footer, [data-chat-widget] { display: none !important; } body { background: #fff !important; } }`}</style>
      <Suspense fallback={<div className="h-96 animate-pulse rounded-[28px] bg-paper" />}>
        <InvoiceContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function InvoiceContent({
  searchParams,
}: {
  searchParams: Promise<{ order?: string; t?: string }>;
}) {
  await connection();
  const { order: rawId, t } = await searchParams;
  const cleanId = typeof rawId === "string" && /^[A-Z0-9]{1,12}$/i.test(rawId) ? rawId : "";
  const order = cleanId ? await getOrder(cleanId).catch(() => undefined) : undefined;

  if (!order || !verifyInvoiceToken(order.id, order.createdAt, t ?? "")) {
    return (
      <div className="rounded-[28px] bg-paper p-8 text-center md:p-12">
        <h1 className="font-display text-4xl font-extrabold">Счёт не найден</h1>
        <p className="mt-3 text-ink-soft">Ссылка устарела или указана с ошибкой. Свяжитесь с нами: {site.phone}.</p>
        <Link href="/catalog" className="btn btn-strap mt-6 inline-flex">
          В каталог
        </Link>
      </div>
    );
  }

  const dateStr = formatInvoiceDate(order.createdAt);
  const co = order.company;
  const buyerLine = co
    ? [co.name, `ИНН ${co.inn}`, co.kpp ? `КПП ${co.kpp}` : "", co.address || ""].filter(Boolean).join(", ")
    : order.customer.name;

  const copyText = [
    `Счёт на оплату № ${order.id} от ${dateStr}`,
    `Получатель: ${site.legalName}`,
    `ИНН: ${site.inn}`,
    `ОГРНИП: ${site.ogrn}`,
    `Р/с: ${site.bank.account}`,
    `Банк: ${site.bank.name}`,
    `БИК: ${site.bank.bik}`,
    `К/с: ${site.bank.corrAccount}`,
    `Сумма: ${formatPrice(order.total)} (Без НДС)`,
    `Назначение платежа: Оплата по счёту № ${order.id} от ${dateStr}. Без НДС.`,
  ].join("\n");

  return (
    <>
      <InvoiceActions copyText={copyText} />

      <p className="mb-4 rounded-xl bg-paper px-4 py-3 text-sm text-ink-soft print:hidden">
        Заказ <strong className="font-semibold text-ink">№{order.id}</strong> принят.
        {order.customer.email ? (
          <>
            {" "}
            Копия счёта отправлена на <strong className="font-semibold text-ink">{order.customer.email}</strong> (если не дошло — проверьте папку «Спам»).
          </>
        ) : null}{" "}
        После поступления оплаты сразу запустим заказ в работу.
      </p>

      <article className="rounded-[24px] border border-line bg-white p-5 text-[#111] shadow-sm md:p-10 print:rounded-none print:border-0 print:p-0 print:shadow-none">
        {/* Банковские реквизиты (форма образца платёжного поручения) */}
        <p className="mb-3 text-xs text-[#555]">
          Внимание! Оплата данного счёта означает согласие с условиями поставки товара. Уведомление об оплате обязательно, в противном случае не гарантируется наличие товара на складе.
        </p>

        <table className="w-full border-collapse text-xs sm:text-sm">
          <tbody>
            <tr>
              <td colSpan={2} rowSpan={2} className="w-[56%] border border-[#222] p-2 align-top">
                <div className="font-semibold">{site.bank.name}</div>
                <div className="mt-0.5 text-[11px] text-[#555]">ИНН банка: {site.bank.inn} · {site.bank.address}</div>
                <div className="mt-2 text-[11px] text-[#555]">Банк получателя</div>
              </td>
              <td className="w-[12%] border border-[#222] p-2 align-top">БИК</td>
              <td className="w-[32%] border border-[#222] p-2 align-top font-semibold tabular-nums">{site.bank.bik}</td>
            </tr>
            <tr>
              <td className="border border-[#222] p-2 align-top">Сч. №</td>
              <td className="border border-[#222] p-2 align-top tabular-nums">{site.bank.corrAccount}</td>
            </tr>
            <tr>
              <td className="w-[28%] border border-[#222] p-2 align-top">
                ИНН <strong className="tabular-nums">{site.inn}</strong>
              </td>
              <td className="w-[28%] border border-[#222] p-2 align-top">
                ОГРНИП <strong className="tabular-nums">{site.ogrn}</strong>
              </td>
              <td rowSpan={2} className="border border-[#222] p-2 align-top">
                Сч. №
              </td>
              <td rowSpan={2} className="border border-[#222] p-2 align-top font-semibold tabular-nums">
                {site.bank.account}
              </td>
            </tr>
            <tr>
              <td colSpan={2} className="border border-[#222] p-2 align-top">
                <div className="font-semibold">{site.legalName}</div>
                <div className="mt-1 text-[11px] text-[#555]">Получатель</div>
              </td>
            </tr>
          </tbody>
        </table>

        {/* Заголовок счёта */}
        <h1 className="mt-6 border-b-2 border-[#111] pb-2 font-sans text-xl font-bold sm:text-2xl">
          Счёт на оплату № {order.id} от {dateStr}
        </h1>

        {/* Стороны */}
        <dl className="mt-4 grid gap-2 text-sm">
          <div className="grid gap-1 sm:grid-cols-[120px_1fr]">
            <dt className="text-[#555]">Поставщик:</dt>
            <dd className="font-medium">
              {site.legalName}, ИНН {site.inn}, ОГРНИП {site.ogrn}, {site.address}, тел.: {site.phone}
            </dd>
          </div>
          <div className="grid gap-1 sm:grid-cols-[120px_1fr]">
            <dt className="text-[#555]">Покупатель:</dt>
            <dd className="font-medium">{buyerLine}</dd>
          </div>
          <div className="grid gap-1 sm:grid-cols-[120px_1fr]">
            <dt className="text-[#555]">Основание:</dt>
            <dd>Заказ № {order.id} на сайте {site.domain}</dd>
          </div>
        </dl>

        {/* Таблица товаров */}
        <div className="mt-6 overflow-x-auto">
          <table className="w-full border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-[#f4f5f2]">
                <th className="w-10 border border-[#222] p-2 text-center">№</th>
                <th className="border border-[#222] p-2 text-left">Товары (работы, услуги)</th>
                <th className="w-16 border border-[#222] p-2 text-center">Кол-во</th>
                <th className="w-12 border border-[#222] p-2 text-center">Ед.</th>
                <th className="w-24 border border-[#222] p-2 text-right">Цена</th>
                <th className="w-28 border border-[#222] p-2 text-right">Сумма</th>
              </tr>
            </thead>
            <tbody>
              {order.items.map((item, idx) => (
                <tr key={`${item.slug}-${item.size}-${item.color}-${idx}`}>
                  <td className="border border-[#222] p-2 text-center tabular-nums">{idx + 1}</td>
                  <td className="border border-[#222] p-2">
                    <span className="font-medium">{item.title}</span>{" "}
                    <span className="text-[#555]">
                      ({formatSize(item.size)}
                      {item.custom ? ", свой размер" : ""}, {item.color}
                      {item.option !== "Стандарт" ? `, ${item.option}` : ""})
                    </span>
                  </td>
                  <td className="border border-[#222] p-2 text-center tabular-nums">{item.qty}</td>
                  <td className="border border-[#222] p-2 text-center">шт</td>
                  <td className="border border-[#222] p-2 text-right whitespace-nowrap tabular-nums">{formatPrice(item.price)}</td>
                  <td className="border border-[#222] p-2 text-right font-medium whitespace-nowrap tabular-nums">
                    {formatPrice(item.price * item.qty)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Итоги */}
        <div className="mt-4 flex flex-col items-end gap-1 text-sm">
          <div className="flex w-full max-w-xs justify-between">
            <span>Итого:</span>
            <strong className="tabular-nums">{formatPrice(order.total)}</strong>
          </div>
          <div className="flex w-full max-w-xs justify-between">
            <span>Без налога (НДС):</span>
            <strong>—</strong>
          </div>
          <div className="flex w-full max-w-xs justify-between text-base">
            <span className="font-bold">Всего к оплате:</span>
            <strong className="tabular-nums">{formatPrice(order.total)}</strong>
          </div>
        </div>

        <p className="mt-4 text-sm">
          Всего наименований {order.items.length}, на сумму <strong className="tabular-nums">{formatPrice(order.total)}</strong>
          <br />
          <strong>{rublesInWords(order.total)}</strong>
        </p>

        <p className="mt-3 text-xs text-[#555]">
          Назначение платежа: Оплата по счёту № {order.id} от {dateStr}. Без НДС.
          <br />
          Счёт действителен к оплате в течение 5 банковских дней.
        </p>

        {/* Подпись */}
        <div className="mt-8 grid gap-4 border-t border-[#222] pt-5 text-sm sm:grid-cols-2">
          <div className="flex items-end gap-3">
            <span className="font-semibold">Индивидуальный предприниматель</span>
            <span className="flex-1 border-b border-[#222]" />
            <span>Аракелов А. А.</span>
          </div>
        </div>
      </article>
    </>
  );
}
