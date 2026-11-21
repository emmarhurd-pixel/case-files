import type { Metadata } from "next";
// Typewriter fonts, bundled with the app (no outside font service, works offline)
import "@fontsource/special-elite/400.css";
import "@fontsource/courier-prime/400.css";
import "@fontsource/courier-prime/400-italic.css";
import "@fontsource/courier-prime/700.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Case Files",
  description: "Go down the rabbit hole. Keep the evidence.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="case-file">
      <body>{children}</body>
    </html>
  );
}
