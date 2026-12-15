import { ServerAuthGuard } from "@/components/auth/server-guard";
import { OrdersView } from "@/components/account/orders-view";

export const metadata = {
  title: "Meus Pedidos",
};

export default function PedidosPage() {
  return (
    <ServerAuthGuard nextPath="/pedidos">
      <OrdersView />
    </ServerAuthGuard>
  );
}
