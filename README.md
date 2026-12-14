# CloudLink PC

CloudLink PC is being built as a browser-accessible cloud computing workspace. The project uses cloud-server compute only; mobile phones are not pooled for RAM, storage, or processing.

## Current software foundation

- Next.js 15 application with a responsive Hindi-first workspace interface.
- Account registration and login using bcrypt password hashes and secure, HTTP-only session cookies.
- Authenticated profile-name updates and password changes with current-password verification.
- Active-session listing and revocation of other device sessions; password changes also revoke other sessions.
- Dashboard usage panel reads only stored provider measurements and never estimates a bill.
- PostgreSQL data model using Prisma for users, sessions, virtual machine configurations, and metered usage.
- Authenticated machine configuration API. Configurations are saved as drafts until a real compute provider is integrated.
- Machine start/stop endpoints fail safely when no real provider adapter is available.
- Remote desktop gateway contract and HTTP adapter create short-lived (up to 60-minute), machine-scoped browser sessions through a private server-to-server HTTPS endpoint. The connect endpoint checks ownership and machine readiness; gateway secrets remain server-side and responses are marked no-store.
- Dashboard remote-desktop lifecycle now requests an authenticated machine-scoped gateway session, negotiates WebRTC, renders only a received video track, forwards typed pointer/keyboard events over the data channel, and requests session revocation on disconnect or logout. Workspace fit/native mode, audio preference, and keyboard-panel visibility are saved locally in the current browser; they are not synced to the account. When supported by the browser, a real received video stream can also be opened in picture-in-picture mode. Signaling uses the gateway's authenticated `/v1/webrtc/offer` endpoint. The real gateway must implement and secure the session, signaling, video, and input services. For reliable connections across restrictive NATs, its session response should include temporary `iceServers` (including TURN credentials when TURN is used); the browser never receives the long-lived gateway control secret.
- Remote session connection attempts use a generation guard: if a user disconnects, closes the page, or starts a newer connection while an older negotiation is still pending, the stale attempt is prevented from taking over the workspace and any session it receives is asked to be revoked. Disconnect clears local state before the network revocation request, and the UI busy state is released during manual cleanup. Gateway revocation remains best-effort when the network is unavailable.
- The remote workspace tracks the WebRTC input data-channel lifecycle separately from peer connectivity, displays whether keyboard/mouse input is ready, and clears local held-key state when a key-down message cannot be sent. This is transport feedback only; the gateway and remote OS must still acknowledge and process input for end-to-end confirmation.
- Machine cards include a desktop-launch control that is enabled only for READY or CONNECTED machine states.
- Dashboard machine list supports an explicit no-cache refresh, reports list-loading errors, refreshes after successful start requests, and displays each saved configuration's last update time. It does not simulate provider status changes.
- Machine dashboard includes live-database status summaries, client-side search by machine name/OS/status/GPU, OS and status filters, and sorting by creation time, name, CPU cores, RAM, or storage; filtering never changes stored machine data. Each machine card can expand to show its saved configuration ID, OS, resource choices, GPU option, and timestamps, with a copy-ID action. These details describe the saved request, not verified provider allocation.
- Usage records have an explicit no-cache refresh control with loading and error feedback; the panel continues to show only provider-recorded measurements.
- Usage API displays only recorded provider measurements; it does not invent prices or resource usage.
- Provider adapter contract defines the real operations required for provisioning, status, stop, termination, and metering.
- Health endpoint explicitly distinguishes application health from a running cloud computer.

## Run locally

1. Install Node.js 20 or newer and PostgreSQL.
2. Copy `.env.example` to `.env`.
3. Set `DATABASE_URL` to your PostgreSQL connection string.
4. Set `AUTH_SECRET` to a long random secret (at least 32 characters).
5. Install packages with `npm install`.
6. Generate the Prisma client with `npm run db:generate`.
7. Create/update the database schema with `npm run db:push`.
8. Start the development server with `npm run dev`.

Open `http://localhost:3000`.

## Environment variables

- `DATABASE_URL`: PostgreSQL connection string.
- `AUTH_SECRET`: reserved application secret; session tokens are currently random, hashed server-side, and stored in the database.
- `APP_URL`: canonical application URL for deployment.
- `COMPUTE_PROVIDER_ENABLED`: keep `false` until a real provider adapter has been implemented, tested, and configured.
- `REMOTE_DESKTOP_GATEWAY_URL`: private HTTPS gateway control endpoint. It must implement `POST /v1/sessions` and `DELETE /v1/sessions/:sessionId`.
- `REMOTE_DESKTOP_GATEWAY_SECRET`: private server-to-server bearer credential. Never put this value in browser code.

