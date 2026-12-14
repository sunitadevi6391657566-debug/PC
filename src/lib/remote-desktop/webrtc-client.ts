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
  iceServers?: RTCIceServer[];
};

export type RemoteDesktopSignalExchange = (
  request: RemoteDesktopSignalRequest
) => Promise<RemoteDesktopSignalResponse>;

export type RemoteDesktopWebRTCOptions = {
  exchangeSignal: RemoteDesktopSignalExchange;
  onStream: (stream: MediaStream) => void;
  onConnectionState?: (state: RTCPeerConnectionState) => void;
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

  private constructor(
    peer: RTCPeerConnection,
    inputChannel: RTCDataChannel
  ) {
    this.peer = peer;
    this.inputChannel = inputChannel;
  }

  static async connect(options: RemoteDesktopWebRTCOptions) {
    const peer = new RTCPeerConnection();
    const inputChannel = peer.createDataChannel("remote-input", {
      ordered: true
    });
    const client = new RemoteDesktopWebRTCClient(peer, inputChannel);

    peer.addEventListener("track", event => {
      const stream = event.streams[0];
      if (stream) options.onStream(stream);
    });
    peer.addEventListener("connectionstatechange", () => {
      options.onConnectionState?.(peer.connectionState);
    });

    try {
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

      if (signal.iceServers?.length) {
        // ICE servers must be supplied before negotiation. If the gateway
        // returns them after the offer, the caller must configure them in
        // its signaling contract before using this primitive.
        throw new Error("Configure approved ICE servers before WebRTC negotiation.");
      }

      await peer.setRemoteDescription({
        type: "answer",
        sdp: signal.answerSdp
      });
      return client;
    } catch (error) {
      client.close();
      throw error;
    }
  }

  sendInput(input: unknown): boolean {
    if (
      this.closed ||
      this.inputChannel.readyState !== "open"
    ) return false;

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
  }

  get connectionState(): RTCPeerConnectionState {
    return this.peer.connectionState;
  }
}
