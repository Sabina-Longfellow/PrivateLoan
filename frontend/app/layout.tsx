import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "./providers";

export const metadata: Metadata = {
  title: "Private Loan DApp — FHEVM",
  description: "Secure private lending powered by Zama FHEVM",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="text-foreground antialiased bg-black">
        <main className="flex flex-col max-w-screen-xl mx-auto pb-20 min-w-[850px]">
          <Providers>{children}</Providers>
        </main>
      </body>
    </html>
  );
}


