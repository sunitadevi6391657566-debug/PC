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
  stream?: MediaStream | null;
  onInput: (input: RemoteDesktopInput) => void;
  onDisconnect: () => void;
};

/**
 * Transport-independent remote desktop surface.
 * A verified gateway transport must provide the rendered desktop stream and
 * consume the input events; this component does not simulate a remote PC.
 */
export default function RemoteDesktopSurface({ title, connected, stream = null, onInput, onDisconnect }: Props) {
  const surfaceRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const activePointerRef = useRef<number | null>(null);
  const [fit, setFit] = useState(true);
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.srcObject = stream;
    if (stream) void video.play().catch(() => undefined);
    return () => { video.srcObject = null; };
  }, [stream]);

  useEffect(() => {
    const node = surfaceRef.current;
    if (!node || !connected) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
      event.preventDefault();
      onInput({ type: "key", action: "down", key: event.key });
    };
    const handleKeyUp = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
      event.preventDefault();
      onInput({ type: "key", action: "up", key: event.key });
    };
    node.addEventListener("keydown", handleKeyDown);
    node.addEventListener("keyup", handleKeyUp);
    return () => {
      node.removeEventListener("keydown", handleKeyDown);
      node.removeEventListener("keyup", handleKeyUp);
    };
  }, [connected, onInput]);

  function sendPointer(event: PointerEvent<HTMLDivElement>, action: "down" | "up" | "move") {
    if (!connected) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
    onInput({ type: "pointer", action, x, y, button: event.button });
  }

  return (
    <section className="remote-workspace" aria-label="रिमोट डेस्कटॉप">
      <header className="remote-toolbar">
        <div><strong>{title}</strong><span className={connected ? "remote-status online" : "remote-status"}>{connected ? "गेटवे कनेक्टेड" : "गेटवे उपलब्ध नहीं"}</span></div>
        <div className="remote-tools">
          <button type="button" onClick={() => setFit(value => !value)}>{fit ? "मूल आकार" : "स्क्रीन में फिट"}</button>
          <button type="button" onClick={() => setKeyboardOpen(value => !value)}>कीबोर्ड</button>
          <button type="button" onClick={onDisconnect}>बंद करें</button>
        </div>
      </header>
      <div
        ref={surfaceRef}
        className={fit ? "remote-screen fit" : "remote-screen native"}
        tabIndex={0}
        role="application"
        aria-label="रिमोट कंप्यूटर स्क्रीन"
        onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); activePointerRef.current = event.pointerId; sendPointer(event, "down"); }}
        onPointerMove={event => { if (activePointerRef.current === event.pointerId) sendPointer(event, "move"); }}
        onPointerUp={event => { if (activePointerRef.current === event.pointerId) { sendPointer(event, "up"); activePointerRef.current = null; } }}
        onPointerCancel={event => { if (activePointerRef.current === event.pointerId) { sendPointer(event, "up"); activePointerRef.current = null; } }}
        onContextMenu={event => event.preventDefault()}
      >
        {stream ? <video ref={videoRef} className="remote-video" autoPlay playsInline muted aria-label="वास्तविक रिमोट डेस्कटॉप स्ट्रीम" /> : <div className="remote-placeholder">
          <span className="remote-screen-icon">▣</span>
          <strong>{connected ? "डेस्कटॉप स्ट्रीम की प्रतीक्षा है" : "रिमोट डेस्कटॉप कनेक्शन उपलब्ध नहीं"}</strong>
          <p>यह सतह केवल गेटवे से मिली वास्तविक स्क्रीन स्ट्रीम दिखाएगी। बिना गेटवे के कोई नकली डेस्कटॉप नहीं दिखाया जाता।</p>
        </div>}
      </div>
      {keyboardOpen && <div className="remote-keyboard-help"><span>कंप्यूटर कीबोर्ड इस्तेमाल करने के लिए स्क्रीन पर टैप करें और टाइप करें।</span><button type="button" onClick={() => surfaceRef.current?.focus()}>स्क्रीन फोकस करें</button></div>}
      <p className="remote-footnote">माउस और कीबोर्ड इनपुट WebRTC डेटा चैनल से भेजे जाते हैं। गेटवे तथा दूरस्थ मशीन को इन संदेशों का समर्थन करना आवश्यक है।</p>
    </section>
  );
}
