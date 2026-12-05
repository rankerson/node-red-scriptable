//
// Node-RED Scriptable auto-update loader
//
// Install this file in Scriptable instead of node-red.js.
// The loader downloads the current node-red.js from GitHub on every run.
// A local copy is retained so the widget can still run when GitHub is unavailable.
//

const SCRIPT_URL = "https://raw.githubusercontent.com/rankerson/node-red-scriptable/main/node-red.js";
const CACHE_FILE_NAME = "node-red-scriptable-update-cache.js";

// Used only when the script is started manually without a widget parameter.
// For widgets, configure the parameter on the Scriptable widget itself.
const DEFAULT_WIDGET_PARAMETER = "Übersicht";

async function loadScriptSource() {
  const fm = FileManager.local();
  const cachePath = fm.joinPath(fm.documentsDirectory(), CACHE_FILE_NAME);

  function validateSource(source) {
    if (typeof source !== "string" || source.length < 1000) {
      throw new Error("Die heruntergeladene Script-Datei ist leer oder unvollständig.");
    }

    const versionMatch = source.match(/\bvar\s+version\s*=\s*["']([^"']+)["']/);
    if (!versionMatch || !source.includes("Script.setWidget(widget)") || !source.includes("Script.complete()")) {
      throw new Error("Die heruntergeladene Datei entspricht nicht dem erwarteten Scriptable-Script.");
    }

    return versionMatch[1];
  }

  try {
    const request = new Request(SCRIPT_URL);
    request.headers = { "Cache-Control": "no-cache" };
    const source = await request.loadString();
    const version = validateSource(source);

    // Cache only after the downloaded source has passed basic validation.
    fm.writeString(cachePath, source);
    console.log("[node-red-loader] GitHub-Version " + version + " geladen und lokal gespeichert.");

    return { source, version, origin: "GitHub" };
  } catch (downloadError) {
    console.warn("[node-red-loader] GitHub nicht erreichbar oder Download ungültig: " + downloadError);

    if (!fm.fileExists(cachePath)) {
      throw new Error("Kein gültiger lokaler Script-Cache vorhanden. GitHub-Download fehlgeschlagen: " + downloadError);
    }

    const cachedSource = fm.readString(cachePath);
    const version = validateSource(cachedSource);
    console.warn("[node-red-loader] Verwende lokalen Cache, Version " + version + ".");
    return { source: cachedSource, version, origin: "Cache" };
  }
}

try {
  const loaded = await loadScriptSource();
  const scriptArgs = Object.assign({}, args);

  if (!scriptArgs.widgetParameter) {
    scriptArgs.widgetParameter = DEFAULT_WIDGET_PARAMETER;
  }

  console.log("[node-red-loader] Starte Version " + loaded.version + " (Quelle: " + loaded.origin + ").");

  // The downloaded application uses top-level await. AsyncFunction provides
  // an async execution context while keeping Scriptable's global APIs available.
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  await new AsyncFunction("args", loaded.source)(scriptArgs);
} catch (error) {
  console.error("[node-red-loader] " + error);

  if (!args.runsInWidget) {
    const alert = new Alert();
    alert.title = "Node-RED Scriptable";
    alert.message = String(error);
    alert.addAction("OK");
    await alert.presentAlert();
  }

  Script.complete();
}
