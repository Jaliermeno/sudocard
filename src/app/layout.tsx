import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Corporate Affairs Commission & Official Allocation Registry",
  description:
    "Official Corporate Affairs Commission Grant Portal & Surveyed Land Allocation Registry.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col bg-slate-50 text-slate-900 antialiased overflow-x-hidden">
        <main className="flex-1 flex flex-col">{children}</main>
      </body>
    </html>
  );
}
