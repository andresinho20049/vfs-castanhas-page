"use client";

import type { ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Header } from "@/components/layout/header";
import { Footer } from "@/components/layout/footer";
import { ChatbotShell } from "@/components/chatbot/chatbot-shell";
import { useVfs } from "@/components/providers/vfs-provider";

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    activeFront,
    setActiveFront,
    cartCount,
    cartPulseKey,
    unreadNotifications,
    session,
    logout,
    chatOpen,
    setChatOpen,
    messages,
    chatTyping,
    sendChatMessage,
    applyCardAction,
  } = useVfs();

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <Header
        activeFront={activeFront}
        onFrontChange={setActiveFront}
        cartCount={cartCount}
        cartPulseKey={cartPulseKey}
        unreadNotifications={unreadNotifications}
        onNotificationsClick={() => router.push("/notificacoes")}
        session={{
          authenticated: session.authenticated,
          name: session.name,
          email: session.email,
          role: session.role,
          groups: session.groups,
        }}
        onLogout={() => {
          void logout();
        }}
        currentPath={pathname}
      />

      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col px-4 py-8 sm:px-6 lg:px-8">
        {children}
      </main>

      <Footer />

      <ChatbotShell
        open={chatOpen}
        onOpenChange={setChatOpen}
        messages={messages}
        onSendMessage={(text) => {
          void sendChatMessage(text);
        }}
        onApplyCardAction={applyCardAction}
        typing={chatTyping}
      />
    </div>
  );
}
