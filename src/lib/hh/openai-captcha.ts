import type { Page } from "playwright";
import { readOpenAIKey } from "@/lib/openai-key";
import { writeLog } from "@/lib/log";

/** Attempts only HH's visible image-and-text challenge; never screenshots the surrounding page. */
export async function tryOpenAICaptcha(page: Page, stillAllowed: () => boolean) {
  const key = await readOpenAIKey();
  if (!key || !stillAllowed()) return false;
  const heading = page.getByText(/^пройдите капчу[.!]?$/i).first();
  if (!await heading.isVisible().catch(() => false)) return false;
  const dialog = heading.locator('xpath=ancestor::*[.//input[@placeholder="Текст с картинки"] and .//img][1]');
  const input = dialog.getByPlaceholder(/^текст с картинки$/i).first();
  const button = dialog.getByRole("button", { name: /^отправить$/i }).first();
  if (!await input.isVisible().catch(() => false) || !await button.isVisible().catch(() => false)) return false;
  const headingBox = await heading.boundingBox();
  const inputBox = await input.boundingBox();
  if (!headingBox || !inputBox) return false;
  const images = dialog.locator("img:visible");
  let image: ReturnType<typeof images.nth> | undefined;
  for (let index = 0; index < Math.min(await images.count(), 10); index++) {
    const candidate = images.nth(index);
    const box = await candidate.boundingBox();
    if (box && box.width >= 80 && box.height >= 20 && box.width <= 1000 && box.height <= 500 &&
        box.y >= headingBox.y + headingBox.height && box.y + box.height <= inputBox.y &&
        box.x < inputBox.x + inputBox.width && box.x + box.width > inputBox.x) { image = candidate; break; }
  }
  if (!image) return false;
  const png = await image.screenshot({ type: "png", timeout: 5000 });
  if (!stillAllowed()) return false;
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(30000),
    body: JSON.stringify({ model: "gpt-6-luna", store: false, reasoning: { effort: "none" }, max_output_tokens: 80,
      input: [{ role: "user", content: [{ type: "input_text", text: "Перепиши текст с изображения точно. Верни только текст без пояснений." },
        { type: "input_image", image_url: `data:image/png;base64,${png.toString("base64")}`, detail: "high" }] }] })
  });
  if (!response.ok) {
    await writeLog("warn", "OpenAI не принял запрос распознавания CAPTCHA", { status: response.status });
    return false;
  }
  if (!stillAllowed()) return false;
  const payload = await response.json();
  const parts: unknown[] = Array.isArray(payload.output) ? payload.output : [];
  const text = parts.flatMap((item) => {
    if (!item || typeof item !== "object" || !("content" in item) || !Array.isArray(item.content)) return [];
    return item.content.flatMap((part: { type?: string; text?: unknown }) => part.type === "output_text" && typeof part.text === "string" ? [part.text] : []);
  }).join(" ").trim();
  if (!/^[\p{L}\p{N}]+(?:[ -][\p{L}\p{N}]+){0,3}$/u.test(text) || text.length > 80 || !stillAllowed()) return false;
  if (!await input.isVisible().catch(() => false) || !await image.isVisible().catch(() => false)) return false;
  const current = await image.screenshot({ type: "png", timeout: 5000 });
  if (!current.equals(png) || !stillAllowed() || (await input.inputValue()).trim()) return false;
  await input.fill(text);
  if (!stillAllowed()) return false;
  await button.click({ timeout: 5000 });
  await writeLog("info", "Отправлен распознанный текст CAPTCHA в HH");
  return true;
}
