import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CloudLink PC — आपका क्लाउड कंप्यूटर",
  description: "अपने ब्राउज़र से वास्तविक क्लाउड कंप्यूटर तक पहुँचने का सुरक्षित प्लेटफ़ॉर्म।",
  applicationName: "CloudLink PC"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="hi"><body>{children}</body></html>;
}