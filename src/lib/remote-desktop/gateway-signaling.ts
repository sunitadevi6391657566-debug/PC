import type {
  RemoteDesktopSignalExchange,
  RemoteDesktopSignalResponse
} from "@/lib/remote-desktop/webrtc-client";

/**
 * Creates the browser-to-gateway WebRTC signaling exchange.
 * The access token must be short-lived and scoped to one machine session.
 * The gateway must enforce its own token, origin, and session validation.
 */
export function createGatewaySignalExchange(
  gatewayUrl: string,
  accessToken: string
): RemoteDesktopSignalExchange {
  const base = new URL(gatewayUrl);
  if (base.protocol !== "https:" || base.username || base.password || base.search || base.hash) {
    throw new Error("Remote desktop gateway URL must be a clean HTTPS URL.");
  }
  if (!accessToken || accessToken.length < 16 || accessToken.length > 4096) {
    throw new Error("Remote desktop session token is invalid.");
  }

  return async ({ offerSdp }) => {
    if (!offerSdp || offerSdp.length > 256_000) {
      throw new Error("WebRTC offer is missing or too large.");
    }

    const endpoint = new URL("/v1/webrtc/offer", base);
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + accessToken,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ offerSdp }),
      cache: "no-store",
      credentials: "omit",
      signal: AbortSignal.timeout(15000)
    });

    if (!response.ok) {
      throw new Error("Remote desktop gateway rejected WebRTC signaling.");
    }

    const payload = await response.json() as Partial<RemoteDesktopSignalResponse>;
    if (typeof payload.answerSdp !== "string" || payload.answerSdp.length < 20 || payload.answerSdp.length > 256_000) {
      throw new Error("Remote desktop gateway returned an invalid WebRTC answer.");
    }
    return { answerSdp: payload.answerSdp };
  };
}
