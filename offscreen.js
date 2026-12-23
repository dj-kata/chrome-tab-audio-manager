const sessions = new Map();
const DEFAULT_DEVICE_ID = "default";

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || message.target !== "offscreen") {
    return false;
  }

  handleMessage(message)
    .then(sendResponse)
    .catch((error) => {
      log(message.tabId, "Request failed", error);
      sendResponse({ ok: false, error: "Audio unavailable. Try reconnecting." });
    });
  return true;
});

async function handleMessage(message) {
  switch (message.type) {
    case "START_CAPTURE":
      return startCapture(message.tabId, message.streamId, message.settings);
    case "STOP_CAPTURE":
      return stopCapture(message.tabId, "Stopped.");
    case "SET_VOLUME":
      return setVolume(message.tabId, message.volume);
    case "SET_PAN":
      return setPan(message.tabId, message.pan);
    case "SET_LIMITER":
      return setLimiter(message.tabId, message.limiterEnabled);
    case "SET_OUTPUT_DEVICE":
      return setOutputDevice(message.tabId, message.outputDeviceId);
    case "GET_SESSION_STATE":
      return getSessionState(message.tabId);
    case "TAB_CLOSED":
      return stopCapture(message.tabId, "Tab closed.");
    case "TAB_NAVIGATED":
      return getSessionState(message.tabId);
    case "IS_IDLE":
      return { idle: !sessions.size };
    default:
      throw new Error(`Unknown offscreen message type: ${message.type}`);
  }
}

function log(id, event, error) {
  // Native exception messages can include device identifiers.
  console.debug("[Audio]", id, event, error?.name || "");
}

function notify(tabId) {
  chrome.runtime.sendMessage({ type: "SESSION_CHANGED", tabId }).catch(() => {});
}

function live(s) {
  return sessions.get(s.tabId) === s;
}

function usable(s) {
  return s.stream.active && s.stream.getAudioTracks().some(t => t.readyState === "live");
}

async function startCapture(tabId, streamId, settings = {}) {
  if (sessions.has(tabId)) return getSessionState(tabId);
  // Release any stream arriving after the command has timed out.
  let expired = false;
  let timer;
  const opening = navigator.mediaDevices.getUserMedia({
    audio: { mandatory: { chromeMediaSource: "tab", chromeMediaSourceId: streamId } },
    video: false
  });
  opening.then(stream => {
    if (expired) stream.getTracks().forEach(track => track.stop());
  }, () => {});
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      expired = true;
      reject(new DOMException("Capture timed out", "TimeoutError"));
    }, 8000);
  });
  const stream = await Promise.race([opening, timeout]).finally(() => clearTimeout(timer));
  const s = {
    tabId, stream, lifetime: new AbortController(),
    volume: clampNumber(settings.volume, 0, 6, 1),
    pan: clampNumber(settings.pan, -1, 1, 0),
    limiterEnabled: Boolean(settings.limiterEnabled),
    outputDeviceId: normalizeDeviceId(settings.outputDeviceId),
    applied: null, recovering: false
  };
  sessions.set(tabId, s);
  log(tabId, "Start");
  const options = { signal: s.lifetime.signal };
  stream.addEventListener("inactive", () => check(s), options);
  for (const track of stream.getAudioTracks()) {
    for (const event of ["ended", "mute", "unmute"]) {
      track.addEventListener(event, () => {
        log(tabId, event);
        check(s);
        notify(tabId);
      }, options);
    }
  }
  recover(s, "start");
  return getSessionState(tabId);
}

function disposeGraph(s) {
  s.graph?.abort();
  for (const node of [s.sourceNode, s.gainNode, s.panNode, s.compressorNode]) {
    node?.disconnect();
  }
  const context = s.audioContext;
  if (context && context.state !== "closed") {
    context.close().catch(error => log(s.tabId, "Close failed", error));
  }
  s.audioContext = null;
  s.applied = null;
}

function stopCapture(tabId, reason) {
  const s = sessions.get(tabId);
  if (s) {
    sessions.delete(tabId);
    s.lifetime.abort();
    disposeGraph(s);
    s.stream.getTracks().forEach(track => track.stop());
    log(tabId, reason);
    notify(tabId);
  }
  return { ok: true, active: false };
}

function buildGraph(s) {
  disposeGraph(s);
  const ctx = s.audioContext = new AudioContext();
  s.graph = new AbortController();
  const options = { signal: s.graph.signal };
  ctx.addEventListener("statechange", () => {
    log(s.tabId, ctx.state);
    check(s);
  }, options);
  ctx.addEventListener("sinkchange", () => check(s), options);
  s.sourceNode = ctx.createMediaStreamSource(s.stream);
  s.gainNode = ctx.createGain();
  s.gainNode.gain.value = 0;
  s.panNode = ctx.createStereoPanner();
  s.panNode.pan.value = s.pan;
  s.compressorNode = ctx.createDynamicsCompressor();
  configureLimiter(s.compressorNode);
  s.sourceNode.connect(s.gainNode).connect(s.panNode);
  connectAudioGraph(s);
}

