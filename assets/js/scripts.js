const root = document.documentElement;
const button = document.querySelector(".theme-switcher");
const label = button.querySelector("span");
const prefersDark = window.matchMedia("(prefers-color-scheme: dark)");

const isDark = () =>
  root.dataset.theme ? root.dataset.theme === "dark" : prefersDark.matches;

const render = () => {
  label.textContent = isDark() ? "Tryb jasny" : "Tryb ciemny";
};

button.addEventListener("click", () => {
  const next = isDark() ? "light" : "dark";
  root.dataset.theme = next;
  try {
    localStorage.setItem("theme", next);
  } catch (e) {}
  render();
});

prefersDark.addEventListener("change", render);
render();

if (window.PagefindUI) {
  const ui = new PagefindUI({
    element: "#search",
    showImages: false,
    showSubResults: false,
    resetStyles: false,
    // Search keywords (content/_data/searchKeywords.json) boost a page but should not show up in its excerpt
    processResult: (result) => {
      const keywords = result.meta && result.meta.keywords;
      if (keywords) {
        const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const words = keywords
          .split(/[\s,]+/)
          .filter(Boolean)
          .map(escape)
          .join("(?:</?mark>|[\\s,.])+");
        const pattern = `(?:<mark>)*${words}(?:</mark>)*[.,]?\\s*`;
        result.excerpt = result.excerpt.replace(new RegExp(pattern, "gi"), "");
        // the default UI lists every meta field under a result
        delete result.meta.keywords;
      }
      return result;
    },
    translations: {
      placeholder: "Szukaj w poradniku…",
      clear_search: "Wyczyść",
      load_more: "Pokaż więcej wyników",
      search_label: "Szukaj w poradniku",
      filters_label: "Filtry",
      zero_results: "Brak wyników dla [SEARCH_TERM]",
      many_results: "[COUNT] wyników dla [SEARCH_TERM]",
      one_result: "[COUNT] wynik dla [SEARCH_TERM]",
      alt_search:
        "Brak wyników dla [SEARCH_TERM]. Pokazuję wyniki dla [DIFFERENT_TERM]",
      search_suggestion:
        "Brak wyników dla [SEARCH_TERM]. Spróbuj: [DIFFERENT_TERMS]",
      searching: "Szukam [SEARCH_TERM]…"
    }
  });

  // The search box is hidden until asked for
  const panel = document.querySelector("#search");
  const toggle = document.querySelector(".search-toggle");
  const setOpen = (open) => {
    panel.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    if (open) panel.querySelector("input").focus();
  };
  toggle.hidden = false;
  toggle.addEventListener("click", () => setOpen(panel.hidden));
  panel.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      setOpen(false);
      toggle.focus();
    }
  });

  // Make search results linkable: keep the query in the URL (?q=...) and run it on load
  const url = new URL(location.href);
  const input = document.querySelector("#search input");
  const initialQuery = url.searchParams.get("q");
  if (initialQuery) {
    ui.triggerSearch(initialQuery);
    panel.hidden = false;
    toggle.setAttribute("aria-expanded", "true");
  }

  // Update the URL once results are shown, not on every keystroke
  const syncUrl = () => {
    const drawer = document.querySelector("#search .pagefind-ui__drawer");
    const message = document.querySelector("#search .pagefind-ui__message");
    const term = input.value.trim();
    const showingResults =
      term &&
      drawer &&
      !drawer.classList.contains("pagefind-ui__hidden") &&
      message &&
      !message.textContent.startsWith("Szukam");
    if (showingResults) url.searchParams.set("q", term);
    else if (!term) url.searchParams.delete("q");
    else return;
    history.replaceState(null, "", url);
  };

  let timer;
  new MutationObserver(() => {
    clearTimeout(timer);
    timer = setTimeout(syncUrl, 200);
  }).observe(document.querySelector("#search"), {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ["class"]
  });
}
