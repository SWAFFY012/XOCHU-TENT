// ─────────────────────────────────────────────────────────────
// ЕДИНЫЙ КОНФИГ ЗАГЛУШЕК. Всё, что помечено TODO, замените на реальные данные.
// ─────────────────────────────────────────────────────────────

// origin приводит кириллический домен к punycode и убирает хвостовой слеш
const SITE_URL = new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://xn----jtbybvccot.xn--p1ai").origin;

export const site = {
  name: "Хочу Тент",
  legalName: "Индивидуальный предприниматель Аракелов Артур Азатович",
  legalNameShort: "ИП Аракелов Артур Азатович",
  inn: "236701853098",
  ogrn: "324237500372978",
  bank: {
    account: process.env.SELLER_BANK_ACCOUNT || "40802810400000627062",
    corrAccount: process.env.SELLER_BANK_CORR || "30101810645374525068",
    name: process.env.SELLER_BANK_NAME || 'ООО "ОЗОН Банк"',
    bik: process.env.SELLER_BANK_BIK || "044525068",
    inn: process.env.SELLER_BANK_INN || "9703077050",
    address:
      process.env.SELLER_BANK_ADDRESS ||
      "РФ, 123112, г. Москва, вн.тер.г. Муниципальный Округ Пресненский, Пресненская наб., дом 10, этаж 19",
  },
  // Основной домен: canonical, sitemap, robots, OG. Задаётся в NEXT_PUBLIC_SITE_URL (punycode или кириллицей)
  url: SITE_URL,
  domain: "хочу-тент.рф",
  phone: "+7 (988) 418-68-86",
  phoneHref: "tel:+79884186886",
  email: "HochuTent@yandex.ru",
  telegram: "https://t.me/tentgroup1",
  whatsapp: "https://api.whatsapp.com/message/D4NM63NZ7AMVC1?autoload=1&app_absent=0", // ссылка на чат WhatsApp от заказчика
  ozon: "https://www.ozon.ru/seller/hochutent/",
  city: "Янино-1",
  region: "Ленинградская область",
  address: "Ленинградская обл., Всеволожский р-н, г.п. Янино-1, тер. Три Холма, вх. 3/1",
  addressShort: "Янино-1, тер. Три Холма, вх. 3/1",
  addressNote: "Самовывоз ежедневно с 8:00 до 20:00. Когда заказ будет готов, мы позвоним и договоримся о времени.",
  hours: "Ежедневно 8:00–20:00",
  /** часы работы для поисковиков (schema.org) */
  hoursSchema: "Mo-Su 08:00-20:00",
  /** отгрузка в службы доставки */
  shipDays: "ежедневно, кроме 31 декабря и 1 января",
  // Точка «ХОЧУТЕНТ» в Яндекс Картах
  map: { lat: 59.935169, lon: 30.545352 }, // координаты организации в Яндекс Картах (oid yandexOrgId)
  yandexOrgId: "181363525341",
  yandexOrgUrl: "https://yandex.ru/maps/org/khochutent/181363525341/",
  yandexVerification: "", // TODO: код из Яндекс Вебмастера
  // Цифры с витрины Ozon (на 11.10.2026). Обновляйте вручную.
  ozonStats: { rating: "4,9", reviews: "5 246", orders: "13,1 тыс." },
  productionDays: "1–3 рабочих дня",
  responseTime: "15 минут", // менеджер перезванивает в рабочее время
  foundedYear: 2019, // TODO
  workshopArea: "600 м²", // TODO
  dailyOutput: "больше 200 изделий в день", // подтвердил заказчик 28.10.2026
  // Сроки, на которые ссылаются оферта, «Доставка и оплата» и корзина
  shipStandard: "1–2 дня", // отгрузка стандартных размеров
  handoverDays: 3, // передача в ТК: до N дней с момента заказа или готовности
  pickupReadyDays: 3, // самовывоз: сообщим о готовности в течение N рабочих дней
  legalEdition: "23 октября 2026 года", // дата редакции оферты, возврата и доставки
} as const;

/**
 * Онлайн-оплата через Ozon Pay. Пока false — «Оформить и оплатить» создаёт заказ,
 * а ссылку на оплату присылает менеджер. true — покупатель уходит на платёжную форму.
 */
export const paymentsEnabled = process.env.NEXT_PUBLIC_PAYMENTS_ENABLED === "true";

/**
 * Кто и когда оплачивает доставку транспортной компанией. Заказчик: только при получении, не на сайте.
 * "on_receipt" — покупатель платит ТК при получении; "with_order" — доставка оплачивается онлайн вместе с товаром.
 */
export const deliveryPayment: "on_receipt" | "with_order" = "on_receipt";

/**
 * Изделия, для которых свой размер нельзя оплатить сразу: цену подтверждает менеджер.
 * Для остальных цена из калькулятора итоговая. TODO: подтвердить список у заказчика.
 */
export const customQuoteOnly: readonly string[] = [];

/**
 * Изделия только по заявке, в любом размере: менеджер обсуждает детали с покупателем
 * и потом присылает ссылку на оплату. Сейчас пусто: мягкие окна можно оплатить на сайте (см. quoteAdvisedProducts).
 */
export const quoteOnlyProducts: readonly string[] = [];

/**
 * Изделия, по которым лучше сначала связаться с менеджером (замер, крепление), но оплатить на сайте можно сразу:
 * мягкие окна. В корзине и в карточке показывается предупреждение, а менеджеру в сообщении об оплате — пометка.
 */
export const quoteAdvisedProducts: readonly string[] = ["myagkoe-okno", "myagkoe-okno-tonirovannoe"];
export const isQuoteAdvised = (slug: string) => quoteAdvisedProducts.includes(slug);

