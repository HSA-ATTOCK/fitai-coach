import type { ReactNode } from "react";
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./fitai-stitch-theme.css";
import { AppShell } from "@/components/layout/app-shell";
import { ChatProvider } from "@/lib/chat/chat-store";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "FitAI Coach | Your Personal Fitness Assistant",
    template: "%s | FitAI Coach",
  },
  description:
    "Track your meals, nutrition, workouts, water intake, and fitness progress with FitAI Coach.",
};

export const viewport: Viewport = { themeColor: "#080a09" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en" data-scroll-behavior="smooth"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body>
        <ChatProvider>
          <AppShell>{children}</AppShell>
        </ChatProvider>
      </body>
    </html>
  );
}
