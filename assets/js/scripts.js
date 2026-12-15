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
