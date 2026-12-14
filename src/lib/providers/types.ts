export type ProvisionRequest = {
  machineId: string;
  ownerId: string;
  name: string;
  operatingSystem: "UBUNTU" | "DEBIAN" | "WINDOWS";
  cpuCores: number;
  memoryGb: number;
  storageGb: number;
  gpuClass: string | null;
  region?: string;
};

export type ProviderMachine = {
  providerRef: string;
  status: "QUEUED" | "PROVISIONING" | "STARTING" | "READY" | "CONNECTED" | "STOPPING" | "STOPPED" | "FAILED";
  region: string;
};

export interface ComputeProvider {
  readonly id: string;
  provision(input: ProvisionRequest): Promise<ProviderMachine>;
  getStatus(providerRef: string): Promise<ProviderMachine["status"]>;
  stop(providerRef: string): Promise<void>;
  terminate(providerRef: string): Promise<void>;
  getUsage(providerRef: string, from: Date, to: Date): Promise<{
    cpuSeconds: number;
    gpuSeconds: number;
    storageGbHours: number;
    amountMinor: number;
    currency: string;
    measuredAt: Date;
  }[]>;
}

// A provider adapter must implement real infrastructure calls and verified usage.
// Never return synthetic IDs, resource metrics, or successful states from a placeholder.
