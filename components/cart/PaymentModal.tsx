"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Building2, CalendarClock, CreditCard, FileText, Loader2, User, Wallet, X } from "lucide-react";
import { useEffect, useState } from "react";
import { formatPrice } from "@/lib/format";

export type CompanyInput = {
  inn: string;
  kpp: string;
  name: string;
  address: string;
};

type Props = {
  open: boolean;
  onClose: () => void;
  total: number;
  email: string;
  paymentsEnabled: boolean;
  extra: { yandex: boolean; split: boolean };
  sending: boolean;
  sendingIntent?: string;
  error?: string;
  onPayPerson: (method: "pay" | "yandex" | "split") => void;
  onPayCompany: (company: CompanyInput) => void;
};

/** Проверка контрольной суммы ИНН (10 цифр — ООО/АО, 12 цифр — ИП). */
function validInn(raw: string): boolean {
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

export function PaymentModal({
  open,
  onClose,
  total,
  email,
  paymentsEnabled,
  extra,
  sending,
  sendingIntent,
  error,
  onPayPerson,
  onPayCompany,
}: Props) {
  const [tab, setTab] = useState<"person" | "company">("person");
  const [inn, setInn] = useState("");
  const [kpp, setKpp] = useState("");
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ inn?: string; kpp?: string; name?: string }>({});

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !sending) onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, sending, onClose]);

  const innDigits = inn.replace(/\D/g, "");
  const isIp = innDigits.length === 12;

  function submitCompany(e: React.FormEvent) {
    e.preventDefault();
    e.stopPropagation();
    const errs: { inn?: string; kpp?: string; name?: string } = {};
    const cleanInn = inn.replace(/\D/g, "");
    const cleanKpp = kpp.replace(/\D/g, "");
    if (!validInn(cleanInn)) errs.inn = "Проверьте ИНН: 10 цифр для организации или 12 для ИП.";
    if (name.trim().length < 2) errs.name = "Укажите название организации или ИП.";
    if (cleanKpp && cleanKpp.length !== 9) errs.kpp = "КПП должен состоять из 9 цифр.";
    setFieldErrors(errs);
    if (Object.keys(errs).length) return;
    onPayCompany({
      inn: cleanInn,
      kpp: isIp ? "" : cleanKpp,
      name: name.trim(),
      address: address.trim(),
    });
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="pay-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-ink/60 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !sending) onClose();
          }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="pay-modal-title"
        >
          <motion.div
            key="pay-modal-panel"
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="relative max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-[28px] bg-paper p-5 shadow-2xl sm:rounded-[28px] sm:p-7"
          >
            {/* Шапка */}
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="pay-modal-title" className="font-display text-4xl leading-none font-extrabold">
                  Оплатить
                </h2>
                <p className="mt-1 text-sm text-ink-soft">
                  К оплате: <strong className="font-semibold text-ink tabular-nums">{formatPrice(total)}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                disabled={sending}
                aria-label="Закрыть окно оплаты"
                className="grid size-10 shrink-0 place-items-center rounded-full bg-ink/6 text-ink transition hover:bg-ink/12 disabled:opacity-40"
              >
                <X className="size-5" />
              </button>
            </div>

            {/* Плашки выбора: Физлицо / Юрлицо */}
            <div className="mt-5 grid grid-cols-2 gap-2.5" role="tablist" aria-label="Тип плательщика">
              <button
                type="button"
                role="tab"
                aria-selected={tab === "person"}
                disabled={sending}
                onClick={() => setTab("person")}
                className={`flex flex-col items-start gap-1 rounded-2xl border-2 p-3.5 text-left transition ${
                  tab === "person"
                    ? "border-tarp bg-tarp text-paper shadow-sm"
                    : "border-line bg-chalk/40 text-ink hover:border-ink/40"
                }`}
              >
                <span className="flex items-center gap-2 font-semibold">
                  <User className="size-4 shrink-0" aria-hidden />
                  Физлицо
                </span>
                <span className={`text-xs ${tab === "person" ? "text-paper/75" : "text-ink-soft"}`}>
                  Карта, СБП, Яндекс Пэй
                </span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={tab === "company"}
                disabled={sending}
                onClick={() => setTab("company")}
                className={`flex flex-col items-start gap-1 rounded-2xl border-2 p-3.5 text-left transition ${
                  tab === "company"
                    ? "border-tarp bg-tarp text-paper shadow-sm"
                    : "border-line bg-chalk/40 text-ink hover:border-ink/40"
                }`}
              >
                <span className="flex items-center gap-2 font-semibold">
                  <Building2 className="size-4 shrink-0" aria-hidden />
                  Юрлицо / ИП
                </span>
                <span className={`text-xs ${tab === "company" ? "text-paper/75" : "text-ink-soft"}`}>
                  Безнал по счёту, без НДС
                </span>
              </button>
            </div>

            {error && (
              <p className="mt-4 rounded-xl bg-danger/10 p-3 text-sm text-danger" role="alert">
                {error}
              </p>
            )}

            {/* Содержимое вкладки */}
            {tab === "person" ? (
              <div className="mt-5 flex flex-col gap-2.5" role="tabpanel">
                {paymentsEnabled && (
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => onPayPerson("pay")}
                    className="btn btn-strap min-h-14 w-full justify-start px-4 disabled:opacity-60"
                  >
                    {sending && sendingIntent === "pay" ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <CreditCard className="size-5" aria-hidden />}
                    <span className="text-left">
                      <span className="block font-bold">Ozon Pay</span>
                      <span className="block text-xs font-normal text-ink/75">Банковская карта или СБП</span>
                    </span>
                  </button>
                )}

                {extra.yandex && (
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => onPayPerson("yandex")}
                    className="btn btn-ghost min-h-14 w-full justify-start px-4 disabled:opacity-60"
                  >
                    {sending && sendingIntent === "yandex" ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <Wallet className="size-5" aria-hidden />}
                    <span className="text-left">
                      <span className="block font-bold">Яндекс Пэй</span>
                      <span className="block text-xs font-normal text-ink-soft">Банковская карта, баллы Плюса</span>
                    </span>
                  </button>
                )}

                {extra.split && (
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => onPayPerson("split")}
                    className="btn btn-ghost min-h-12 w-full justify-start px-4 disabled:opacity-60"
                  >
                    {sending && sendingIntent === "split" ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <CalendarClock className="size-5" aria-hidden />}
                    Сплит: оплата частями
                  </button>
                )}

                {!paymentsEnabled && !extra.yandex && !extra.split && (
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => onPayPerson("pay")}
                    className="btn btn-strap min-h-14 w-full text-base disabled:opacity-60"
                  >
                    {sending ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <CreditCard className="size-5" aria-hidden />}
                    Оформить заказ
                  </button>
                )}

                <p className="mt-1 text-xs text-ink-soft">
                  {paymentsEnabled || extra.yandex || extra.split
                    ? "После выбора вы перейдёте на защищённую страницу оплаты. Электронный чек придёт на указанный email."
                    : "Ссылку на оплату картой или СБП пришлём на почту или в мессенджер после проверки заказа."}
                </p>
              </div>
            ) : (
              <form onSubmit={submitCompany} noValidate className="mt-5 flex flex-col gap-3" role="tabpanel">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="flex flex-col gap-1">
                    <label htmlFor="c-inn" className="text-sm font-semibold">
                      ИНН <span className="text-danger">*</span>
                    </label>
                    <input
                      id="c-inn"
                      inputMode="numeric"
                      maxLength={12}
                      placeholder="10 цифр (ООО) или 12 (ИП)"
                      value={inn}
                      onChange={(e) => {
                        setInn(e.target.value.replace(/\D/g, "").slice(0, 12));
                        if (fieldErrors.inn) setFieldErrors((p) => ({ ...p, inn: undefined }));
                      }}
                      className="field min-h-11 py-2 tabular-nums"
                      aria-invalid={!!fieldErrors.inn}
                    />
                    {fieldErrors.inn && <p className="text-xs text-danger">{fieldErrors.inn}</p>}
                  </div>

                  <div className="flex flex-col gap-1">
                    <label htmlFor="c-kpp" className="flex items-baseline justify-between gap-2 text-sm font-semibold">
                      <span>КПП</span>
                      <span className="text-xs font-normal text-ink-soft">{isIp ? "для ИП не нужен" : "если есть"}</span>
                    </label>
                    <input
                      id="c-kpp"
                      inputMode="numeric"
                      maxLength={9}
                      disabled={isIp}
                      placeholder={isIp ? "—" : "9 цифр"}
                      value={isIp ? "" : kpp}
                      onChange={(e) => {
                        setKpp(e.target.value.replace(/\D/g, "").slice(0, 9));
                        if (fieldErrors.kpp) setFieldErrors((p) => ({ ...p, kpp: undefined }));
                      }}
                      className="field min-h-11 py-2 tabular-nums disabled:opacity-50"
                      aria-invalid={!!fieldErrors.kpp}
                    />
                    {fieldErrors.kpp && <p className="text-xs text-danger">{fieldErrors.kpp}</p>}
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="c-name" className="text-sm font-semibold">
                    Название организации или ИП <span className="text-danger">*</span>
                  </label>
                  <input
                    id="c-name"
                    placeholder="ООО «СтройТент» или ИП Иванов Иван Иванович"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (fieldErrors.name) setFieldErrors((p) => ({ ...p, name: undefined }));
                    }}
                    className="field min-h-11 py-2"
                    aria-invalid={!!fieldErrors.name}
                  />
                  {fieldErrors.name && <p className="text-xs text-danger">{fieldErrors.name}</p>}
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="c-address" className="flex items-baseline justify-between gap-2 text-sm font-semibold">
                    <span>Юридический адрес</span>
                    <span className="text-xs font-normal text-ink-soft">необязательно</span>
                  </label>
                  <input
                    id="c-address"
                    placeholder="190000, г. Санкт-Петербург, ул. ..."
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="field min-h-11 py-2"
                  />
                </div>

                <p className="rounded-xl bg-chalk/70 px-3.5 py-2.5 text-xs text-ink-soft">
                  Индивидуальный счёт на оплату (без НДС) откроется сразу на сайте — его можно распечатать или сохранить в PDF.
                  {email ? (
                    <>
                      {" "}
                      Копия счёта автоматически уйдёт на <strong className="font-semibold text-ink">{email}</strong> (если не видите письмо — проверьте папку «Спам»).
                    </>
                  ) : null}
                </p>

                <button type="submit" disabled={sending} className="btn btn-strap mt-1 min-h-14 w-full text-base disabled:opacity-60">
                  {sending && sendingIntent === "invoice" ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <FileText className="size-5" aria-hidden />}
                  Выставить счёт
                </button>
              </form>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
