//
// Node-RED Scriptable auto-update loader
// Install this single script in Scriptable. Keep personal settings here;
// the application source is downloaded and updated independently.
//

const SCRIPT_URL = "https://raw.githubusercontent.com/rankerson/node-red-scriptable/feature/scriptable-auto-update/node-red.js";
const CACHE_FILE_NAME = "node-red-scriptable-update-cache.js";
const DEFAULT_WIDGET_PARAMETER = "Übersicht";

// Personal configuration. Move your existing settings here once.
// Widget parameters override these values. Omit a setting to use the app default.
const CONFIG = {
  debuglvl: 3,
  maxUpdateAgeMinutes: 6,
  host: "<HOST URL and Port>",
  subfolder: "",
  filename: "scriptable.json",
  widgetName_Default: "Übersicht",
  auth_necessary: "false",
  username: "<username>",
  password: "<password>",
  bolUseDarkMode: "true",
  forceDarkMode: "false",
  canvSize: 50,
  maxDownloadRetry: 5,
  colors: {
    dark: {
      clrWidgetBackground: "000000",
      txtclrWidgetTitle: "FFFFFF",
      txtclrWidgetFooter: "F2F2F2",
      txtclrElementTitle: "FFFFFF",
      txtclrElementData: "FFFFFF",
      txtclrElementCircle: "FFFFFF",
      clrElementCircleStroke: "A4A4A4",
      clrElementCircleFill: "FF0000",
      txtclrErrorTitle: "FF0000",
      txtclrErrorMsg: "FF0000",
      symclrSFSymbol_Default: "FFFFFF"
    },
    light: {
      clrWidgetBackground: "FFFFFF",
      txtclrWidgetTitle: "000000",
      txtclrWidgetFooter: "6E6E6E",
      txtclrElementTitle: "000000",
      txtclrElementData: "000000",
      txtclrElementCircle: "000000",
      clrElementCircleStroke: "A4A4A4",
      clrElementCircleFill: "FF0000",
      txtclrErrorTitle: "FF0000",
      txtclrErrorMsg: "FF0000",
      symclrSFSymbol_Default: "000000"
    }
  },
  sizes: {
    sizeWidgetTitleImage: 15,
    sizeWidgetTitle: 8,
    sizeWidgetFooter: 6,
    sizeElementTitle: 10,
    sizeElementData: 14,
    sizeElementSymbol: 14,
    sizeErrorTitle: 14,
    sizeErrorMsg: 14
  }
};

async function loadScriptSource() {
  const fm = FileManager.local();
  const cachePath = fm.joinPath(fm.documentsDirectory(), CACHE_FILE_NAME);

  function validateSource(source) {
    if (typeof source !== "string" || source.length < 1000) {
      throw new Error("Die heruntergeladene Script-Datei ist leer oder unvollständig.");
    }
    const versionMatch = source.match(/\\bvar\\s+version\\s*=\\s*["']([^"']+)["']/);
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
    fm.writeString(cachePath, source);
    console.log("[node-red-loader] GitHub-Version " + version + " geladen und lokal gespeichert.");
    return { source, version, origin: "GitHub" };
  } catch (downloadError) {
    console.warn("[node-red-loader] GitHub-Download fehlgeschlagen: " + downloadError);
    if (!fm.fileExists(cachePath)) {
      throw new Error("Kein gültiger lokaler Script-Cache vorhanden: " + downloadError);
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
  if (!scriptArgs.widgetParameter) scriptArgs.widgetParameter = DEFAULT_WIDGET_PARAMETER;

  console.log("[node-red-loader] Starte Version " + loaded.version + " (Quelle: " + loaded.origin + ").");
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  await new AsyncFunction("args", "config", loaded.source)(scriptArgs, CONFIG);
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
