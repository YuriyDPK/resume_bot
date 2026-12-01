import { afterEach, describe, expect, it, vi } from "vitest";
import { chromium, type Browser } from "playwright";
import { tryOpenAICaptcha } from "@/lib/hh/openai-captcha";

vi.mock("@/lib/openai-key", () => ({ readOpenAIKey: vi.fn(async () => "sk-fixture-not-a-real-secret") }));
vi.mock("@/lib/log", () => ({ writeLog: vi.fn() }));

describe("OpenAI image challenge", () => {
  let browser: Browser | undefined;
  afterEach(async () => { vi.unstubAllGlobals(); await browser?.close(); });
  it("sends only the image and submits one recognized answer on the same form", async () => {
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage();
    await page.setContent(`<main><p>Private resume information</p><div role="dialog"><h2>Пройдите капчу</h2><img style="display:block" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='100' height='30'%3E%3Crect width='100' height='30' fill='white'/%3E%3C/svg%3E"><input placeholder="Текст с картинки"><button onclick="window.answer=document.querySelector('input').value">Отправить</button></div></main>`);
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ output: [{ type: "message", content: [{ type: "output_text", text: "пример текста" }] }] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await tryOpenAICaptcha(page, () => true)).toBe(true);
    expect(await page.evaluate(() => (window as unknown as { answer: string }).answer)).toBe("пример текста");
    const request = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const body = JSON.parse(String(request[1].body));
    expect(body.model).toBe("gpt-6-luna");
    expect(JSON.stringify(body)).not.toContain("Private resume information");
    expect(body.input[0].content[1].image_url).toMatch(/^data:image\/png;base64,/);
  });
  it("does not touch an unrelated page", async () => {
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage();
    await page.setContent('<button>Отправить</button>');
    const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock);
    expect(await tryOpenAICaptcha(page, () => true)).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("does not submit model refusals", async () => {
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage();
    await page.setContent(`<div><h2>Пройдите капчу</h2><img style="display:block" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='100' height='30'%3E%3Crect width='100' height='30'/%3E%3C/svg%3E"><input placeholder="Текст с картинки"><button onclick="window.clicked=true">Отправить</button></div>`);
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ output: [{ content: [{ type: "refusal", refusal: "Cannot help" }] }] }), { status: 200 })));
    expect(await tryOpenAICaptcha(page, () => true)).toBe(false);
    expect(await page.evaluate(() => (window as unknown as { clicked?: boolean }).clicked)).toBeUndefined();
  });
});
