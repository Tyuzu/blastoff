(() => {
  const supported = ["en", "es", "fr", "de", "hi"];
  let current = "en";
  let messages = {};

  function normalizeLocale(locale) {
    const code = (locale || "").toLowerCase().split("-")[0];
    return supported.includes(code) ? code : "en";
  }

  function getSavedLocale() {
    return normalizeLocale(localStorage.getItem("pixelpilot-language"));
  }

  function t(key, vars = {}) {
    let value = messages[key] || messages.en?.[key] || key;
    Object.entries(vars).forEach(([name, replacement]) => {
      value = value.replaceAll(`{${name}}`, String(replacement));
    });
    return value;
  }

  function translateDocument() {
    document.documentElement.lang = current;
    document.querySelectorAll("[data-i18n]").forEach(element => {
      const key = element.dataset.i18n;
      element.textContent = t(key);
    });
    document.querySelectorAll("[data-i18n-placeholder]").forEach(element => {
      element.setAttribute("placeholder", t(element.dataset.i18nPlaceholder));
    });
    document.querySelectorAll("[data-i18n-aria-label]").forEach(element => {
      element.setAttribute("aria-label", t(element.dataset.i18nAriaLabel));
    });
    const titleElement = document.querySelector("title[data-i18n-title]");
    if (titleElement) titleElement.textContent = t(titleElement.dataset.i18nTitle);
    window.dispatchEvent(new CustomEvent("pixelpilot-language-change", { detail: { language: current } }));
  }

  async function setLanguage(locale) {
    current = normalizeLocale(locale);
    localStorage.setItem("pixelpilot-language", current);
    const response = await fetch(`/assets/i18n/${current}.json`, { cache: "no-store" });
    if (!response.ok) throw new Error(`Unable to load ${current} translations`);
    messages = await response.json();
    translateDocument();
    document.querySelectorAll("[data-language-select]").forEach(select => {
      select.value = current;
    });
  }

  window.PixelPilotI18n = { t, setLanguage, getLanguage: () => current, supported };

  document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll("[data-language-select]").forEach(select => {
      select.addEventListener("change", () => setLanguage(select.value).catch(console.error));
    });

    const saved = getSavedLocale();
    const browser = normalizeLocale(navigator.language);
    setLanguage(saved === "en" && localStorage.getItem("pixelpilot-language") === null ? browser : saved)
      .catch(() => setLanguage("en").catch(console.error));
  });
})();
