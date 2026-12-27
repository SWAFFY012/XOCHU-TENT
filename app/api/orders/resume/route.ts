import { getOrder } from "@/lib/orders/store";

export async function POST(request: Request) {
  const input = await request.json().catch(() => null);
  const reply = (state: string) => Response.json({ state }, { headers: { "Cache-Control": "no-store" } });
  if (!input || typeof input.id !== "string" || !/^[A-Z0-9]{1,12}$/i.test(input.id) ||
      typeof input.url !== "string" || !input.url.startsWith("https://")) return reply("unknown");
  const order = await getOrder(input.id);
  if (!order || order.payment.url !== input.url || order.payment.provider === "invoice") return reply("unknown");
  if (order.payment.status === "paid") return reply("paid");
  if (order.status !== "new" || order.payment.status !== "pending") return reply("closed");
  return reply("pending");
}
