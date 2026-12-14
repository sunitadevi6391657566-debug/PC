import type { RemoteDesktopGateway, RemoteDesktopSession } from "@/lib/providers/remote-desktop";

const SESSION_TTL_SECONDS = 3600;

function gatewayConfiguration() {
  const endpoint = process.env.REMOTE_DESKTOP_GATEWAY_URL;
  const secret = process.env.REMOTE_DESKTOP_GATEWAY_SECRET;
  if (!endpoint || !secret) return null;

  let parsed: URL;
  try {
    parsed = new URL(endpoint);
  } catch {
    throw new Error("REMOTE_DESKTOP_GATEWAY_URL is invalid.");
  }
  if (parsed.protocol !== "https:" && process.env.NODE_ENV !== "development") {
    throw new Error("Remote desktop gateway must use HTTPS.");
  }
  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new Error("Gateway URL must not contain credentials, query, or fragment.");
  }
  return { endpoint: parsed.toString().replace(/\/$/, ""), secret };
}

function parseIceServers(value: unknown): RTCIceServer[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length > 8) {
    throw new Error("Gateway ICE server configuration is invalid.");
  }

  const servers: RTCIceServer[] = [];
  let urlCount = 0;
  for (const item of value) {
    if (!item || typeof item !== "object") throw new Error("Gateway ICE server entry is invalid.");
    const entry = item as Record<string, unknown>;
    const urls = typeof entry.urls === "string" ? [entry.urls] : entry.urls;
    if (!Array.isArray(urls) || urls.length < 1 || urls.length > 8 ||
        urls.some(url => typeof url !== "string" || url.length > 2048 ||
          !/^(stun|stuns|turn|turns):/i.test(url))) {
      throw new Error("Gateway ICE URLs must use STUN or TURN.");
    }
    urlCount += urls.length;
    if (urlCount > 16) throw new Error("Gateway returned too many ICE URLs.");

    const server: RTCIceServer = { urls: urls as string[] };
    if (entry.username !== undefined) {
      if (typeof entry.username !== "string" || entry.username.length > 512) {
        throw new Error("Gateway TURN username is invalid.");
      }
      server.username = entry.username;
    }
    if (entry.credential !== undefined) {
      if (typeof entry.credential !== "string" || entry.credential.length > 2048) {
        throw new Error("Gateway TURN credential is invalid.");
      }
      server.credential = entry.credential;
    }
    if (urls.some(url => /^(turn|turns):/i.test(url)) &&
        (!server.username || !server.credential)) {
      throw new Error("TURN entries require temporary username and credential.");
    }
    servers.push(server);
  }
  return servers;
}

function parseSession(value: unknown): RemoteDesktopSession {
  if (!value || typeof value !== "object") throw new Error("Gateway response is invalid.");
  const data = value as Record<string, unknown>;
  if (
    typeof data.gatewayUrl !== "string" ||
    typeof data.accessToken !== "string" ||
    typeof data.sessionId !== "string" ||
    (data.protocol !== "WEBRTC" && data.protocol !== "WEBSOCKET") ||
    typeof data.expiresAt !== "string"
  ) throw new Error("Gateway response is missing required session fields.");

  const gatewayUrl = new URL(data.gatewayUrl);
  const expiresAt = new Date(data.expiresAt);
  if (gatewayUrl.protocol !== "https:" || !Number.isFinite(expiresAt.getTime())) {
    throw new Error("Gateway returned an unsafe URL or invalid expiry.");
  }
  if (data.accessToken.length < 16 || data.accessToken.length > 4096 || data.sessionId.length > 256) {
    throw new Error("Gateway returned invalid session credentials.");
  }
  if (expiresAt.getTime() <= Date.now() || expiresAt.getTime() > Date.now() + SESSION_TTL_SECONDS * 1000 + 15000) {
    throw new Error("Gateway session expiry is outside the permitted short lifetime.");
  }
  return {
    gatewayUrl: gatewayUrl.toString(),
    accessToken: data.accessToken,
    protocol: data.protocol,
    sessionId: data.sessionId,
    expiresAt,
    iceServers: parseIceServers(data.iceServers)
  };
}

export class HttpRemoteDesktopGateway implements RemoteDesktopGateway {
  async createSession(input: {
    machineId: string;
    ownerId: string;
    providerRef: string;
    expiresInSeconds: number;
  }) {
    const config = gatewayConfiguration();
    if (!config) throw new Error("Remote desktop gateway is not configured.");

    const response = await fetch(config.endpoint + "/v1/sessions", {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + config.secret,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        machineId: input.machineId,
        ownerId: input.ownerId,
        providerRef: input.providerRef,
        expiresInSeconds: SESSION_TTL_SECONDS
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(10000)
    });
    if (!response.ok) throw new Error("Remote desktop gateway rejected session creation.");
    return parseSession(await response.json());
  }

  async revokeSession(input: { sessionId: string; providerRef: string }) {
    const config = gatewayConfiguration();
    if (!config) throw new Error("Remote desktop gateway is not configured.");

    const response = await fetch(config.endpoint + "/v1/sessions/" + encodeURIComponent(input.sessionId), {
      method: "DELETE",
      headers: {
        "Authorization": "Bearer " + config.secret,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ providerRef: input.providerRef }),
      cache: "no-store",
      signal: AbortSignal.timeout(10000)
    });
    if (!response.ok && response.status !== 404) {
      throw new Error("Remote desktop gateway rejected session revocation.");
    }
  }
}

export const remoteDesktopGateway = new HttpRemoteDesktopGateway();
