import type { Metadata } from "next";
import "@fontsource-variable/sofia-sans";
import "@fontsource-variable/sofia-sans-extra-condensed";
import { MotionConfig } from "motion/react";
import "./globals.css";

export const metadata: Metadata = { title: "Painel DelukhaTCG", robots: { index: false, follow: false } };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body><MotionConfig reducedMotion="user">{children}</MotionConfig></body>
    </html>
  );
}
