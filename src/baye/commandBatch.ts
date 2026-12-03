import { INSPECT_DEVOTION_LIMIT } from "./population";
import { applyCommand } from "./strategy";
import { commandEffect, type CommandEffect } from "./commandFeedback";
import type { Command, Game, OrderKind } from "./types";

// Commands with one independent action per selected officer.
// Recruitment is one officer per city per month; it remains single-target.
// Surrender orders share one captive target; month-end attempts resolve in order
// and each passed intelligence gate further lowers the captive's devotion.
export const MULTI_OFFICER_KINDS: readonly OrderKind[] = [
  "assart",
  "business",
  "search",
  "govern",
  "inspect",
  "treat",
  "move",
  "surrender",
];
export interface BatchResult {
  state: Game;
  executed: Command[];
  effects: CommandEffect[];
  skipped: { command: Command; error: string }[];
}
export function applyCommands(state: Game, commands: Command[]): BatchResult {
  let current = state;
  const executed: Command[] = [],
    skipped: BatchResult["skipped"] = [];
  const effects: CommandEffect[] = [];
  const seen = new Set<number>();
  for (const command of commands) {
    if (
      !MULTI_OFFICER_KINDS.includes(command.kind) ||
      seen.has(command.officerId)
    ) {
      skipped.push({
        command,
        error: seen.has(command.officerId)
          ? "重复选择武将"
          : "此指令不支持批量执行",
      });
      continue;
    }
    seen.add(command.officerId);
    const result = applyCommand(current, command);
    if (result.error) skipped.push({ command, error: result.error });
    else {
      if (command.kind === "inspect") {
        const initial = state.cities[command.cityId];
        const city = result.state.cities[command.cityId];
        city.devotion = Math.min(city.devotion, initial.devotion + INSPECT_DEVOTION_LIMIT);
      }
      effects.push(commandEffect(current, result.state, command));
      current = result.state;
      executed.push(command);
    }
  }
  return { state: current, executed, skipped, effects };
}
