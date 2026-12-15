import { ServerAuthGuard } from "@/components/auth/server-guard";
import { CheckoutView } from "@/components/account/checkout-view";

export const metadata = {
  title: "Checkout",
};

export default function CheckoutPage() {
  return (
    <ServerAuthGuard nextPath="/checkout">
      <CheckoutView />
    </ServerAuthGuard>
  );
}
