import { ServerAuthGuard } from "@/components/auth/server-guard";
import { CartView } from "@/components/account/cart-view";

export const metadata = {
  title: "Carrinho",
};

export default function CarrinhoPage() {
  return (
    <ServerAuthGuard nextPath="/carrinho">
      <CartView />
    </ServerAuthGuard>
  );
}
