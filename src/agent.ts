/** Decision models for the AI mode. Every model implements the same Agent interface. */
import { AGENT, PHYSICS, PLAYER } from "./config";

export type Action = "run" | "jump" | "attack";
export type Category = "enemy" | "hazard" | "pickup" | "scenery";

export interface ObjectAhead {
  category: Category;
  /** Gap between the player's hitbox and the object's hitbox, in px (negative when overlapping). */
  distance: number;
  width: number;
  height: number;
  /** Height of the object's bottom above the player's feet, in px. */
  elevation: number;
}

export interface AgentState {
  /** Standing on the ground or on a platform. */
  onGround: boolean;
  /** Weapon reach in front of the player (px); defaults to the normal reach. */
  reach?: number;
  nearest: ObjectAhead | null;
}

export interface Agent {
  name: string;
  decide(state: AgentState): Action;
}

const within = (d: number, w: { min: number; max: number }) => d >= w.min && d <= w.max;

/** Height of the player's feet above the bottom of the player hitbox. */
const FEET = 80 - (PLAYER.hitbox.y + PLAYER.hitbox.h);

/**
 * Times (s after take-off) between which the player's feet are above `top` px,
 * or null when a jump does not reach that high.
 */
export function airborneAbove(top: number): { t1: number; t2: number } | null {
  const g = PHYSICS.gravity / 2;
  const disc = PHYSICS.jumpSpeed ** 2 - 4 * g * (top - FEET);
  if (disc <= 0) return null;
  const r = Math.sqrt(disc);
  return { t1: (PHYSICS.jumpSpeed - r) / (2 * g), t2: (PHYSICS.jumpSpeed + r) / (2 * g) };
}

/** Horizontal distance covered while the feet are above `top` px (0 if never). */
export function clearance(top: number): number {
  const t = airborneAbove(top);
  return t ? (t.t2 - t.t1) * PHYSICS.scrollSpeed : 0;
}

/** Range of gaps (px) at which a jump clears an obstacle with this top height and width. */
export function jumpWindow(top: number, width: number): { min: number; max: number } | null {
  const t = airborneAbove(top);
  if (!t) return null;
  const v = PHYSICS.scrollSpeed;
  return { min: v * t.t1 + AGENT.jumpMargin, max: v * t.t2 - width - PLAYER.hitbox.w - AGENT.jumpMargin };
}

/** Jump over hazards, attack enemies, jump for pickups up in the air, otherwise keep running. */
export const ruleAgent: Agent = {
  name: "rules",
  decide({ onGround, nearest, reach }) {
    if (!nearest) return "run";
    const { category, distance: d } = nearest;
    if (category === "enemy" && d <= (reach ?? PLAYER.reach) + AGENT.attackLead) return "attack";
    if (!onGround) return "run";
    if (category === "hazard") {
      // Jump at the last moment that still clears it; better late than not at all.
      const w = jumpWindow(nearest.elevation + nearest.height, nearest.width);
      if (w && d <= w.max && d > -nearest.width) return "jump";
    }
    if (category === "pickup" && nearest.elevation > AGENT.pickupJumpElevation && within(d, AGENT.pickupJumpWindow)) {
      return "jump";
    }
    return "run";
  },
};
