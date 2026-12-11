import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { mapCampaignRows, mapDeviceRows, mapLocationRows } from "../ads";
import { decryptSecret, encryptSecret, signState, verifyState } from "../crypto";
import { mapDaily, mapPages, mapSources } from "../ga4";

const key = randomBytes(32);

describe("secret encryption", () => {
  it("round-trips and never repeats ciphertext", () => {
    const a = encryptSecret("1//refresh-token", key);
    const b = encryptSecret("1//refresh-token", key);
    expect(a).not.toBe(b);
    expect(a).not.toContain("refresh-token");
    expect(decryptSecret(a, key)).toBe("1//refresh-token");
  });
  it("rejects tampering and the wrong key", () => {
    const enc = encryptSecret("secret", key);
    const parts = enc.split(".");
    parts[3] = Buffer.from("tampered").toString("base64url");
    expect(() => decryptSecret(parts.join("."), key)).toThrow();
    expect(() => decryptSecret(enc, randomBytes(32))).toThrow();
  });
});

describe("OAuth state", () => {
  const state = { c: "company", u: "user", p: "ga4" as const, n: "nonce", exp: 2_000_000 };
  it("verifies a good state", () => {
    expect(verifyState(signState(state, key), 1_000_000, key)).toEqual(state);
  });
  it("rejects expired, tampered and foreign states", () => {
    const signed = signState(state, key);
    expect(verifyState(signed, 3_000_000, key)).toBeNull();
    const [body, sig] = signed.split(".");
    const forged = Buffer.from(JSON.stringify({ ...state, c: "other" })).toString("base64url");
    expect(verifyState(`${forged}.${sig}`, 1_000_000, key)).toBeNull();
    expect(verifyState(`${body}.AAAA`, 1_000_000, key)).toBeNull();
    expect(verifyState(signed, 1_000_000, randomBytes(32))).toBeNull();
  });
});

describe("GA4 mapping", () => {
  it("maps daily, source and page reports", () => {
    const daily = mapDaily({ rows: [{ dimensionValues: [{ value: "20261201" }], metricValues: [{ value: "1200" }, { value: "900" }, { value: "700" }, { value: "34" }] }] });
    expect(daily[0]).toEqual({ stat_date: "2026-12-01", sessions: 1200, users: 900, engaged_sessions: 700, conversions: 34 });
    const sources = mapSources({ rows: [{ dimensionValues: [{ value: "20261201" }, { value: "google / cpc" }], metricValues: [{ value: "400" }, { value: "12" }] }] });
    expect(sources[0]).toMatchObject({ source_medium: "google / cpc", sessions: 400, conversions: 12 });
    const pages = mapPages({ rows: [{ dimensionValues: [{ value: "20261201" }, { value: "" }], metricValues: [{ value: "5" }, { value: "0" }] }] });
    expect(pages[0].landing_page).toBe("(not set)");
  });
});

describe("Google Ads mapping", () => {
  it("converts micros to money and channel enums to names", () => {
    const rows = mapCampaignRows([
      { campaign: { id: "1", name: "Brand", advertisingChannelType: "SEARCH" }, segments: { date: "2026-12-01" }, metrics: { impressions: "1000", clicks: "120", costMicros: "150500000", conversions: 9.5, conversionsValue: 1080.256 } },
    ]);
    expect(rows[0]).toEqual({ external_id: "1", name: "Brand", campaign_type: "Search", stat_date: "2026-12-01", impressions: 1000, clicks: 120, spend: 150.5, conversions: 9.5, conversion_value: 1080.26 });
  });
  it("maps devices and resolves location names with a fallback", () => {
    expect(mapDeviceRows([{ segments: { date: "2026-12-01", device: "MOBILE" }, metrics: { clicks: "5", costMicros: "2000000" } }])[0]).toMatchObject({ value: "Mobile", spend: 2, clicks: 5 });
    const names = new Map([["geoTargetConstants/21137", "California"]]);
    const loc = mapLocationRows(
      [
        { segments: { date: "2026-12-01", geoTargetState: "geoTargetConstants/21137" }, metrics: {} },
        { segments: { date: "2026-12-01", geoTargetState: "geoTargetConstants/99999" }, metrics: {} },
      ],
      names,
    );
    expect(loc.map((l) => l.value)).toEqual(["California", "Region 99999"]);
  });
});
