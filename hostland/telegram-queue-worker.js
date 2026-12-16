const url = "https://xn----jtbybvccot.xn--p1ai/api/telegram-queue";

async function queue(env, data) {
  const res = await fetch(url, {
    method: "POST",
    redirect: "manual",
    headers: { Authorization: "Bearer " + env.QUEUE_KEY, "Content-Type": "application/json" },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(15000)
  });
  if (!res.ok) throw new Error("Queue HTTP " + res.status);
  return res;
}

async function deliver(env, job) {
  const { id, lease, chat_id, text } = job;
  let messageId = 0;
  let retryAfter = 0;
  try {
    const response = await fetch("https://api.telegram.org/bot" + env.TELEGRAM_BOT_TOKEN + "/sendMessage", {
      method: "POST",
      redirect: "manual",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id, text, parse_mode: "HTML", disable_web_page_preview: true }),
      signal: AbortSignal.timeout(12000)
    });
    const body = await response.json();
    if (body.ok && String(body.result.chat.id) === String(chat_id)) messageId = body.result.message_id;
    retryAfter = body.parameters?.retry_after || 0;
    console.log("Telegram", id.slice(0, 8), String(chat_id).slice(-3), response.status, messageId);
  } catch {
    console.error("Telegram network error", id.slice(0, 8));
  }
  const result = { action: "finish", id, lease, messageId, retryAfter };
  try {
    await queue(env, result);
  } catch {
    await queue(env, result);
  }
}

export default {
  async scheduled(event, env) {
    if (!env.QUEUE_KEY || !env.TELEGRAM_BOT_TOKEN) throw new Error("Missing secrets");
    const response = await queue(env, { action: "claim" });
    const jobs = await response.json();
    const results = await Promise.allSettled(jobs.map(job => deliver(env, job)));
    if (results.some(r => r.status === "rejected")) throw new Error("Queue acknowledgement failed");
  },
  fetch() {
    return new Response("Not found", { status: 404 });
  }
};
