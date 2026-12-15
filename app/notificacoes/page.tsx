import { ServerAuthGuard } from "@/components/auth/server-guard";
import { NotificationsView } from "@/components/account/notifications-view";

export const metadata = {
  title: "Notificações",
};

export default function NotificacoesPage() {
  return (
    <ServerAuthGuard nextPath="/notificacoes">
      <NotificationsView />
    </ServerAuthGuard>
  );
}
