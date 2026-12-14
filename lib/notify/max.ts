import "server-only";
import { request } from "node:https";

// Russian Trusted Root CA from the official Госуслуги distribution. Scoped to MAX requests.
const MAX_CA = "-----BEGIN CERTIFICATE-----\r\nMIIFwjCCA6qgAwIBAgICEAAwDQYJKoZIhvcNAQELBQAwcDELMAkGA1UEBhMCUlUx\r\nPzA9BgNVBAoMNlRoZSBNaW5pc3RyeSBvZiBEaWdpdGFsIERldmVsb3BtZW50IGFu\r\nZCBDb21tdW5pY2F0aW9uczEgMB4GA1UEAwwXUnVzc2lhbiBUcnVzdGVkIFJvb3Qg\r\nQ0EwHhcNMjIwMzAxMjEwNDE1WhcNMzIwMjI3MjEwNDE1WjBwMQswCQYDVQQGEwJS\r\nVTE/MD0GA1UECgw2VGhlIE1pbmlzdHJ5IG9mIERpZ2l0YWwgRGV2ZWxvcG1lbnQg\r\nYW5kIENvbW11bmljYXRpb25zMSAwHgYDVQQDDBdSdXNzaWFuIFRydXN0ZWQgUm9v\r\ndCBDQTCCAiIwDQYJKoZIhvcNAQEBBQADggIPADCCAgoCggIBAMfFOZ8pUAL3+r2n\r\nqqE0Zp52selXsKGFYoG0GM5bwz1bSFtCt+AZQMhkWQheI3poZAToYJu69pHLKS6Q\r\nXBiwBC1cvzYmUYKMYZC7jE5YhEU2bSL0mX7NaMxMDmH2/NwuOVRj8OImVa5s1F4U\r\nzn4Kv3PFlDBjjSjXKVY9kmjUBsXQrIHeaqmUIsPIlNWUnimXS0I0abExqkbdrXbX\r\nYwCOXhOO2pDUx3ckmJlCMUGacUTnylyQW2VsJIyIGA8V0xzdaeUXg0VZ6ZmNUr5Y\r\nBer/EAOLPb8NYpsAhJe2mXjMB/J9HNsoFMBFJ0lLOT/+dQvjbdRZoOT8eqJpWnVD\r\nU+QL/qEZnz57N88OWM3rabJkRNdU/Z7x5SFIM9FrqtN8xewsiBWBI0K6XFuOBOTD\r\n4V08o4TzJ8+Ccq5XlCUW2L48pZNCYuBDfBh7FxkB7qDgGDiaftEkZZfApRg2E+M9\r\nG8wkNKTPLDc4wH0FDTijhgxR3Y4PiS1HL2Zhw7bD3CbslmEGgfnnZojNkJtcLeBH\r\nBLa52/dSwNU4WWLubaYSiAmA9IUMX1/RpfpxOxd4Ykmhz97oFbUaDJFipIggx5sX\r\nePAlkTdWnv+RWBxlJwMQ25oEHmRguNYf4Zr/Rxr9cS93Y+mdXIZaBEE0KS2iLRqa\r\nOiWBki9IMQU4phqPOBAaG7A+eP8PAgMBAAGjZjBkMB0GA1UdDgQWBBTh0YHlzlpf\r\nBKrS6badZrHF+qwshzAfBgNVHSMEGDAWgBTh0YHlzlpfBKrS6badZrHF+qwshzAS\r\nBgNVHRMBAf8ECDAGAQH/AgEEMA4GA1UdDwEB/wQEAwIBhjANBgkqhkiG9w0BAQsF\r\nAAOCAgEAALIY1wkilt/urfEVM5vKzr6utOeDWCUczmWX/RX4ljpRdgF+5fAIS4vH\r\ntmXkqpSCOVeWUrJV9QvZn6L227ZwuE15cWi8DCDal3Ue90WgAJJZMfTshN4OI8cq\r\nW9E4EG9wglbEtMnObHlms8F3CHmrw3k6KmUkWGoa+/ENmcVl68u/cMRl1JbW2bM+\r\n/3A+SAg2c6iPDlehczKx2oa95QW0SkPPWGuNA/CE8CpyANIhu9XFrj3RQ3EqeRcS\r\nAQQod1RNuHpfETLU/A2gMmvn/w/sx7TB3W5BPs6rprOA37tutPq9u6FTZOcG1Oqj\r\nC/B7yTqgI7rbyvox7DEXoX7rIiEqyNNUguTk/u3SZ4VXE2kmxdmSh3TQvybfbnXV\r\n4JbCZVaqiZraqc7oZMnRoWrXRG3ztbnbes/9qhRGI7PqXqeKJBztxRTEVj8ONs1d\r\nWN5szTwaPIvhkhO3CO5ErU2rVdUr89wKpNXbBODFKRtgxUT70YpmJ46VVaqdAhOZ\r\nD9EUUn4YaeLaS8AjSF/h7UkjOibNc4qVDiPP+rkehFWM66PVnP1Msh93tc+taIfC\r\nEYVMxjh8zNbFuoc7fzvvrFILLe7ifvEIUqSVIC/AzplM/Jxw7buXFeGP1qVCBEHq\r\n391d/9RAfaZ12zkwFsl+IKwE/OZxW8AHa9i1p4GO0YSNuczzEm4=\r\n-----END CERTIFICATE-----";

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

function postMax(userId: string, token: string, body: string) {
  return new Promise<number>((resolve, reject) => {
    const req = request(`https://platform-api2.max.ru/messages?user_id=${userId}`, {
      method: "POST",
      ca: MAX_CA,
      headers: { Authorization: token, "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body) },
      signal: AbortSignal.timeout(5000),
    }, (response) => {
      response.resume();
      resolve(response.statusCode ?? 0);
    });
    req.once("error", reject);
    req.end(body);
  });
}

export async function sendToMax(html: string): Promise<string[]> {
  const token = process.env.MAX_BOT_TOKEN?.trim();
  const recipients = new Set((process.env.MAX_USER_IDS ?? "").split(",").map((id) => id.trim()).filter(Boolean));
  if (!token || !recipients.size) return ["MAX не настроен: проверьте MAX_BOT_TOKEN и MAX_USER_IDS."];

  const parts = messageParts(html);
  return Promise.all([...recipients].map(async (userId) => {
    if (!/^[1-9]\d{0,18}$/.test(userId)) {
      return "Неверный ID получателя";
    }
    try {
      for (const [index, part] of parts.entries()) {
        if (index > 0) await new Promise((resolve) => setTimeout(resolve, 550));
        const status = await postMax(userId, token, JSON.stringify({
          text: part.text, ...(part.format ? { format: part.format } : {}), notify: true,
        }));
        if (status < 200 || status >= 300) return `HTTP ${status}, часть ${index + 1}`;
      }
      return "Отправлено";
    } catch {
      return "Ошибка HTTPS-соединения с MAX";
    }
  }));
}

export async function notifyMax(orderId: string, html: string): Promise<void> {
  if (!process.env.MAX_BOT_TOKEN?.trim() || !process.env.MAX_USER_IDS?.trim()) return;
  const results = await sendToMax(html);
  console.info(`[max] заказ ${orderId}: ${results.join("; ")}`);
}
