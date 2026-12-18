import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Clearfit — Your career, in focus",
  description: "Understand your resume match, improve your story, and practice interviews with thoughtful AI feedback.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
