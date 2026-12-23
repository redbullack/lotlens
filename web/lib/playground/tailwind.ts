/**
 * 브라우저에서 Tailwind를 실행한다. 빌드할 때 없던 클래스도 입력하는 즉시 CSS로 바뀐다.
 * 에디터 자동 완성이 쓰는 __unstable__loadDesignSystem을 함께 쓰므로 tailwindcss 버전을 고정해 둔다.
 */
export type Suggestion = { value: string; css: string };
export type Tailwind = {
  /** 지금까지 쓴 모든 클래스의 CSS. 목록은 계속 쌓인다. */
  build: (classes: string[]) => string;
  /** Tailwind가 모르는 클래스만 골라낸다. */
  unknown: (classes: string[]) => string[];
  /** 클래스 하나가 만드는 CSS. 모르는 클래스면 null이다. */
  cssOf: (name: string) => string | null;
  suggest: (token: string) => Suggestion[];
};

const MAX_SUGGESTIONS = 8;
// 스타일은 없지만 group-hover, peer-focus의 기준이 되는 이름이다.
const MARKERS = /^(group|peer)(\/\S+)?$/;
// 미리보기의 밝기 버튼으로 dark: 클래스를 시험할 수 있게 한다.
const DARK = "\n@custom-variant dark (&:where([data-scheme=dark], [data-scheme=dark] *));";

let loading: Promise<Tailwind> | undefined;
export const loadTailwind = () => (loading ??= load());

async function load(): Promise<Tailwind> {
  const [library, styles] = await Promise.all([
    import("tailwindcss"),
    fetch("/lab/styles").then((response) => response.json() as Promise<{ app: string; tailwind: string }>),
  ]);
  const options = { base: "/", loadStylesheet: async (id: string, base: string) => ({ path: id, base, content: styles.tailwind }) };
  const [compiler, system] = await Promise.all([
    library.compile(styles.app + DARK, options),
    library.__unstable__loadDesignSystem(styles.app + DARK, options),
  ]);
  const utilities = system.getClassList().map(([name]) => name);
  const variants = system.getVariants().filter((variant) => !variant.isArbitrary).flatMap((variant) =>
    variant.values.length > 0 ? variant.values.map((value) => `${variant.name}${variant.hasDash ? "-" : ""}${value}:`) : [`${variant.name}:`]);

  const cssOf = (name: string) => system.candidatesToCss([name])[0];
  const describe = (name: string) =>
    (cssOf(name) ?? "").split("\n").map((line) => line.trim()).filter((line) => /^[\w-]+:.*;$/.test(line)).join(" ");

  return {
    build: (classes) => compiler.build(classes),
    unknown: (classes) => classes.filter((name) => !MARKERS.test(name) && cssOf(name) === null),
    cssOf,
    suggest: (token) => {
      const { prefix, query } = splitVariants(token);
      if (!query && !prefix) return [];
      const names = [
        ...utilities.filter((name) => name.startsWith(query)).sort((a, b) => a.length - b.length || a.localeCompare(b, "en", { numeric: true })),
        ...(query ? variants.filter((name) => name.startsWith(query)) : []),
        ...(query.length > 2 ? utilities.filter((name) => !name.startsWith(query) && name.includes(query)) : []),
      ];
      return names.filter((name) => name !== query).slice(0, MAX_SUGGESTIONS)
        .map((name) => ({ value: prefix + name, css: name.endsWith(":") ? "조건" : describe(name) }));
    },
  };
}

/** hover:bg-red를 "hover:"와 "bg-red"로 나눈다. 대괄호 안의 쌍점은 세지 않는다. */
function splitVariants(token: string) {
  let depth = 0;
  let cut = 0;
  for (let index = 0; index < token.length; index++) {
    if ("[(".includes(token[index])) depth++;
    else if ("])".includes(token[index])) depth--;
    else if (token[index] === ":" && depth === 0) cut = index + 1;
  }
  return { prefix: token.slice(0, cut), query: token.slice(cut) };
}

export const tokensOf = (text: string) => text.split(/\s+/).filter(Boolean);
