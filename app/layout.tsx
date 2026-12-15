import type { Metadata } from "next";
import { Fraunces, Geist_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { VfsProvider } from "@/components/providers/vfs-provider";
import { AppShell } from "@/components/layout/app-shell";
import "./globals.css";

const vfsDisplay = Fraunces({
  variable: "--font-vfs-display",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

const vfsSans = Plus_Jakarta_Sans({
  variable: "--font-vfs-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const vfsMono = Geist_Mono({
  variable: "--font-vfs-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "VFS Castanhas — Castanhas, Doces Artesanais e Comunidade em Itanhaém",
    template: "%s | VFS Castanhas",
  },
  description:
    "Castanhas selecionadas, doces tradicionais e displays para PDV no varejo (B2C) e atacado (B2B). Fábrica frente ao mar em Itanhaém - SP.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pt-BR"
      className={`${vfsDisplay.variable} ${vfsSans.variable} ${vfsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-canvas text-ink selection:bg-brand-soft selection:text-brand">
        <VfsProvider>
          <AppShell>{children}</AppShell>
        </VfsProvider>
      </body>
    </html>
  );
}
