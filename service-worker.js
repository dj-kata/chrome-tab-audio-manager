const OFFSCREEN_DOCUMENT_PATH = "offscreen.html";
const OFFSCREEN_DOCUMENT_URL = chrome.runtime.getURL(OFFSCREEN_DOCUMENT_PATH);
const DEFAULT_SETTINGS = {
  volume: 1,
  pan: 0,
  outputDeviceId: "default",
  limiterEnabled: false
};

let creatingOffscreenDocument;
let closing;
let starting = 0;
let startGeneration = 0;
const queues = new Map();

// Serialize settings and capture commands per tab, never the recovery loop.
function enqueue(id, task) {
  const next = (queues.get(id) || Promise.resolve()).catch(() => {}).then(task);
  queues.set(id, next);
  const done = () => {
    if (queues.get(id) === next) queues.delete(id);
  };
  next.then(done, done);
  return next;
}

async function closeIfIdle() {
  if (starting || closing) return;
  const generation = startGeneration;
  const result = await sendToOffscreen({type: "IS_IDLE"}, {create: false});
  if (result?.idle && generation === startGeneration && !starting && !closing) {
    closing = chrome.offscreen.closeDocument().finally(() => { closing = undefined; });
    await closing;
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  // Remove legacy disk-backed settings on upgrade.
  const keys = Object.keys(await chrome.storage.local.get(null));
  await chrome.storage.local.remove(keys.filter(k => k === "knownOutputDevices" || k.startsWith("tabSettings:")));
});

chrome.tabCapture.onStatusChanged.addListener(({tabId, status}) => {
  if (status !== "stopped" && status !== "error") return;
  enqueue(tabId, async () => {
    const captures = await chrome.tabCapture.getCapturedTabs();
    if (captures.some(c => c.tabId === tabId && ["active", "pending"].includes(c.status))) return;
    await sendToOffscreen({type: "STOP_CAPTURE", tabId}, {create:false});
    chrome.runtime.sendMessage({type:"SESSION_CHANGED", tabId}).catch(() => {});
    await closeIfIdle();
  }).catch(error => console.debug("Capture check failed", error.name));
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.target === "offscreen") {
    return false;
  }

  if (message?.type === "SESSION_CHANGED") {
    closeIfIdle().catch(error => console.debug("Idle check failed", error.name));
    return false;
  }
  enqueue(message?.tabId, () => handleRuntimeMessage(message))
    .then(sendResponse)
    .catch((error) => {
      console.debug("Request failed", message?.type, error.name);
      sendResponse({ ok: false, error: "Audio unavailable. Open a regular tab and try again." });
    });
  return true;
});

chrome.tabs.onRemoved.addListener((tabId) => {
  enqueue(tabId, async () => {
    await Promise.all([
      removeStoredTabSettings(tabId),
      sendToOffscreen({ type: "TAB_CLOSED", tabId }, { create: false })
    ]);
  }).catch(error => console.debug("Tab cleanup failed", error.name));
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.status === "loading") {
    sendToOffscreen({ type: "TAB_NAVIGATED", tabId }, { create: false }).catch((error) => {
      console.debug("Unable to notify offscreen document about tab navigation", error.name);
    });
  }
});

async function handleRuntimeMessage(message) {
  if (!message || typeof message.type !== "string") {
    throw new Error("Invalid message.");
  }

  switch (message.type) {
    case "START_CAPTURE":
      startGeneration++;
      starting++;
      try {
        if (closing) await closing;
        return await startCapture(message.tabId);
      } finally {
        starting--;
        closeIfIdle().catch(error => console.debug("Idle check failed", error.name));
      }
    case "STOP_CAPTURE":
      return stopCapture(message.tabId);
    case "SET_VOLUME":
      return updateAudioSetting(message.tabId, "volume", message.volume, "SET_VOLUME");
    case "SET_PAN":
      return updateAudioSetting(message.tabId, "pan", message.pan, "SET_PAN");
    case "SET_LIMITER":
      return updateAudioSetting(message.tabId, "limiterEnabled", Boolean(message.limiterEnabled), "SET_LIMITER");
    case "SET_OUTPUT_DEVICE":
      return updateAudioSetting(
        message.tabId,
        "outputDeviceId",
        normalizeOutputDeviceId(message.outputDeviceId),
        "SET_OUTPUT_DEVICE"
      );
    case "GET_SESSION_STATE":
      return getSessionState(message.tabId);
    default:
      throw new Error(`Unknown message type: ${message.type}`);
  }
}

