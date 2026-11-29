import { afterEach, describe, expect, it, vi } from "vitest";

// Fake credentials, set before the env module is loaded (real requests are never sent: fetch is stubbed).
vi.hoisted(() => {
  process.env.VONAGE_API_KEY = "key";
  process.env.VONAGE_API_SECRET = "secret";
});

import { cleanName, cleanPhone } from "./accounts";
import * as mod from "./vonage";

describe("login input checks", () => {
  it("accepts names and international phone numbers", () => {
    expect(cleanName("  Sir  Lancelot ")).toBe("Sir Lancelot");
    expect(cleanPhone("+49 151 1234-5678")).toBe("+4915112345678");
  });
  it("rejects bad names and numbers", () => {
    expect(cleanName("<b>")).toBeNull();
    expect(cleanName("x")).toBeNull();
    expect(cleanPhone("015112345678")).toBeNull(); // no country code
    expect(cleanPhone("+12")).toBeNull();
  });
});

describe("Vonage Verify client (simulated API)", () => {
  afterEach(() => vi.unstubAllGlobals());

  const reply = (status: number, body: unknown) =>
    vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));

  it("starts an SMS verification with basic auth", async () => {
    const fetch = reply(202, { request_id: "c11236f4-00bf-4b89-84ba-88b25df97315" });
    vi.stubGlobal("fetch", fetch);
    await expect(mod.startVerification("+4915112345678")).resolves.toBe("c11236f4-00bf-4b89-84ba-88b25df97315");
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.nexmo.com/v2/verify/");
    expect((init.headers as Record<string, string>).Authorization).toBe("Basic " + Buffer.from("key:secret").toString("base64"));
    expect(JSON.parse(init.body as string).workflow).toEqual([{ channel: "sms", to: "4915112345678" }]);
  });

  it("accepts a completed check and reports a wrong code", async () => {
    vi.stubGlobal("fetch", reply(200, { request_id: "x", status: "completed" }));
    await expect(mod.checkCode("x", "123456")).resolves.toBeUndefined();
    vi.stubGlobal(
      "fetch",
      reply(400, { type: "https://www.developer.vonage.com/api-errors/verify#invalid-code", title: "Invalid Code", detail: "The code you provided does not match the expected value." }),
    );
    await expect(mod.checkCode("x", "000000")).rejects.toMatchObject({ code: "invalid-code", status: 400 });
  });
});
