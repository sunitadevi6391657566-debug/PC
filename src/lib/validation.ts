import { z } from "zod";

export const registerSchema = z.object({
  email: z.email().max(254),
  password: z.string().min(10).max(128),
  displayName: z.string().trim().min(2).max(60)
});

export const loginSchema = z.object({
  email: z.email().max(254),
  password: z.string().min(1).max(128)
});

export const machineSchema = z.object({
  name: z.string().trim().min(2).max(60),
  operatingSystem: z.enum(["UBUNTU", "DEBIAN", "WINDOWS"]),
  cpuCores: z.number().int().min(1).max(64),
  memoryGb: z.number().int().min(1).max(512),
  storageGb: z.number().int().min(20).max(4000),
  gpuClass: z.enum(["NONE", "GPU_STANDARD", "GPU_HIGH"]).default("NONE")
});
export const profileSchema = z.object({
  displayName: z.string().trim().min(2).max(60)
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(10).max(128)
});
