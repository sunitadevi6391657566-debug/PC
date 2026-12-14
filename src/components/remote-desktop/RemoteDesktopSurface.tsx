"use client";

import { useEffect, useRef, useState } from "react";
import type { PointerEvent } from "react";

export type RemoteDesktopInput = {
  type: "pointer" | "key";
  action: "down" | "up" | "move";
  x?: number;
  y?: number;
  button?: number;
  key?: string;
};

type Props = {
  title: string;
  connected: boolean;
  inputReady?: boolean;
  stream?: MediaStream | null;
  onInput: (input: RemoteDesktopInput) => boolean;
  onDisconnect: () => void;
  onReconnect?: () => void;
  reconnecting?: boolean;
  sessionExpiresAt?: string | null;
};

export default function RemoteDesktopSurface({ title, connected, inputReady = false, stream = null, onInput, onDisconnect, onReconnect, reconnecting = false, sessionExpiresAt = null }: Props) {
  const surfaceRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const mobileInputRef = useRef<HTMLInputElement>(null);
  const heldKeysRef = useRef<Set<string>>(new Set());
  const activePointerRef = useRef<{ id: number; x: number; y: number; button: number } | null>(null);
  const [heldModifiers, setHeldModifiers] = useState<string[]>([]);
  const [fit, setFit] = useState(true);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [fullScreen, setFullScreen] = useState(false);
  const [pictureInPicture, setPictureInPicture] = useState(false);
  const [preferencesLoaded, setPreferencesLoaded] = useState(false);
  const [streamStatus, setStreamStatus] = useState("स्ट्रीम उपलब्ध नहीं");
  const [inputStatus, setInputStatus] = useState("इनपुट चैनल की प्रतीक्षा है");

  useEffect(() => {
    setInputStatus(inputReady ? "इनपुट चैनल तैयार है" : "इनपुट चैनल उपलब्ध नहीं");
  }, [inputReady]);

  function releaseHeldKeys() {
    for (const key of heldKeysRef.current) onInput({ type: "key", action: "up", key });
    heldKeysRef.current.clear();
    setHeldModifiers([]);
    const activePointer = activePointerRef.current;
    if (activePointer) {
      onInput({ type: "pointer", action: "up", x: activePointer.x, y: activePointer.y, button: activePointer.button });
      activePointerRef.current = null;
    }
  }

  function sendKey(key: string, action: "down" | "up") {
    if (!connected) return;
    if (action === "down") {
      if (heldKeysRef.current.has(key)) return;
      heldKeysRef.current.add(key);
    } else {
      heldKeysRef.current.delete(key);
    }
    const sent = onInput({ type: "key", action, key });
    if (!sent && action === "down") heldKeysRef.current.delete(key);
    setInputStatus(sent ? "कीबोर्ड इनपुट भेजा गया" : "इनपुट चैनल उपलब्ध नहीं या व्यस्त है");
  }

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("cloudlink.remote-workspace.v1");
      if (saved) {
        const preferences = JSON.parse(saved) as { fit?: unknown; audioEnabled?: unknown; keyboardOpen?: unknown };
        if (typeof preferences.fit === "boolean") setFit(preferences.fit);
        if (typeof preferences.audioEnabled === "boolean") setAudioEnabled(preferences.audioEnabled);
        if (typeof preferences.keyboardOpen === "boolean") setKeyboardOpen(preferences.keyboardOpen);
      }
    } catch {
      // Ignore unavailable storage or invalid saved preferences.
    }
    setPreferencesLoaded(true);
  }, []);

  useEffect(() => {
    if (!preferencesLoaded) return;
    try {
      window.localStorage.setItem("cloudlink.remote-workspace.v1", JSON.stringify({ fit, audioEnabled, keyboardOpen }));
    } catch {
      // The workspace remains usable when browser storage is unavailable.
    }
  }, [fit, audioEnabled, keyboardOpen, preferencesLoaded]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const updatePictureInPicture = () => setPictureInPicture(document.pictureInPictureElement === video);
    video.addEventListener("enterpictureinpicture", updatePictureInPicture);
    video.addEventListener("leavepictureinpicture", updatePictureInPicture);
    return () => {
      video.removeEventListener("enterpictureinpicture", updatePictureInPicture);
      video.removeEventListener("leavepictureinpicture", updatePictureInPicture);
    };
  }, [stream]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.srcObject = stream;
    video.muted = !audioEnabled;
    if (!stream) setStreamStatus("स्ट्रीम उपलब्ध नहीं");
    else {
      const tracks = stream.getVideoTracks();
      setStreamStatus(tracks.length ? "वीडियो ट्रैक मिला · वीडियो लोड हो रहा है" : "वीडियो ट्रैक की प्रतीक्षा है");
      const updateTracks = () => {
        if (tracks.every(track => track.readyState === "ended")) setStreamStatus("वीडियो स्ट्रीम समाप्त हो गई");
      };
      tracks.forEach(track => track.addEventListener("ended", updateTracks));
      void video.play().catch(() => setStreamStatus("वीडियो चलाने के लिए स्क्रीन पर टैप करें"));
      return () => { tracks.forEach(track => track.removeEventListener("ended", updateTracks)); video.srcObject = null; };
    }
    return () => { video.srcObject = null; };
  }, [stream, audioEnabled]);

  useEffect(() => {
    if (!connected) releaseHeldKeys();
    return () => releaseHeldKeys();
  }, [connected]);

  useEffect(() => {
    const node = surfaceRef.current;
    if (!node || !connected) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
      event.preventDefault();
      sendKey(event.key, "down");
    };
    const handleKeyUp = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
      event.preventDefault();
      sendKey(event.key, "up");
    };
    const handleBlur = () => releaseHeldKeys();
    node.addEventListener("keydown", handleKeyDown);
    node.addEventListener("keyup", handleKeyUp);
    window.addEventListener("blur", handleBlur);
    return () => {
      node.removeEventListener("keydown", handleKeyDown);
      node.removeEventListener("keyup", handleKeyUp);
      window.removeEventListener("blur", handleBlur);
    };
  }, [connected, onInput]);

  useEffect(() => {
    const updateFullscreen = () => setFullScreen(document.fullscreenElement === surfaceRef.current);
    document.addEventListener("fullscreenchange", updateFullscreen);
    return () => document.removeEventListener("fullscreenchange", updateFullscreen);
  }, []);

  function sendPointer(event: PointerEvent<HTMLDivElement>, action: "down" | "up" | "move") {
    if (!connected) return;
    const video = videoRef.current;
    const target = video && video.videoWidth > 0 && video.videoHeight > 0 ? video : event.currentTarget;
    const rect = target.getBoundingClientRect();
    const videoRatio = video && video.videoWidth > 0 && video.videoHeight > 0
      ? video.videoWidth / video.videoHeight
      : rect.width / Math.max(1, rect.height);
    const boxRatio = rect.width / Math.max(1, rect.height);
    const contentWidth = boxRatio > videoRatio ? rect.height * videoRatio : rect.width;
    const contentHeight = boxRatio > videoRatio ? rect.height : rect.width / videoRatio;
    const offsetX = (rect.width - contentWidth) / 2;
    const offsetY = (rect.height - contentHeight) / 2;
    const x = Math.max(0, Math.min(1, (event.clientX - rect.left - offsetX) / Math.max(1, contentWidth)));
    const y = Math.max(0, Math.min(1, (event.clientY - rect.top - offsetY) / Math.max(1, contentHeight)));
    const active = activePointerRef.current;
    const button = event.button >= 0 ? event.button : active?.button ?? 0;
    if (active) activePointerRef.current = { ...active, x, y, button };
    const sent = onInput({ type: "pointer", action, x, y, button });
    if (action !== "move" || !sent) setInputStatus(sent ? "माउस इनपुट भेजा गया" : "माउस इनपुट नहीं भेजा जा सका");
  }

  async function togglePictureInPicture() {
    const video = videoRef.current;
    if (!video || !stream || !("pictureInPictureEnabled" in document) || !document.pictureInPictureEnabled) return;
    try {
      if (document.pictureInPictureElement === video) await document.exitPictureInPicture();
      else await video.requestPictureInPicture();
    } catch {
      // Picture-in-picture may be unavailable or blocked by the browser.
    }
  }

  async function toggleFullscreen() {
    const target = surfaceRef.current;
    if (!target) return;
    try {
      if (document.fullscreenElement === target) await document.exitFullscreen();
      else await target.requestFullscreen();
    } catch {
      // Fullscreen may be blocked by the browser; the workspace remains usable.
    }
  }

  return (
    <section className="remote-workspace" aria-label="रिमोट डेस्कटॉप">
      <header className="remote-toolbar">
        <div><strong>{title}</strong><span className={connected ? "remote-status online" : "remote-status"}>{connected ? "गेटवे कनेक्टेड" : "गेटवे उपलब्ध नहीं"}</span>{sessionExpiresAt && <span className="remote-expiry">सत्र समाप्ति: {new Date(sessionExpiresAt).toLocaleTimeString()}</span>}</div>
        <div className="remote-tools">
          <button type="button" onClick={() => setFit(value => !value)}>{fit ? "मूल आकार" : "स्क्रीन में फिट"}</button>
          <button type="button" onClick={() => setKeyboardOpen(value => !value)} aria-expanded={keyboardOpen}>कीबोर्ड</button>
          <button type="button" onClick={() => setAudioEnabled(value => !value)} disabled={!stream} aria-pressed={audioEnabled}>{audioEnabled ? "आवाज़ बंद" : "आवाज़ चालू"}</button>
          <button type="button" onClick={togglePictureInPicture} disabled={!stream || !("pictureInPictureEnabled" in document) || !document.pictureInPictureEnabled} aria-pressed={pictureInPicture}>{pictureInPicture ? "फ्लोटिंग वीडियो बंद" : "फ्लोटिंग वीडियो"}</button>
          <button type="button" onClick={toggleFullscreen}>{fullScreen ? "फुल स्क्रीन बंद" : "फुल स्क्रीन"}</button>
          {!connected && onReconnect && <button type="button" onClick={onReconnect} disabled={reconnecting}>{reconnecting ? "दोबारा जोड़ रहे हैं…" : "फिर से कनेक्ट करें"}</button>}
          <button type="button" onClick={() => { releaseHeldKeys(); onDisconnect(); }}>बंद करें</button>
        </div>
      </header>
      {stream && <p className="remote-stream-status" role="status">{streamStatus}</p>}
      <p className="remote-input-status" role="status" aria-live="polite">{inputStatus}</p>
      <div
        ref={surfaceRef}
        className={fit ? "remote-screen fit" : "remote-screen native"}
        tabIndex={0}
        role="application"
        aria-label="रिमोट कंप्यूटर स्क्रीन"
        onPointerDown={event => { event.currentTarget.focus(); event.currentTarget.setPointerCapture(event.pointerId); activePointerRef.current = { id: event.pointerId, x: 0, y: 0, button: event.button >= 0 ? event.button : 0 }; sendPointer(event, "down"); }}
        onPointerMove={event => { if (activePointerRef.current?.id === event.pointerId) sendPointer(event, "move"); }}
        onPointerUp={event => { if (activePointerRef.current?.id === event.pointerId) { sendPointer(event, "up"); activePointerRef.current = null; if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); } }}
        onPointerCancel={event => { if (activePointerRef.current?.id === event.pointerId) { sendPointer(event, "up"); activePointerRef.current = null; if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); } }}
        onContextMenu={event => event.preventDefault()}
      >
        {stream ? <video ref={videoRef} className="remote-video" autoPlay playsInline muted={!audioEnabled} aria-label="वास्तविक रिमोट डेस्कटॉप स्ट्रीम" onLoadedMetadata={event => setStreamStatus(`वीडियो आकार: ${event.currentTarget.videoWidth} × ${event.currentTarget.videoHeight}`)} onPlaying={() => setStreamStatus("वास्तविक स्क्रीन स्ट्रीम चल रही है")} onWaiting={() => setStreamStatus("स्क्रीन स्ट्रीम बफर हो रही है")} onError={() => setStreamStatus("वीडियो स्ट्रीम में त्रुटि हुई")} /> : <div className="remote-placeholder">
          <span className="remote-screen-icon">▣</span>
          <strong>{connected ? "डेस्कटॉप स्ट्रीम की प्रतीक्षा है" : "रिमोट डेस्कटॉप कनेक्शन उपलब्ध नहीं"}</strong>
          <p>यह सतह केवल गेटवे से मिली वास्तविक स्क्रीन स्ट्रीम दिखाएगी। बिना गेटवे के कोई नकली डेस्कटॉप नहीं दिखाया जाता।</p>
        </div>}
      </div>
      {keyboardOpen && <div className="remote-keyboard-help">
        <label className="remote-mobile-typing" htmlFor="remote-mobile-keyboard">मोबाइल कीबोर्ड से टाइप करें
          <input ref={mobileInputRef} id="remote-mobile-keyboard" type="text" autoComplete="off" autoCapitalize="off" spellCheck={false} placeholder="यहाँ टैप करके टाइप करें…"
            onKeyDown={event => { event.preventDefault(); if (event.nativeEvent.isComposing) return; for (const modifier of heldModifiers) sendKey(modifier, "down"); sendKey(event.key, "down"); }}
            onKeyUp={event => { event.preventDefault(); sendKey(event.key, "up"); for (const modifier of heldModifiers) sendKey(modifier, "up"); }}
          />
        </label>
        <div className="remote-virtual-keys" aria-label="अतिरिक्त कंप्यूटर कुंजियाँ">
          {["Escape", "Tab", "Control", "Alt", "Meta", "ArrowUp", "ArrowLeft", "ArrowDown", "ArrowRight", "Home", "End", "PageUp", "PageDown", "Insert", "Delete", "Enter", "Backspace"].map(key => {
            const modifier = ["Control", "Alt", "Meta"].includes(key);
            const held = heldModifiers.includes(key);
            return <button key={key} type="button" className={held ? "held" : ""} aria-pressed={modifier ? held : undefined} onClick={() => {
              if (modifier) { setHeldModifiers(current => current.includes(key) ? current.filter(item => item !== key) : [...current, key]); return; }
              sendKey(key, "down"); sendKey(key, "up");
            }}>{key.replace("Arrow", "")}</button>;
          })}
          <button type="button" onClick={() => mobileInputRef.current?.focus()}>कीबोर्ड खोलें</button>
        </div>
        <p>कुंजियाँ तभी दूरस्थ कंप्यूटर तक जाएँगी जब WebRTC इनपुट चैनल खुला हो।</p>
      </div>}
      <p className="remote-footnote">माउस और कीबोर्ड इनपुट WebRTC डेटा चैनल से भेजे जाते हैं। गेटवे तथा दूरस्थ मशीन को इन संदेशों का समर्थन करना आवश्यक है।</p>
    </section>
  );
}
