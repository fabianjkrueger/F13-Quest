import { describe, expect, it } from "vitest";
import { clearance, jumpWindow, ruleAgent, type ObjectAhead } from "./agent";

const obj = (category: ObjectAhead["category"], distance: number, elevation = 0): ObjectAhead => ({
  category,
  distance,
  width: 64,
  height: 48,
  elevation,
});

describe("ruleAgent", () => {
  it("runs when nothing is ahead", () => {
    expect(ruleAgent.decide({ onGround: true, nearest: null })).toBe("run");
  });

  it("jumps when a hazard is close", () => {
    expect(ruleAgent.decide({ onGround: true, nearest: obj("hazard", 60) })).toBe("jump");
  });

  it("does not jump early or while in the air", () => {
    expect(ruleAgent.decide({ onGround: true, nearest: obj("hazard", 400) })).toBe("run");
    expect(ruleAgent.decide({ onGround: false, nearest: obj("hazard", 60) })).toBe("run");
  });

  it("attacks an enemy within reach, also in the air", () => {
    expect(ruleAgent.decide({ onGround: true, nearest: obj("enemy", 100) })).toBe("attack");
    expect(ruleAgent.decide({ onGround: false, nearest: obj("enemy", 100) })).toBe("attack");
    expect(ruleAgent.decide({ onGround: true, nearest: obj("enemy", 500) })).toBe("run");
  });

  it("attacks earlier with a longer reach", () => {
    expect(ruleAgent.decide({ onGround: true, nearest: obj("enemy", 250) })).toBe("run");
    expect(ruleAgent.decide({ onGround: true, nearest: obj("enemy", 250), reach: 200 })).toBe("attack");
  });

  it("runs into pickups on the ground", () => {
    expect(ruleAgent.decide({ onGround: true, nearest: obj("pickup", 20) })).toBe("run");
  });

  it("jumps for pickups in the air when close", () => {
    expect(ruleAgent.decide({ onGround: true, nearest: obj("pickup", 30, 130) })).toBe("jump");
    expect(ruleAgent.decide({ onGround: true, nearest: obj("pickup", 300, 130) })).toBe("run");
  });
});

describe("jumpWindow", () => {
  it("is a usable range for a low hazard", () => {
    const w = jumpWindow(48, 64)!;
    expect(w.max - w.min).toBeGreaterThan(60);
  });
  it("is null when the jump cannot reach the height", () => {
    expect(jumpWindow(400, 50)).toBeNull();
    expect(clearance(400)).toBe(0);
  });
  it("jumps for a tall, narrow hazard at the right moment", () => {
    const w = jumpWindow(120, 60)!;
    const tall = { category: "hazard" as const, distance: Math.floor(w.max), width: 60, height: 120, elevation: 0 };
    expect(ruleAgent.decide({ onGround: true, nearest: tall })).toBe("jump");
    expect(ruleAgent.decide({ onGround: true, nearest: { ...tall, distance: w.max + 50 } })).toBe("run");
  });
});
