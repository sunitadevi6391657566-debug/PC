/**
 * Browser-side WebRTC transport primitive for a real remote-desktop gateway.
 *
 * The application must supply an authenticated signaling exchange that returns
 * the gateway's SDP answer. This module does not invent endpoints, credentials,
 * TURN servers, or a remote machine. The gateway must validate ownership and
 * issue short-lived session credentials before this client is created.
 */

export type RemoteDesktopSignalRequest = {
  offerSdp: string;
};

export type RemoteDesktopSignalResponse = {
  answerSdp: string;
};

export type RemoteDesktopSignalExchange = (
  request: RemoteDesktopSignalRequest
) => Promise<RemoteDesktopSignalResponse>;

export type RemoteDesktopInputMessage = {
  type: "pointer" | "key";
  action: "down" | "up" | "move";
  x?: number;
  y?: number;
  button?: number;
  key?: string;
};

export type RemoteDesktopWebRTCOptions = {
  exchangeSignal: RemoteDesktopSignalExchange;
  iceServers?: RTCIceServer[];
  onStream: (stream: MediaStream | null) => void;
  onConnectionState?: (state: RTCPeerConnectionState) => void;
  onInputChannelState?: (state: RTCDataChannelState) => void;
};

function waitForIceGatheringComplete(peer: RTCPeerConnection): Promise<void> {
  if (peer.iceGatheringState === "complete") return Promise.resolve();

  return new Promise((resolve, reject) => {
    const timeout = window.setTimeout(() => {
      cleanup();
      reject(new Error("WebRTC ICE gathering timed out."));
    }, 15000);

    const checkState = () => {
      if (peer.iceGatheringState === "complete") {
        cleanup();
        resolve();
      }
    };

    const cleanup = () => {
      window.clearTimeout(timeout);
      peer.removeEventListener("icegatheringstatechange", checkState);
    };

    peer.addEventListener("icegatheringstatechange", checkState);
  });
}

export class RemoteDesktopWebRTCClient {
  private readonly peer: RTCPeerConnection;
  private readonly inputChannel: RTCDataChannel;
  private closed = false;
  private activeStream: MediaStream | null = null;
  private readonly onStream: (stream: MediaStream | null) => void;

  private constructor(
    peer: RTCPeerConnection,
    inputChannel: RTCDataChannel,
    onStream: (stream: MediaStream | null) => void
  ) {
    this.peer = peer;
    this.inputChannel = inputChannel;
    this.inputChannel.bufferedAmountLowThreshold = 64 * 1024;
    this.onStream = onStream;
  }

  static async connect(options: RemoteDesktopWebRTCOptions) {
    const peer = new RTCPeerConnection({ iceServers: options.iceServers });
    const inputChannel = peer.createDataChannel("remote-input", {
      ordered: true
    });
    const client = new RemoteDesktopWebRTCClient(peer, inputChannel, options.onStream);

    peer.addEventListener("track", event => {
      const stream = event.streams[0] ?? new MediaStream([event.track]);
      client.attachStream(stream);
    });
    peer.addEventListener("connectionstatechange", () => {
      options.onConnectionState?.(peer.connectionState);
    });
    inputChannel.addEventListener("open", () => options.onInputChannelState?.("open"));
    inputChannel.addEventListener("close", () => options.onInputChannelState?.("closed"));
    inputChannel.addEventListener("closing", () => options.onInputChannelState?.("closing"));
    inputChannel.addEventListener("error", () => options.onInputChannelState?.("closed"));
    options.onInputChannelState?.(inputChannel.readyState);

    const negotiation = async () => {
      const offer = await peer.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: true
      });
      await peer.setLocalDescription(offer);
      await waitForIceGatheringComplete(peer);

      const localSdp = peer.localDescription?.sdp;
      if (!localSdp) throw new Error("WebRTC offer was not created.");

      const signal = await options.exchangeSignal({ offerSdp: localSdp });
      if (!signal.answerSdp) throw new Error("Gateway returned no SDP answer.");

      await peer.setRemoteDescription({
        type: "answer",
        sdp: signal.answerSdp
      });
    };

    let timeoutId: number | undefined;
    try {
      await Promise.race([
        negotiation(),
        new Promise<never>((_, reject) => {
          timeoutId = window.setTimeout(() => reject(new Error("रिमोट डेस्कटॉप सिग्नलिंग 30 सेकंड में पूरी नहीं हुई।")), 30000);
        })
      ]);
      return client;
    } catch (error) {
      client.close();
      throw error;
    } finally {
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
    }
  }

  private attachStream(stream: MediaStream) {
    if (this.closed) return;
    if (this.activeStream === stream) return;
    this.activeStream = stream;
    const clearIfEnded = () => {
      if (this.activeStream && this.activeStream.getTracks().every(track => track.readyState === "ended")) {
        this.activeStream = null;
        this.onStream(null);
      }
    };
    for (const track of stream.getTracks()) track.addEventListener("ended", clearIfEnded);
    stream.addEventListener("removetrack", clearIfEnded);
    this.onStream(stream);
  }

  sendInput(input: RemoteDesktopInputMessage): boolean {
    if (this.closed || this.peer.connectionState !== "connected" || this.inputChannel.readyState !== "open") return false;
    const bufferLimit = input.type === "pointer" && input.action === "move" ? 256 * 1024 : 1024 * 1024;
    if (this.inputChannel.bufferedAmount > bufferLimit) return false;
    if (input.type === "pointer") {
      if (typeof input.x !== "number" || typeof input.y !== "number" ||
          !Number.isFinite(input.x) || !Number.isFinite(input.y) ||
          input.x < 0 || input.x > 1 || input.y < 0 || input.y > 1 ||
          !["down", "up", "move"].includes(input.action)) return false;
    } else if (typeof input.key !== "string" || input.key.length < 1 || input.key.length > 64 ||
               !["down", "up"].includes(input.action)) {
      return false;
    }

    try {
      this.inputChannel.send(JSON.stringify(input));
      return true;
    } catch {
      return false;
    }
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    if (this.inputChannel.readyState !== "closed") this.inputChannel.close();
    this.peer.close();
    this.activeStream = null;
    this.onStream(null);
  }

  get inputReady(): boolean {
    return !this.closed && this.peer.connectionState === "connected" && this.inputChannel.readyState === "open";
  }

  get connectionState(): RTCPeerConnectionState {
    return this.peer.connectionState;
  }
}