function check(s) {
  if (!live(s)) return;
  if (!usable(s)) return stopCapture(s.tabId, "Reconnect: stream ended");
  const ctx = s.audioContext;
  if (ctx?.state !== "running" || (ctx.sinkId !== undefined &&
      normalizeDeviceId(ctx.sinkId) !== s.applied)) recover(s, "context or sink changed");
}

navigator.mediaDevices.addEventListener("devicechange", () => {
  for (const s of sessions.values()) {
    log(s.tabId, "Device change");
    if (s.recovering) s.deviceChanged = true;
    else recover(s, "devicechange");
  }
});

// A timed-out native operation may still finish. Retire that graph before retrying.
function bounded(s, operation, ms = 2000) {
  const signal = s.lifetime.signal;
  let clearWait;
  return new Promise((resolve, reject) => {
    const cancel = () => reject(new Error("Stopped"));
    signal.addEventListener("abort", cancel, { once: true });
    const timer = setTimeout(() => {
      if (operation) reject(Object.assign(new Error(), { name: "TimeoutError" }));
      else resolve();
    }, ms);
    clearWait = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", cancel);
    };
    operation?.then(resolve, reject);
  }).finally(() => clearWait());
}

async function route(s, id) {
  const ctx = s.audioContext;
  if (id !== DEFAULT_DEVICE_ID) {
    // A hidden document may have limited visibility of devices. If
    // enumeration stalls, let the native sink selection check permission.
    const devices = await bounded(s, enumerateAudioOutputs(), 750).catch(() => null);
    if (!live(s) || s.outputDeviceId !== id) return;
    if (devices && !devices.some(d => d.deviceId === id)) throw new DOMException("Missing", "NotFoundError");
  }
  if (supportsAudioContextSinkId()) {
    s.switching = true;
    try {
      await bounded(s, ctx.setSinkId(id === DEFAULT_DEVICE_ID ? "" : id));
    } finally {
      s.switching = false;
    }
    if (!live(s) || ctx !== s.audioContext) return;
  } else if (id !== DEFAULT_DEVICE_ID) {
    throw new Error("Routing unsupported");
  }
  if (ctx.state !== "running") throw new Error("Context stopped");
  if (ctx.sinkId !== undefined && normalizeDeviceId(ctx.sinkId) !== id) throw new Error("Sink mismatch");
  s.applied = id;
}

async function recover(s, reason) {
  if (s.recovering || !live(s)) return;
  s.recovering = true;
  notify(s.tabId);
  log(s.tabId, "Recover: " + reason);
  let attempt = 0;
  let rechecked = false;
  while (live(s)) {
    s.deviceChanged = false;
    const requested = s.outputDeviceId;
    try {
      if (!usable(s)) return stopCapture(s.tabId, "Reconnect: stream ended");
      log(s.tabId, "Attempt " + (attempt + 1));
      if (!s.audioContext || s.audioContext.state === "closed") {
        try { buildGraph(s); } catch (error) { disposeGraph(s); throw error; }
      }
      const ctx = s.audioContext;
      if (ctx.state !== "running") await bounded(s, ctx.resume());
      if (!live(s)) return;
      if (ctx.state !== "running") throw new Error("Resume incomplete");
      if (requested !== s.outputDeviceId) { attempt = 0; continue; }
      const fallback = attempt === 3 && requested !== DEFAULT_DEVICE_ID;
      await route(s, fallback ? DEFAULT_DEVICE_ID : requested);
      if (!live(s)) return;
      if (requested !== s.outputDeviceId || ctx !== s.audioContext) {
        attempt = 0;
        continue;
      }
      if (!usable(s)) return stopCapture(s.tabId, "Reconnect: stream ended");
      if (s.deviceChanged && !rechecked) {
        rechecked = true;
        attempt = 0;
        continue;
      }
      s.gainNode.gain.setTargetAtTime(s.volume, ctx.currentTime, 0.01);
      s.recovering = false;
      log(s.tabId, fallback ? "Fallback to System Default" : "Recovered");
      notify(s.tabId);
      return;
    } catch (error) {
      if (!live(s)) return;
      log(s.tabId, "Recovery failed", error);
      if (error.name === "TimeoutError" || s.audioContext?.state !== "running" ||
          !s.panNode || (attempt === 1 && error.name !== "NotFoundError")) {
        disposeGraph(s);
      }
      if (requested !== s.outputDeviceId) {
        attempt = 0;
        continue;
      }
      if (attempt === 3) return stopCapture(s.tabId, "Reconnect: recovery exhausted");
      await bounded(s, null, [400, 1200, 2400][attempt++]).catch(() => {});
      if (requested !== s.outputDeviceId) attempt = 0;
    }
  }
}

