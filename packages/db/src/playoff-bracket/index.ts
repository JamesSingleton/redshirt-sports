export type {
  BracketTeamStats,
  BracketTeamStatsSet,
  TeamResult,
} from "./matchup";
export {
  formatWinLoss,
  headToHead,
} from "./matchup";
export { BRACKET_FORMAT_SEEDS, resolveFormat } from "./spec";
export type {
  BracketFormatSeed,
  BracketFormatSpec,
  BracketSideSpec,
} from "./types";
export type {
  BracketGameState,
  BracketGameView,
  BracketSide,
  BracketSideView,
  BracketSlotEntry,
  BracketTeam,
  BracketView,
} from "./view";
export { buildBracketView } from "./view";
