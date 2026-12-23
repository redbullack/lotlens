export type Theme = "light" | "dark";

const STORAGE_KEY = "lotlens-theme";

/**
 * 화면을 그리기 전에 실행해 밝은 화면이 잠깐 보이는 것을 막는다.
 * 직접 고른 값이 있으면 그것을, 없으면 기기 설정을 따른다.
 */
export const THEME_SCRIPT = `(() => {
  const system = matchMedia("(prefers-color-scheme: dark)");
  const apply = () => {
    let saved = null;
    try { saved = localStorage.getItem("${STORAGE_KEY}"); } catch {}
    document.documentElement.dataset.theme = saved === "light" || saved === "dark" ? saved : system.matches ? "dark" : "light";
  };
  apply();
  system.addEventListener("change", apply);
})()`;

export const getTheme = (): Theme => (document.documentElement.dataset.theme === "dark" ? "dark" : "light");

export function toggleTheme() {
  const next: Theme = getTheme() === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem(STORAGE_KEY, next); } catch { /* 저장할 수 없으면 이번 화면에만 적용한다. */ }
}

/** 버튼이나 기기 설정으로 밝기가 바뀔 때마다 부른다. */
export function onThemeChange(callback: () => void) {
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}
