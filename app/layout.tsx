import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PokusAI — Proactive Assistant",
  description: "AI that acts before you ask",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
