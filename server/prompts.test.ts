import { describe, expect, it } from "vitest";
import { cleanWord } from "./prompts";

describe("cleanWord", () => {
  it("accepts words with commas and other punctuation", () => {
    expect(cleanWord("angry penguin, wearing a top hat")).toBe("angry penguin, wearing a top hat");
    expect(cleanWord("Dragon (green)!")).toBe("dragon (green)!");
    expect(cleanWord("rock & roll guitar")).toBe("rock & roll guitar");
    expect(cleanWord("crème brûlée")).toBe("crème brûlée");
  });
  it("normalizes case and spaces", () => {
    expect(cleanWord("  Wizard   HAT ")).toBe("wizard hat");
  });
  it("rejects markup, braces, empty and overlong input", () => {
    expect(cleanWord("<script>")).toBeNull();
    expect(cleanWord("{x}")).toBeNull();
    expect(cleanWord(" ")).toBeNull();
    expect(cleanWord("a".repeat(81))).toBeNull();
    expect(cleanWord(42)).toBeNull();
  });
});