/**
 * Цена 1 м² — прайс заказчика (28.10.2026) вместо цен Ozon из data/prices.xlsx.
 * По ней считаются и свой размер, и готовые размеры из списка (площадь × цена м², вверх до 10 ₽):
 * калькулятор, карточки, «от … ₽», проверка заказа на сервере.
 * Число — для всех вариантов товара, объект — по вариантам (пропитка, люверсы).
 */
export const customPricePerM2: Readonly<Record<string, number | Readonly<Record<string, number>>>> = {
  "tent-oxford": 392, // поправки от площади — sizeRule ниже
  "tent-pvh": 482,
  "myagkoe-okno": 1800,
  "myagkoe-okno-tonirovannoe": 2000,
  "shtora-pvh": 800,
  "shtora-oxford": 750,
  "shtora-brezent": 800,
  "tent-brezent": { "ВО — водоупорная": 460, "СКПВ — от гнили и плесени": 460, "ОП — огнеупорная": 450 },
  // Ткани заказчик считает за погонный метр: цена м² = цена п. м / ширина рулона
  "tkan-brezent": 300 / 0.9,
  "tkan-oxford": 320 / 1.5,
};

/**
 * Поправка к цене м² от площади изделия (заказчик, 29.10.2026). Оксфорд:
 * до 6×6 (до 36 м² включительно) из каталога — по прайсу, свой размер — +10%; больше 36 м² — −10% для всех.
 */
const sizeRule: Readonly<Record<string, { upTo: number; custom: number; over: number }>> = {
  "tent-oxford": { upTo: 36, custom: 1.1, over: 0.9 },
};

/** Цена 1 м² для изделия этой площади: прайс с поправкой sizeRule, до целого рубля. */
export function sizePricePerM2(slug: string, perM2: number, area: number, custom: boolean) {
  const r = sizeRule[slug];
  if (!r) return perM2;
  return Math.round(perM2 * (area > r.upTo ? r.over : custom ? r.custom : 1));
}

/** Позиция оформляется заявкой, а не оплатой: окна целиком или свой размер из customQuoteOnly. */
export const isQuoteOnly = (slug: string, custom: boolean) => quoteOnlyProducts.includes(slug) || (custom && customQuoteOnly.includes(slug));

/**
 * Службы доставки и способы получения у каждой (заказчик оставил СДЭК и Ozon, 29.10.2026). Стоимость считается по API (lib/delivery),
 * без ключей службы — «рассчитает менеджер».
 */
export const deliveryServices = [
  { id: "cdek", title: "СДЭК", modes: ["pvz", "door"], pvzLabel: "до пункта выдачи", note: "пункт выдачи или курьер, места до 1000 кг" },
  { id: "ozon", title: "Ozon Логистика", modes: ["pvz"], pvzLabel: "до пункта выдачи Ozon", note: "пункт выдачи Ozon" },
] as const;
export type DeliveryServiceId = (typeof deliveryServices)[number]["id"];

/**
 * Службы, в которых отправление создаётся автоматически сразу после оплаты (lib/orders/shipment.ts).
 * Остальным отправление создаёт менеджер кнопкой в /admin.
 */
export const autoShipment: readonly DeliveryServiceId[] = ["cdek", "ozon"];

/**
 * Откуда отправляем: курьер «Хочу Тент» отвозит груз в пункт приёма службы в Санкт-Петербурге.
 * TODO: уточнить у заказчика пункт СДЭК, куда сдают груз (CDEK_SHIPMENT_POINT).
 */
export const shipFrom = {
  city: "Санкт-Петербург",
};

/** Маршрут до самовывоза в Яндекс Картах */
export const routeUrl = `https://yandex.ru/maps/?rtext=~${site.map.lat}%2C${site.map.lon}&rtt=auto`;

// Фото товаров: npm run images -- "<папка>" <slug>  (см. scripts/import-images.mjs)

// Плотности и характеристики материалов. TODO: проверить по паспортам ткани.
export const materialSpecs: Record<string, { density: string; temp: string; life: string; extra: string[] }> = {
  brezent: {
    density: "360–430 г/м²",
    temp: "от −40 до +70 °C",
    life: "5–7 лет", // TODO
    extra: ["Хлопковая ткань высокоплотного плетения", "Дышит: под ней не скапливается конденсат", "Не боится сильного ветра, солнца и мороза"],
  },
  oxford: {
    density: "280 г/м²",
    temp: "от −30 до +70 °C",
    life: "3–5 лет",
    extra: ["Высокоплотная структура ткани", "Двойной подгиб по краю и прочный шов", "Выдерживает ветер, дождь и солнце"],
  },
  pvh: {
    density: "630–650 г/м²", // TODO
    temp: "от −40 до +70 °C",
    life: "7–10 лет",
    extra: ["Полиэстеровая сетка, залитая ПВХ с двух сторон", "Полностью непромокаемый, моется водой", "Сварка швов ТВЧ и горячим воздухом"],
  },
  "pvh-clear": {
    density: "700 мкм",
    temp: "от −30 до +60 °C",
    life: "5–7 лет",
    extra: ["Водонепроницаемость: дождь и снег остаются снаружи", "Теплоизоляция: сохраняет тепло в беседке", "Электроизоляция"],
  },
  mesh: {
    density: "80 г/м²",
    temp: "от −40 до +70 °C",
    life: "3–5 лет", // TODO
    extra: ["Затенение 80%", "Пропускает воздух", "Выдерживает сильный ветер и солнце"],
  },
};
