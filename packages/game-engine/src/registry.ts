import { chessEngine } from "./chess";
export const engines = new Map([["chess", chessEngine]]);
export function getEngine(key: string) {
  return engines.get(key);
}
