import { ServerAuthGuard } from "@/components/auth/server-guard";
import { ConsoleView } from "@/components/console/console-view";

export const metadata = {
  title: "Console Administrativo",
};

export default function ConsolePage() {
  return (
    <ServerAuthGuard nextPath="/console" adminOnly>
      <ConsoleView />
    </ServerAuthGuard>
  );
}
