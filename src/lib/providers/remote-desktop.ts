/**
 * Remote desktop gateway contract.
 *
 * A production implementation must create short-lived, machine-scoped
 * credentials at the gateway. Never return provider API keys, long-lived
 * secrets, or raw infrastructure credentials to the browser.
 */
export type RemoteDesktopProtocol = "WEBRTC" | "WEBSOCKET";

export type RemoteDesktopSession = {
  gatewayUrl: string;
  accessToken: string;
  protocol: RemoteDesktopProtocol;
  expiresAt: Date;
  sessionId: string;
  /** Short-lived ICE/TURN credentials scoped to this remote session. */
  iceServers?: RTCIceServer[];
};

export interface RemoteDesktopGateway {
  createSession(input: {
    machineId: string;
    ownerId: string;
    providerRef: string;
    expiresInSeconds: number;
  }): Promise<RemoteDesktopSession>;

  revokeSession(input: {
    sessionId: string;
    providerRef: string;
  }): Promise<void>;
}
