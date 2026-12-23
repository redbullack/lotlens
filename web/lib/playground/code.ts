import type { Block, Kind, PropValue } from "./blocks.ts";
import { inReadingOrder } from "./layout.ts";

// 플레이그라운드에만 있는 설정(고른 설비 연결 등)은 빼고, 컴포넌트가 실제로 받는 속성만 내보낸다.
const TAG: Record<Exclude<Kind, "text" | "chart">, { name: string; props: string[] }> = {
  button: { name: "Button", props: ["variant", "pending", "disabled"] },
  segmented: { name: "Segmented", props: ["label"] },
  combobox: { name: "Combobox", props: ["label", "placeholder", "maxOptions"] },
  field: { name: "Field", props: ["label", "type", "placeholder", "hint", "error", "disabled"] },
  grid: { name: "DataGrid", props: ["mode", "sortable"] },
};
const CHART: Record<string, string> = { line: "GapLines", bar: "GapBars", heatmap: "EquipHeatmap" };

const attribute = (name: string, value: PropValue) =>
  value === true ? name : typeof value === "string" && !/["{}\n\\]/.test(value) ? `${name}="${value}"` : `${name}={${JSON.stringify(value)}}`;

const escapeText = (text: string) => (/[<>{}]/.test(text) ? `{${JSON.stringify(text)}}` : text);

function toTag({ kind, props, classes }: Block) {
  const root = classes.root?.trim() ?? "";
  const className = root ? ` ${attribute("className", root)}` : "";
  const write = (keys: string[]) => keys.filter((key) => key in props && props[key] !== "").map((key) => ` ${attribute(key, props[key])}`).join("");
  if (kind === "text") {
    const tag = props.as === "제목" ? "h2" : "p";
    return `<${tag}${className}>${escapeText(String(props.text))}</${tag}>`;
  }
  if (kind === "chart") return `<${CHART[String(props.form)] ?? CHART.line}${props.form === "line" ? write(["lineWidth", "showGrid"]) : ""} />`;
  const { name, props: keys } = TAG[kind];
  if (kind === "button") return `<${name}${write(keys.filter((key) => props[key] !== false))}${className}>${escapeText(String(props.label))}</${name}>`;
  const styles = Object.fromEntries(Object.entries(classes).filter(([, value]) => value.trim()));
  return `<${name}${write(keys)}${Object.keys(styles).length > 0 ? ` classNames={${JSON.stringify(styles)}}` : ""} />`;
}

/** 지금 구성을 읽기 쉬운 JSX로 바꾼다. 데이터와 이벤트 연결은 붙여 넣은 뒤 직접 채운다. */
export function toCode(blocks: Block[]) {
  const items = inReadingOrder(blocks).map((block) => {
    const area = `sm:col-start-${block.col} sm:col-span-${block.w} sm:row-start-${block.row} sm:row-span-${block.h}`;
    // 차트 컴포넌트는 클래스를 받지 않으므로 바깥 상자에 붙인다.
    const extra = block.kind === "chart" && block.classes.root?.trim() ? ` ${block.classes.root.trim()}` : "";
    return `  <div ${attribute("className", area + extra)}>\n    ${toTag(block)}\n  </div>`;
  });
  return `<div className="grid gap-4 sm:auto-rows-[40px] sm:grid-cols-12">\n${items.join("\n")}\n</div>`;
}
