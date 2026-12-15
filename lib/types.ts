import type {
  CommercialFront,
  ProductFrontScope,
  UserRole,
} from "@/lib/brand";
import type { CommunityCategory } from "@/components/cards/community-card";
import type { NotificationKind } from "@/components/feedback/notification-inbox";

export type ProductCategory =
  | "Castanhas Selecionadas"
  | "Doces Tradicionais"
  | "Displays para PDV";

export interface CatalogProduct {
  id: string;
  slug: string;
  name: string;
  description: string;
  category: ProductCategory;
  front: ProductFrontScope;
  presentation: string;
  price: number | null;
  unitLabel: string;
  consultPrice: boolean;
  minVolumeNote?: string;
  highlightTag?: string;
  active: boolean;
  sku: string;
  updatedAt: string;
}

export interface CartItem {
  productId: string;
  name: string;
  presentation: string;
  unitPrice: number | null;
  unitLabel: string;
  quantity: number;
  source: "manual" | "card_action" | "reorder";
  front: ProductFrontScope;
}

export type PaymentMethod = "credit_card" | "pix" | "boleto";

export type OrderStatus =
  | "AWAITING_PAYMENT"
  | "PAYMENT_VALIDATED"
  | "NFE_ISSUED"
  | "PREPARING"
  | "SHIPPED"
  | "DELIVERED_CONFIRMED"
  | "DELIVERED_AUTO_CONFIRMED"
  | "DELIVERY_DISPUTED";

export interface OrderItem {
  productId: string;
  name: string;
  presentation: string;
  unitPrice: number;
  unitLabel: string;
  quantity: number;
  front: ProductFrontScope;
}

export interface OrderRecord {
  id: string;
  code: string;
  userId: string;
  customerName: string;
  customerDocument: string;
  front: CommercialFront;
  items: OrderItem[];
  totalAmount: number;
  paymentMethod: PaymentMethod;
  efipayChargeId: string;
  nfeNumber?: string;
  nfeAttachmentUrl?: string;
  internalChannelNotified: boolean;
  status: OrderStatus;
  createdAt: string;
  shippedAt?: string;
  deliveryConfirmDeadlineAt?: string;
  deliveryDaysRemaining?: number;
  deliveryNote?: string;
}

export interface CommunityPostRecord {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  body: string;
  category: CommunityCategory;
  authorName: string;
  authorRole: string;
  publishedAtLabel: string;
  repliesCount: number;
  published: boolean;
}

export interface NotificationRecord {
  id: string;
  userId: string;
  kind: NotificationKind;
  title: string;
  message: string;
  createdAtLabel: string;
  read: boolean;
  href?: string;
}

export interface UserSession {
  authenticated: boolean;
  userId?: string;
  name?: string;
  email?: string;
  role: UserRole;
  preferredFront?: CommercialFront;
}
