import { describe, expect, it } from "vitest";
import { heartGainedLine, heartLostLine, levelLine, milestoneLine, plural, shortName } from "./lines";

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
    expect(plural("volcano")).toBe("volcanoes");
  });
});

describe("levelLine and milestoneLine", () => {
  it("never says how many monsters were slain", () => {
    for (let i = 0; i < 50; i++) {
      expect(levelLine(3, { slain: 17, treasure: 4, hits: 0 })).not.toMatch(/17/);
      expect(milestoneLine(Array(10).fill("penguin"))).not.toMatch(/\d/);
    }
  });

  it("names the most common monster", () => {
    const line = milestoneLine(["slime", "penguin", "penguin", "goblin", "penguin"]);
    expect(line).toMatch(/penguins/i);
    expect(line).not.toMatch(/\d/);
  });
  it("stays generic when every monster is different", () => {
    expect(milestoneLine(["slime", "goblin", "ghost"])).not.toMatch(/slime|goblin|ghost/);
  });
});

describe("heartLostLine", () => {
  it("has short lines for each situation", () => {
    for (const left of [2, 1, 0]) {
      const line = heartLostLine(left);
      expect(line.length).toBeGreaterThan(2);
      expect(line.length).toBeLessThanOrEqual(140);
    }
  });
});

describe("cooldown", () => {
  it("does not repeat a wave line within 10 lines", () => {
    const said: string[] = [];
    for (let i = 0; i < 200; i++) said.push(milestoneLine(Array(5).fill("ghost")).replace(/ (Who's next\?|Keep them coming!|Unstoppable!|For glory!|Too easy!|Is that all\?|Ha!|What's next\?)$/, ""));
    for (let i = 0; i < said.length; i++) expect(said.slice(Math.max(0, i - 10), i)).not.toContain(said[i]);
  });
  it("does not repeat a greeting within 10 lines", () => {
    const said = Array.from({ length: 60 }, () => levelLine(1, null));
    for (let i = 0; i < said.length; i++) expect(said.slice(Math.max(0, i - 10), i)).not.toContain(said[i]);
  });
});

describe("heartGainedLine", () => {
  it("has lines for a partial and a full recovery", () => {
    expect(heartGainedLine(false).length).toBeGreaterThan(2);
    expect(heartGainedLine(true).length).toBeGreaterThan(2);
  });
});
