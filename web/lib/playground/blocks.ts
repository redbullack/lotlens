import type { Place } from "./layout.ts";

export const KINDS = ["text", "button", "segmented", "combobox", "field", "chart", "grid"] as const;
export type Kind = (typeof KINDS)[number];
export type PropValue = string | number | boolean;
export type Block = Place & { id: string; kind: Kind; props: Record<string, PropValue>; classes: Record<string, string> };

export const nextId = (blocks: Block[]) => `b${blocks.reduce((max, block) => Math.max(max, Number(block.id.slice(1)) || 0), 0) + 1}`;

const isRecordOf = (value: unknown, types: string[]): value is Record<string, never> =>
  typeof value === "object" && value !== null && !Array.isArray(value) && Object.values(value).every((item) => types.includes(typeof item));

/** 브라우저에 저장해 둔 구성을 읽는다. 모양이 맞지 않으면 null을 돌려준다. */
export function parseBlocks(text: string | null): Block[] | null {
  if (!text) return null;
  try {
    const blocks: unknown = JSON.parse(text);
    if (!Array.isArray(blocks)) return null;
    const valid = blocks.every((block: Partial<Block> | null) =>
      block && /^b\d+$/.test(String(block.id)) && KINDS.includes(block.kind as Kind)
      && [block.col, block.row, block.w, block.h].every((number) => Number.isInteger(number) && number! >= 1)
      && isRecordOf(block.props, ["string", "number", "boolean"]) && isRecordOf(block.classes, ["string"]));
    return valid && new Set(blocks.map((block: Block) => block.id)).size === blocks.length ? (blocks as Block[]) : null;
  } catch {
    return null;
  }
}