## Linux machine agent architecture

The secure Linux machine-agent lifecycle, enrollment security, control-message envelope, session-scoped input, real display capture requirements, and operational safeguards are specified in [`docs/linux-machine-agent-protocol.md`](docs/linux-machine-agent-protocol.md). This is an integration contract only; it is not an installed or running agent. The agent binary, one-time enrollment API/database, gateway control channel, and real capture/input backends still need implementation and deployment.

## Important limits at this stage

This repository currently contains the application and control-plane foundation, not an operating cloud data centre. A real cloud computer cannot be provisioned or streamed until a provider adapter, compute infrastructure, secure remote-desktop gateway, persistent storage integration, and verified billing/metering are implemented and configured.

Do not set `COMPUTE_PROVIDER_ENABLED=true` merely to make the UI appear active. The current start endpoint deliberately refuses to start a machine because no provider adapter exists. No simulated machine, fake connection state, fake usage, or fake bill is permitted.

No billable infrastructure should be created without the owner's explicit approval.

## Security and production checklist before public launch

- Configure managed PostgreSQL, backups, TLS, secrets, monitoring, and an email verification/recovery provider.
- Add rate limiting and abuse protection to authentication and public endpoints.
- Add CSRF/origin protections appropriate to the final deployment topology.
- Implement and security-review a real provider adapter and per-tenant isolation.
- Implement a hardened remote desktop gateway matching the HTTP adapter contract. `POST /v1/sessions` receives `{ machineId, ownerId, providerRef, expiresInSeconds }` and must return `{ gatewayUrl, accessToken, protocol, sessionId, expiresAt, iceServers? }`; `DELETE /v1/sessions/:sessionId` revokes it. Enforce ownership, single-purpose short-lived credentials, origin restrictions, rate limits, audit logs, and clipboard/file-transfer controls.
- Remote keyboard/pointer events are sent only while both the peer connection and ordered input data channel are open. The client bounds queued data (pointer movement is dropped first under congestion) and reports send failures in the workspace instead of silently assuming input was delivered. Pointer capture is explicitly released on pointer-up/cancel. This is transport-level send confirmation only, not proof that the remote OS processed the event.
- WebRTC negotiation now has a bounded 30-second deadline; failures close the local peer and data channel. Remote media tracks are monitored and the UI reports whether video metadata loaded, playback started, buffering began, or the track ended. This does not prove a real remote display exists until the gateway supplies a live media track.
- The remote workspace exposes an explicit reconnect action after a connection drops. Retrying first closes the previous browser peer and requests a fresh authenticated, time-limited gateway session; expired session responses are rejected and revoked where possible. The browser also closes the local peer and requests gateway revocation when the issued session expiry time is reached; the workspace displays that expiry time. When the page is hidden or unloaded, it also sends a best-effort keepalive revocation request; a network outage can still prevent gateway acknowledgement. This is a client-side safety timer, not a substitute for gateway-enforced token expiry. Adaptive desktop resizing remains. The browser workspace provides touch drag pointer tracking mapped to the actual displayed video area (including letterbox offsets from object-fit: contain), a mobile text-keyboard input field, virtual navigation/modifier keys, fullscreen mode, optional remote audio playback, and releases held keyboard/pointer inputs at their last known positions when focus is lost or the session closes. These are sent only as typed events over the authenticated WebRTC input data channel. IME/composition-based text entry may require gateway protocol support beyond individual key events. The gateway may include session-scoped `iceServers` in the session response; the application validates STUN/TURN URL schemes and requires temporary username/credential pairs for TURN entries. Use short-lived TURN credentials only. The gateway must provide `/v1/webrtc/offer`, validate its short-lived session bearer token and allowed origins, and return `{ answerSdp }`. A production TURN service still must be deployed and configured by the operator.
- Implement provider-sourced metering, pricing, payment reconciliation, refunds, and invoices before charging users.
- Run dependency, type, build, penetration, and disaster-recovery tests.

GitHub stores the source code; it does not provide the virtual machines themselves.


## Workspace file manager foundation

The signed-in dashboard includes a per-user folder manager backed by the `WorkspaceFolder` Prisma model. Authenticated APIs support listing the current folder, creating nested folders, renaming folders, and deleting empty folders. Every operation checks the current account and folder ownership. Folder deletion is intentionally blocked while child folders remain.

**Current limitation:** file-byte storage is not connected yet. The file manager does not invent sample files and does not claim uploads, downloads, copy/move, or storage usage are available. Those actions require a persistent storage provider and a secure storage adapter. Apply the updated Prisma schema to the configured PostgreSQL database (for example, review and run `npm run db:push` in the deployment environment) before using folder operations.