async function startCapture(tabId) {
  const tab = await getTab(tabId);
  assertCapturableTab(tab);
  await setupOffscreenDocument();

  const settings = await getStoredTabSettings(tab.id);
  const existing = await sendToOffscreen({ type: "GET_SESSION_STATE", tabId });
  if (existing.active) return existing;
  const streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tab.id });
  const response = await sendToOffscreen({
    type: "START_CAPTURE",
    tabId: tab.id,
    streamId,
    settings
  });

  if (response.ok && response.state) {
    await setStoredTabSettings(tab.id, response.state);
  }

  return response;
}

async function stopCapture(tabId) {
  const tab = await getTab(tabId);
  const result = await sendToOffscreen({ type: "STOP_CAPTURE", tabId: tab.id }, { create: false });
  await chrome.storage.session.remove(intentKey(tabId));
  return result;
}

async function updateAudioSetting(tabId, key, value, messageType) {
  const tab = await getTab(tabId);
  const response = await sendToOffscreen({
    type: messageType,
    tabId: tab.id,
    [key]: value
  }, { create: false });

  if (response.ok && response.state) {
    await setStoredTabSettings(tabId, response.state);
  } else if (!response.state) {
    return {ok:false, error:"Audio interrupted. Reconnect audio."};
  }
  return response;
}

function intentKey(id) {
  return "processing:" + id;
}

async function getSessionState(tabId) {
  await getTab(tabId);
  const settings = await getStoredTabSettings(tabId);
  const intent = intentKey(tabId);
  const expected = (await chrome.storage.session.get(intent))[intent];
  const response = await sendToOffscreen({type:"GET_SESSION_STATE", tabId}, {create:false})
    .catch(() => ({ok:true, active:false}));
  return {
    ...response,
    reconnect: Boolean(expected && !response.active),
    settings: response.state || settings
  };
}

async function setupOffscreenDocument() {
  if (await hasOffscreenDocument()) {
    return;
  }

  if (!creatingOffscreenDocument) {
    creatingOffscreenDocument = chrome.offscreen.createDocument({
      url: OFFSCREEN_DOCUMENT_PATH,
      reasons: ["USER_MEDIA"],
      justification: "Capture tab audio and replay it through Web Audio with per-tab controls."
    });
  }

  try {
    await creatingOffscreenDocument;
  } finally {
    creatingOffscreenDocument = undefined;
  }
}

async function hasOffscreenDocument() {
  if (!chrome.runtime.getContexts) {
    return false;
  }

  const contexts = await chrome.runtime.getContexts({
    contextTypes: ["OFFSCREEN_DOCUMENT"],
    documentUrls: [OFFSCREEN_DOCUMENT_URL]
  });
  return contexts.length > 0;
}

async function sendToOffscreen(message, options = {}) {
  const create = options.create !== false;
  if (create) {
    await setupOffscreenDocument();
  } else if (!(await hasOffscreenDocument())) {
    return { ok: true, active: false };
  }

  return chrome.runtime.sendMessage({ ...message, target: "offscreen" });
}

async function getTab(tabId) {
  if (!Number.isInteger(tabId)) {
    throw new Error("No active tab was found.");
  }
  return chrome.tabs.get(tabId);
}

function assertCapturableTab(tab) {
  const url = tab.url || "";
  const restrictedSchemes = ["chrome:", "chrome-extension:", "edge:", "about:", "devtools:"];
  if (restrictedSchemes.some((scheme) => url.startsWith(scheme))) {
    throw new Error("This tab cannot be captured by Chrome extensions.");
  }
}

async function getStoredTabSettings(tabId) {
  const key = storageKey(tabId);
  const values = await chrome.storage.session.get(key);
  return { ...DEFAULT_SETTINGS, ...(values[key] || {}) };
}

async function setStoredTabSettings(tabId, settings) {
  await chrome.storage.session.set({
    [intentKey(tabId)]: true,
    [storageKey(tabId)]: {
      volume: clampNumber(settings.volume, 0, 6, DEFAULT_SETTINGS.volume),
      pan: clampNumber(settings.pan, -1, 1, DEFAULT_SETTINGS.pan),
      outputDeviceId: normalizeOutputDeviceId(settings.outputDeviceId),
      limiterEnabled: Boolean(settings.limiterEnabled)
    }
  });
}

async function removeStoredTabSettings(tabId) {
  await chrome.storage.session.remove([storageKey(tabId), intentKey(tabId)]);
}

function storageKey(tabId) {
  return `tabSettings:${tabId}`;
}

function normalizeOutputDeviceId(outputDeviceId) {
  return outputDeviceId || "default";
}

function clampNumber(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, number));
}
