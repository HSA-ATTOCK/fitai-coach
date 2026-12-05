import type {
  ActivityEntry,
  FoodEntry,
  WaterEntry,
  WeightEntry,
  WorkoutEntry,
} from "@/types/fitness";
import type { PlanRequest } from "@/lib/workout/plan-rules";

export type ProposedAction =
  | { kind: "food"; entry: FoodEntry }
  | { kind: "weight"; entry: WeightEntry }
  | { kind: "activity"; entry: ActivityEntry }
  | { kind: "water"; entry: WaterEntry }
  | { kind: "workout"; entry: WorkoutEntry }
  /** A workout plan to make with these choices. Nothing is saved yet. */
  | { kind: "plan"; entry: { id: string; request: Partial<PlanRequest> } };
/** What the coach remembered or forgot after a message. */
export interface MemoryChange {
  added: { id: string; kind: string; text: string }[];
  removed: { kind: string; text: string }[];
}
