import type { DeliveryServiceId } from "@/lib/site";

/** Жизненный цикл заказа. Заявка менеджеру (kind: "lead") живёт в том же списке. */
export const ORDER_STATUSES = ["new", "paid", "in_production", "ready_for_pickup", "handed_to_carrier", "done", "cancelled"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const STATUS_LABEL: Record<OrderStatus, string> = {
  new: "Новый",
  paid: "Оплачен",
  in_production: "В производстве",
  ready_for_pickup: "Готов к самовывозу",
  handed_to_carrier: "Передан в ТК",
  done: "Выполнен",
  cancelled: "Отменён",
};

export type ContactMethod = "phone" | "telegram" | "whatsapp";

export type OrderItem = {
  slug: string;
  title: string;
  option: string;
  color: string;
  size: string;
  custom: boolean;
  /** свой размер, цену которого подтверждает менеджер: онлайн не оплачивается */
  quote: boolean;
  qty: number;
  /** цена за штуку, пересчитана на сервере */
  price: number;
  /** вес штуки, кг */
  weight: number;
  /** упаковка «Д×Ш×В», см */
  box: string;
};

export type OrderDelivery =
  | { method: "pickup" }
  | {
      method: "carrier";
      service: DeliveryServiceId;
      /** до пункта выдачи (терминала, отделения) или курьером до двери */
      mode: "pvz" | "door";
      city: string;
      /** адрес получателя (для двери) */
      address: string;
      /** выбранный пункт выдачи или терминал */
      point?: { id: string; name: string; address: string };
      /** стоимость доставки, ₽; null — считает менеджер */
      cost: number | null;
      /** срок в пути по расчёту службы, дней */
      days?: string;
      /** код тарифа службы из расчёта */
      tariff?: string;
      /** почему цену уточняет менеджер (крупный груз и т. п.) */
      note?: string;
      /** номер отправления в ТК */
      track?: string;
      /** номер заказа в системе ТК, если создан через API */
      carrierOrderId?: string;
    };

export type PaymentState = {
  provider: "ozonpay" | "yandexpay" | "invoice";
  /** через что платил покупатель: карта (Яндекс Пэй), Сплит или счёт юрлицу */
  method?: "pay" | "split" | "invoice";
  /** id платежа у провайдера */
  id?: string;
  status: "none" | "pending" | "paid" | "failed" | "refunded";
  /** ссылка на платёжную форму */
  url?: string;
  /** почему платёж не создался — для менеджера */
  error?: string;
  paidAt?: string;
  reconcile?: boolean;
  /** обработанные уведомления провайдера — для идемпотентности webhook */
  events: string[];
};

/** Откуда пришёл покупатель и как вёл себя в визите (по меткам объявления и данным браузера). */
export type OrderSource = {
  utmSource?: string;
  utmMedium?: string;
  /** номер кампании Директа (utm_campaign) */
  campaign?: string;
  /** номер объявления (utm_content) */
  ad?: string;
  /** ключевая фраза (utm_term) */
  term?: string;
  yclid?: boolean;
  clientId?: string;
  referrer?: string;
  landing?: string;
  /** сколько секунд длился визит до отправки заказа */
  seconds?: number;
  pages?: number;
};

export type CompanyDetails = {
  /** ИНН: 10 цифр (ООО/АО) или 12 цифр (ИП) */
  inn: string;
  /** КПП: 9 цифр, опционально (у ИП нет) */
  kpp?: string;
  /** Полное или сокращённое наименование организации / ИП */
  name: string;
  /** Юридический адрес (опционально) */
  address?: string;
};

export type Order = {
  /** номер для покупателя, например «1024» */
  id: string;
  kind: "order" | "lead";
  /** тип плательщика: физлицо (по умолчанию) или юрлицо / ИП */
  payerType?: "person" | "company";
  /** реквизиты юрлица / ИП для счёта */
  company?: CompanyDetails;
  createdAt: string;
  updatedAt: string;
  status: OrderStatus;
  customer: {
    name: string;
    phone: string;
    email: string;
    contact: ContactMethod;
    telegram: string;
  };
  comment: string;
  items: OrderItem[];
  /** сумма товаров, ₽ */
  itemsTotal: number;
  /** вес заказа, кг */
  weight: number;
  delivery: OrderDelivery;
  /** к оплате онлайн, ₽: товары (+ доставка, если оплачивается вместе с заказом) */
  total: number;
  payment: PaymentState;
  measurement?: Record<"goal" | "purchase", "pending" | "sending" | "accepted" | "rejected" | "unknown">;
  /** сделка в Битрикс24, созданная по заказу */
  crm?: { bitrixDealId?: number; bitrixError?: string };
  /** источник трафика и визит; у старых заказов нет */
  source?: OrderSource;
  /** согласие с офертой и обработкой ПД — когда и с какого IP */
  consent: { offer: boolean; personalData: boolean; at: string; ip: string };
  history: { at: string; status: OrderStatus; note?: string }[];
};