function setOutputDevice(tabId, id) {
  const s = requireSession(tabId);
  // A pending setSinkId cannot be cancelled. Disconnect before it can
  // steer audible output to an obsolete selection.
  if (s.switching && s.outputDeviceId !== normalizeDeviceId(id)) disposeGraph(s);
  s.outputDeviceId = normalizeDeviceId(id);
  recover(s, "selection");
  return getSessionState(tabId);
}

async function setVolume(tabId, value) {
  const session = requireSession(tabId);
  session.volume = clampNumber(value, 0, 6, 1);
  if (session.applied) session.gainNode.gain.setTargetAtTime(session.volume, session.audioContext.currentTime, 0.01);
  return { ok: true, state: serializeSession(session) };
}

async function setPan(tabId, value) {
  const session = requireSession(tabId);
  session.pan = clampNumber(value, -1, 1, 0);
  if (session.audioContext) session.panNode.pan.setTargetAtTime(session.pan, session.audioContext.currentTime, 0.01);
  return { ok: true, state: serializeSession(session) };
}

async function setLimiter(tabId, value) {
  const session = requireSession(tabId);
  session.limiterEnabled = Boolean(value);
  if (session.audioContext) connectAudioGraph(session);
  return { ok: true, state: serializeSession(session) };
}

function getSessionState(tabId) {
  if (sessions.has(tabId)) check(sessions.get(tabId));
  const session = sessions.get(tabId);
  if (!session) {
    return {
      ok: true,
      active: false,
      state: null,
      support: getOutputSupport()
    };
  }

  return {
    ok: true,
    active: true,
    state: serializeSession(session),
    support: getOutputSupport()
  };
}

async function enumerateAudioOutputs() {
  const devices = [{ deviceId: DEFAULT_DEVICE_ID, label: "System Default" }];

  if (!navigator.mediaDevices?.enumerateDevices) {
    return devices;
  }

  try {
    const mediaDevices = await navigator.mediaDevices.enumerateDevices();
    const outputs = mediaDevices
      .filter((device) => device.kind === "audiooutput")
      .filter((device) => device.deviceId && device.deviceId !== DEFAULT_DEVICE_ID)
      .map((device) => ({
        deviceId: device.deviceId,
        label: device.label || "Audio output device"
      }));

    const seen = new Set(devices.map((device) => device.deviceId));
    for (const device of outputs) {
      if (!seen.has(device.deviceId)) {
        devices.push(device);
        seen.add(device.deviceId);
      }
    }
  } catch (error) {
    log("-", "Enumeration failed", error);
  }

  return devices;
}

function connectAudioGraph(session) {
  try {
    session.panNode.disconnect();
    session.compressorNode.disconnect();
  } catch (error) {
    console.debug("Audio graph reconnect cleanup failed", error.name);
  }

  if (session.limiterEnabled) {
    session.panNode.connect(session.compressorNode).connect(session.audioContext.destination);
  } else {
    session.panNode.connect(session.audioContext.destination);
  }
}

function configureLimiter(compressorNode) {
  compressorNode.threshold.value = -3;
  compressorNode.knee.value = 0;
  compressorNode.ratio.value = 20;
  compressorNode.attack.value = 0.003;
  compressorNode.release.value = 0.1;
}

function requireSession(tabId) {
  const session = sessions.get(tabId);
  if (!session) {
    throw new Error("Audio processing is not enabled for this tab.");
  }
  check(session);
  if (!live(session)) throw new Error("Stream ended");
  return session;
}

function serializeSession(session) {
  return {
    active: true,
    volume: session.volume,
    pan: session.pan,
    limiterEnabled: session.limiterEnabled,
    outputDeviceId: session.outputDeviceId,
    audioContextState: session.audioContext?.state,
    recovering: session.recovering,
    muted: session.stream.getAudioTracks().some(t => t.muted),
    appliedOutputDeviceId: session.applied
  };
}

function getOutputSupport() {
  return {
    setSinkId: supportsAudioContextSinkId(),
    selectAudioOutput: Boolean(navigator.mediaDevices?.selectAudioOutput),
    enumerateDevices: Boolean(navigator.mediaDevices?.enumerateDevices)
  };
}

function supportsAudioContextSinkId() {
  return typeof AudioContext !== "undefined" && "setSinkId" in AudioContext.prototype;
}

function normalizeDeviceId(deviceId) {
  return deviceId || DEFAULT_DEVICE_ID;
}

function clampNumber(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, number));
}
