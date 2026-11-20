import type { Metadata } from "next";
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
