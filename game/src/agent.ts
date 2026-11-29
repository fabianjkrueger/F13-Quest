/** Decision models for the AI mode. Every model implements the same Agent interface. */
import { AGENT, PLAYER } from "./config";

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
  nearest: ObjectAhead | null;
}

export interface Agent {
  name: string;
  decide(state: AgentState): Action;
}

const within = (d: number, w: { min: number; max: number }) => d >= w.min && d <= w.max;

/** Jump over hazards, attack enemies, jump for pickups up in the air, otherwise keep running. */
export const ruleAgent: Agent = {
  name: "rules",
  decide({ onGround, nearest }) {
    if (!nearest) return "run";
    const { category, distance: d } = nearest;
    if (category === "enemy" && d <= PLAYER.reach + AGENT.attackLead) return "attack";
    if (!onGround) return "run";
    if (category === "hazard" && within(d, AGENT.jumpWindow)) return "jump";
    if (category === "pickup" && nearest.elevation > AGENT.pickupJumpElevation && within(d, AGENT.pickupJumpWindow)) {
      return "jump";
    }
    return "run";
  },
};
