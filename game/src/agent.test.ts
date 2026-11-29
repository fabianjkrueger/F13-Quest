import { describe, expect, it } from "vitest";
import { ruleAgent, type ObjectAhead } from "./agent";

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

  it("runs into pickups on the ground", () => {
    expect(ruleAgent.decide({ onGround: true, nearest: obj("pickup", 20) })).toBe("run");
  });

  it("jumps for pickups in the air when close", () => {
    expect(ruleAgent.decide({ onGround: true, nearest: obj("pickup", 30, 130) })).toBe("jump");
    expect(ruleAgent.decide({ onGround: true, nearest: obj("pickup", 300, 130) })).toBe("run");
  });
});
