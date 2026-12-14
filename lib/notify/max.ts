import "server-only";

const MESSAGE_LIMIT = 4000;
const entities: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"' };

function messageParts(html: string) {
  if (html.length <= MESSAGE_LIMIT) return [{ text: html, format: "html" }];

  // For long orders, split plain text so markup and escaped entities stay intact.
  const plain = html.replace(/<\/?b>/g, "").replace(/&(?:amp|lt|gt|quot);/g, (entity) => entities[entity]);
  const parts: { text: string; format: null }[] = [];
  let remaining = plain;
  while (remaining.length > MESSAGE_LIMIT) {
    const lineBreak = remaining.lastIndexOf("\n", MESSAGE_LIMIT);
    const boundary = lineBreak > 0 ? lineBreak : remaining.slice(0, MESSAGE_LIMIT).replace(/[\uD800-\uDBFF]$/, "").length;
    parts.push({ text: remaining.slice(0, boundary), format: null });
    remaining = remaining.slice(boundary).replace(/^\n/, "");
  }
  if (remaining) parts.push({ text: remaining, format: null });
  return parts;
}

export async function notifyMax(orderId: string, html: string): Promise<void> {
  const token = process.env.MAX_BOT_TOKEN?.trim();
  const recipients = new Set((process.env.MAX_USER_IDS ?? "").split(",").map((id) => id.trim()).filter(Boolean));
  if (!token || !recipients.size) return;

  const parts = messageParts(html);
  await Promise.all([...recipients].map(async (userId) => {
    if (!/^[1-9]\d{0,18}$/.test(userId)) {
      console.error(`[max] заказ ${orderId}: неверный ID получателя`);
      return;
    }
    try {
      for (const [index, part] of parts.entries()) {
        if (index > 0) await new Promise((resolve) => setTimeout(resolve, 550));
        const response = await fetch(`https://platform-api2.max.ru/messages?user_id=${userId}`, {
          method: "POST",
          headers: { Authorization: token, "Content-Type": "application/json" },
          body: JSON.stringify({ text: part.text, ...(part.format ? { format: part.format } : {}), notify: true }),
          signal: AbortSignal.timeout(5000),
        });
        if (!response.ok) {
          console.error(`[max] заказ ${orderId}: HTTP ${response.status}, часть ${index + 1}`);
          return;
        }
      }
      console.info(`[max] заказ ${orderId}: отправлено`);
    } catch {
      console.error(`[max] заказ ${orderId}: ошибка соединения с API`);
    }
  }));
}
