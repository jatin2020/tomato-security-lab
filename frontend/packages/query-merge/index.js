/**
 * Parse URL query string parameters into nested configuration objects.
 * @param {string} search
 * @returns {Record<string, unknown>}
 */
export function parseQueryConfig(search) {
  const result = {};
  const raw = typeof search === "string" && search.startsWith("?") ? search.slice(1) : (search || "");
  if (!raw) return result;

  for (const pair of raw.split("&")) {
    if (!pair) continue;
    const eqIdx = pair.indexOf("=");
    const rawKey = eqIdx === -1 ? pair : pair.slice(0, eqIdx);
    const rawVal = eqIdx === -1 ? "" : pair.slice(eqIdx + 1);
    let key;
    let val;
    try {
      key = decodeURIComponent(rawKey);
      val = decodeURIComponent(rawVal.replace(/\+/g, " "));
    } catch {
      continue;
    }

    const parts = key.replace(/\]/g, "").split("[");
    let cursor = result;
    let blocked = false;
    for (let i = 0; i < parts.length - 1; i++) {
      const part = parts[i];
      if (part === "__proto__") {
        blocked = true;
        break;
      }
      const existing = cursor[part];
      if (
        existing === undefined ||
        existing === null ||
        (typeof existing !== "object" && typeof existing !== "function")
      ) {
        cursor[part] = {};
      }
      cursor = cursor[part];
    }
    if (blocked) continue;
    const leaf = parts[parts.length - 1];
    if (leaf && leaf !== "__proto__") {
      cursor[leaf] = val;
    }
  }
  return result;
}
