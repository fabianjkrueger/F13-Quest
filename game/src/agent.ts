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
}

export interface AgentState {
  onGround: boolean;
  nearest: ObjectAhead | null;
}

export interface Agent {
  name: string;
  decide(state: AgentState): Action;
}

/** Jump over hazards, attack enemies, otherwise keep running. */
export const ruleAgent: Agent = {
  name: "rules",
  decide({ onGround, nearest }) {
    if (!nearest) return "run";
    const d = nearest.distance;
    if (nearest.category === "hazard" && onGround && d >= AGENT.jumpWindow.min && d <= AGENT.jumpWindow.max) {
      return "jump";
    }
    if (nearest.category === "enemy" && d <= PLAYER.reach + AGENT.attackLead) return "attack";
    return "run";
  },
};
