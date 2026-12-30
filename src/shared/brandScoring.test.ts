import { describe, expect, it } from "vitest";
import {
  extractCitedDomains,
  normalizeHost,
  visibilityScore,
} from "./brandScoring";

describe("normalizeHost", () => {
  it("lowercases and strips a leading www.", () => {
    expect(normalizeHost("WWW.Example.com")).toBe("example.com");
    expect(normalizeHost("shop.example.com")).toBe("shop.example.com");
  });
});

describe("extractCitedDomains", () => {
  it("reads scheme URLs only, normalized, deduped, in first-seen order", () => {
    expect(
      extractCitedDomains(
        "Вж https://www.Example.com/a и https://sub.example.com/b, пак https://example.com/c",
      ),
    ).toEqual(["example.com", "sub.example.com"]);
  });

  it("ignores bare domains, emails and non-http links", () => {
    expect(
      extractCitedDomains(
        "www.example.com, mail@example.org, ftp://example.net, or https://cited.io",
      ),
    ).toEqual(["cited.io"]);
  });
});

describe("visibilityScore", () => {
  it("is 0 without answers", () => {
    expect(visibilityScore([])).toBe(0);
  });

  it("rounds the mentioned share to a whole percent", () => {
    expect(
      visibilityScore([
        { mentioned: true },
        { mentioned: false },
        { mentioned: true },
      ]),
    ).toBe(67);
  });
});
