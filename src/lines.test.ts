import { describe, expect, it } from "vitest";
import { milestoneLine, plural, shortName } from "./lines";

describe("shortName", () => {
  it("uses the preset label", () => {
    expect(shortName("flowchart of how a pull request gets merged")).toBe("flow chart");
  });
  it("shortens long words", () => {
    expect(shortName("cross-section of a volcano")).toBe("volcano");
    expect(shortName("a yellow Berlin U-Bahn train")).toBe("U-Bahn train");
    expect(shortName("angry penguin, wearing a crown")).toBe("angry penguin");
    expect(shortName("the water cycle")).toBe("water cycle");
  });
  it("keeps short names", () => {
    expect(shortName("penguin")).toBe("penguin");
    expect(shortName("a hot air balloon")).toBe("hot air balloon");
  });
});

describe("plural", () => {
  it("handles common endings", () => {
    expect(plural("penguin")).toBe("penguins");
    expect(plural("ghost")).toBe("ghosts");
    expect(plural("candy")).toBe("candies");
    expect(plural("döner kebab")).toBe("döner kebabs");
  });
});

describe("milestoneLine", () => {
  it("names the most common monster", () => {
    const line = milestoneLine(10, ["slime", "penguin", "penguin", "goblin", "penguin"]);
    expect(line).toMatch(/^10 monsters slain, mostly penguins! /);
  });
  it("stays generic when every monster is different", () => {
    expect(milestoneLine(20, ["slime", "goblin", "ghost"])).toMatch(/^20 monsters slain! /);
  });
});
