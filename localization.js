// Loads only the language Fontra is set to
const importTimeStamp = Date.now(); // avoids caching
const language = localStorage.getItem("fontra-language-language") || "en";
const strings = await loadStrings(language);

async function loadStrings(locale) {
  try {
    return (await import(`./lang/${locale}.js?t=${importTimeStamp}`)).strings;
  } catch (e) {
    // Fall back to English, then to the keys
    return locale === "en" ? {} : loadStrings("en");
  }
}

export function translate(key) {
  return strings[key] ?? key;
}
