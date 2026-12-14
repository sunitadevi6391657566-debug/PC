# CloudLink PC

CloudLink PC is a cloud-hosted remote computing platform. Users access a real virtual computer through a browser on phones, tablets, laptops, and supported display devices.

## Project scope

- Cloud-server compute only. Mobile-device RAM, storage, and phone pooling are explicitly out of scope.
- No simulated machines, fabricated resource metrics, fake connection states, or mock billing.
- The web application and control plane will be built first. Real compute provisioning and remote desktop access will be integrated in later phases.
- No billable cloud infrastructure may be started without the user's explicit approval.

## Planned foundation

- Account authentication and authorization
- User dashboard and machine configuration
- Machine lifecycle and session state model
- Usage and cost presentation designed around verified provider data
- Provider-independent backend interfaces for later real infrastructure integrations

## Truthful status model

A machine must not be shown as ready or connected until a real provider confirms that the virtual machine is running and the remote desktop gateway is reachable. Planned states include queued, provisioning, starting, ready, connected, stopping, stopped, and failed.

## Development principles

Security, isolation, transparent pricing, persistent user data, and accurate resource metering are core requirements. GitHub stores the source code; it does not itself provide the computers that users will access.
