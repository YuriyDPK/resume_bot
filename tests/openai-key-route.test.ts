import { beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE, GET, PUT } from "@/app/api/openai-key/route";
import { readOpenAIKey, saveOpenAIKey } from "@/lib/openai-key";
import { hhRunner } from "@/lib/hh/runner";

vi.mock("@/lib/openai-key", () => ({ readOpenAIKey: vi.fn(), saveOpenAIKey: vi.fn(), deleteOpenAIKey: vi.fn() }));
vi.mock("@/lib/hh/runner", () => ({ hhRunner: { getState: vi.fn() } }));

describe("OpenAI key endpoint", () => {
  beforeEach(() => { vi.clearAllMocks(); vi.mocked(hhRunner.getState).mockReturnValue({ running: false } as ReturnType<typeof hhRunner.getState>); });
  it("returns only whether a key is configured", async () => {
    vi.mocked(readOpenAIKey).mockResolvedValue("sk-test-secret");
    const response = await GET();
    expect(await response.json()).toEqual({ configured: true });
    expect(response.headers.get("cache-control")).toBe("no-store");
  });
  it("rejects writes from another origin and while a job is running", async () => {
    const crossOrigin = new Request("https://bot.example/api/openai-key", { method: "PUT", headers: { origin: "https://foreign.example", "content-type": "application/json" }, body: JSON.stringify({ key: "sk-test" }) });
    expect((await PUT(crossOrigin)).status).toBe(403);
    expect(saveOpenAIKey).not.toHaveBeenCalled();
    vi.mocked(hhRunner.getState).mockReturnValue({ running: true } as ReturnType<typeof hhRunner.getState>);
    expect((await DELETE(new Request("https://bot.example/api/openai-key", { method: "DELETE" }))).status).toBe(409);
  });
});
