const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");
const ts = require("typescript");

function load(file, mocks, env = {}) {
  const exports = {};
  const source = fs.readFileSync(file, "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  vm.runInNewContext(outputText, {
    exports, process: { env }, URLSearchParams, Error,
    require(name) {
      assert.ok(Object.hasOwn(mocks, name), name);
      return mocks[name];
    },
  });
  return exports;
}

function setup(readStatus) {
  const order = {
    id: "9999", status: "paid", items: [], comment: "", history: [],
    customer: { name: "Тест", phone: "79000000000" },
    delivery: { method: "carrier", service: "cdek", mode: "pvz", tariff: "136", point: { id: "TEST" } },
  };
  const messages = [];
  let creations = 0;
  const site = { autoShipment: ["cdek"] };
  const cdek = load("lib/delivery/cdek.ts", {
    "server-only": {}, "@/lib/site": site, "./coverage": {}, "./parcels": {},
    "./http": { memo: () => {}, fetchJson: async (url) => {
      if (url.includes("/oauth/token?")) return { access_token: "fake", expires_in: 3600 };
      if (url.endsWith("/orders")) {
        creations++;
        return { entity: { uuid: "test-uuid" }, requests: [{ state: "ACCEPTED" }] };
      }
      assert.ok(url.endsWith("/orders/test-uuid"));
      return readStatus();
    } },
  }, { CDEK_CLIENT_ID: "test", CDEK_CLIENT_SECRET: "test", CDEK_SHIPMENT_POINT: "TEST" });
  const providers = { deliveryProviders: { cdek: cdek.cdek } };
  const store = { getOrder: async () => order, updateOrder: async (_, update) => update(order) };
  const telegram = { esc: String, telegramReady: () => true, notifyManager: async (text) => messages.push(text) };
  const shipment = load("lib/orders/shipment.ts", {
    "server-only": {}, "@/lib/delivery": providers, "@/lib/delivery/cdek": cdek,
    "@/lib/notify/bitrix": { bitrixReady: () => false }, "@/lib/notify/telegram": telegram,
    "@/lib/site": site, "./messages": { serviceTitle: () => "СДЭК" }, "./store": store,
  });
  const admin = load("app/admin/actions.ts", {
    "next/cache": { refresh() {} }, "@/lib/admin-auth": { isAdmin: async () => true },
    "@/lib/delivery": providers, "@/lib/orders/messages": {}, "@/lib/orders/shipment": shipment,
    "@/lib/orders/store": store, "@/lib/orders/types": {}, "@/lib/notify/email": {},
    "@/lib/notify/max": { sendToMax: async () => {} }, "@/lib/notify/telegram": telegram,
  });
  return { shipment, admin, order, messages, creations: () => creations };
}

test("автооформление: UUID без накладной, включая недоступность проверки", async () => {
  for (const readStatus of [() => ({ entity: {}, requests: [{ state: "ACCEPTED" }] }),
    () => { throw new Error("timeout"); }]) {
    const s = setup(readStatus);
    await s.shipment.autoShip(s.order);
    assert.match(s.messages[0], /накладная не подтверждена/i);
    assert.doesNotMatch(s.messages[0], /передайте|создайте/i);
    assert.equal(s.order.delivery.carrierOrderId, "test-uuid");
    assert.equal(s.order.delivery.track, undefined);
    assert.equal(s.creations(), 1);
  }
});

test("автооформление: подтверждённая накладная", async () => {
  const s = setup(() => ({ entity: { cdek_number: "1234567890" } }));
  await s.shipment.autoShip(s.order);
  assert.match(s.messages[0], /1234567890.*Передайте/s);
  assert.equal(s.order.delivery.track, "1234567890");
});

test("автооформление: явный отказ сохраняет UUID и сообщает причину", async () => {
  const s = setup(() => ({ requests: [{ state: "INVALID", errors: [{ message: "Неверный тариф" }] }] }));
  await s.shipment.autoShip(s.order);
  assert.match(s.messages[0], /отклонил.*Неверный тариф/s);
  assert.doesNotMatch(s.messages[0], /передайте|создайте/i);
  assert.equal(s.order.delivery.carrierOrderId, "test-uuid");
  await s.shipment.createShipment(s.order.id);
  assert.equal(s.creations(), 1);
});

test("кнопка админки: заявка без подтверждённой накладной", async () => {
  const s = setup(() => ({ entity: {} }));
  assert.match(await s.admin.createShipment(null, { get: () => s.order.id }), /накладная не подтверждена/i);
  assert.equal(s.order.delivery.carrierOrderId, "test-uuid");
});
