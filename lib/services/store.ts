import type {
  CatalogProduct,
  CommunityPostRecord,
  NotificationRecord,
  OrderRecord,
} from "@/lib/types";

interface ChatbotProfileStoreItem {
  userId: string;
  preferredFront: "b2c" | "b2b";
  history: Array<{ sender: "user" | "assistant"; text: string; at: string }>;
}

interface VfsMemoryStore {
  products: CatalogProduct[];
  orders: OrderRecord[];
  notifications: NotificationRecord[];
  communityPosts: CommunityPostRecord[];
  chatbotProfiles: Map<string, ChatbotProfileStoreItem>;
}

const INITIAL_PRODUCTS: CatalogProduct[] = [
  {
    id: "prod_caju_w1_250g",
    slug: "castanha-de-caju-w1-torrada-250g",
    name: "Castanha de Caju W1 Torrada",
    description:
      "Inteira, crocante e torrada artesanalmente na fábrica em Itanhaém com toque suave de sal marinho.",
    category: "Castanhas Selecionadas",
    front: "b2c",
    presentation: "Pote 250g",
    price: 34.9,
    unitLabel: "pote",
    consultPrice: false,
    highlightTag: "Mais pedida",
    active: true,
    sku: "VFS-CAJU-W1-250",
    updatedAt: "2026-12-10T10:00:00Z",
  },
  {
    id: "prod_caju_caramelizada_300g",
    slug: "castanha-de-caju-caramelizada-300g",
    name: "Castanha Caramelizada Artesanal",
    description:
      "Cobertura crocante de caramelo tostado na medida certa — receita tradicional da casa.",
    category: "Castanhas Selecionadas",
    front: "b2c",
    presentation: "Pote 300g",
    price: 32.5,
    unitLabel: "pote",
    consultPrice: false,
    highlightTag: "Receita da casa",
    active: true,
    sku: "VFS-CAJU-CAR-300",
    updatedAt: "2026-12-10T10:00:00Z",
  },
  {
    id: "prod_caju_w1_caixa_5kg",
    slug: "castanha-de-caju-w1-caixa-5kg-b2b",
    name: "Castanha de Caju W1 — Caixa Atacado",
    description:
      "Abastecimento contínuo com padronização W1, embalagem a vácuo e emissão de NF-e para empórios e mercados.",
    category: "Castanhas Selecionadas",
    front: "b2b",
    presentation: "Caixa 5kg (a vácuo)",
    price: 445.0,
    unitLabel: "caixa",
    consultPrice: false,
    minVolumeNote: "Atacado B2B • Pedido mínimo de 2 caixas",
    highlightTag: "Abastecimento B2B",
    active: true,
    sku: "VFS-CAJU-W1-5KG",
    updatedAt: "2026-12-11T14:20:00Z",
  },
  {
    id: "prod_doces_sortidos_12",
    slug: "doces-tradicionais-caixa-sortida",
    name: "Caixa Sortida de Doces Tradicionais",
    description:
      "Seleção de bananada, cocada cremosa e pé-de-moleque artesanal para consumo em família ou revenda.",
    category: "Doces Tradicionais",
    front: "both",
    presentation: "Caixa c/ 12 unidades",
    price: 58.0,
    unitLabel: "caixa",
    consultPrice: false,
    minVolumeNote: "Varejo ou atacado • Desconto progressivo acima de 5 caixas",
    active: true,
    sku: "VFS-DOCE-SORT-12",
    updatedAt: "2026-12-12T09:15:00Z",
  },
  {
    id: "prod_cocada_pote_20",
    slug: "cocada-artesanal-pote-balcao-20",
    name: "Cocada Artesanal — Pote de Balcão",
    description:
      "Ideal para padarias, lanchonetes e cafeterias que buscam doces tradicionais de alto giro.",
    category: "Doces Tradicionais",
    front: "b2b",
    presentation: "Pote expositor c/ 20 un.",
    price: 74.0,
    unitLabel: "pote",
    consultPrice: false,
    minVolumeNote: "Atacado B2B • Pronta entrega com NF-e",
    active: true,
    sku: "VFS-COC-BALC-20",
    updatedAt: "2026-12-12T11:00:00Z",
  },
  {
    id: "prod_display_pdv_24",
    slug: "display-pdv-castanhas-24-un",
    name: "Display para PDV — Castanhas 60g",
    description:
      "Display pronto para balcão de mercados, bares e adegas parceiras. Alta rotatividade e reposição programada.",
    category: "Displays para PDV",
    front: "b2b",
    presentation: "Display PDV c/ 24 pacotes",
    price: null,
    unitLabel: "display",
    consultPrice: true,
    minVolumeNote: "Consulte condição de parceria • Mínimo 3 displays",
    highlightTag: "Revenda B2B",
    active: true,
    sku: "VFS-DISP-PDV-24",
    updatedAt: "2026-12-13T16:30:00Z",
  },
];

const INITIAL_ORDERS: OrderRecord[] = [
  {
    id: "ord_vfs_1042",
    code: "#VFS-1042",
    userId: "user_demo_b2b",
    customerName: "Empório Litoral Sul",
    customerDocument: "12.345.678/0001-90",
    front: "b2b",
    items: [
      {
        productId: "prod_caju_w1_caixa_5kg",
        name: "Castanha de Caju W1 — Caixa Atacado",
        presentation: "Caixa 5kg (a vácuo)",
        unitPrice: 445.0,
        unitLabel: "caixa",
        quantity: 2,
        front: "b2b",
      },
      {
        productId: "prod_doces_sortidos_12",
        name: "Caixa Sortida de Doces Tradicionais",
        presentation: "Caixa c/ 12 unidades",
        unitPrice: 58.0,
        unitLabel: "caixa",
        quantity: 3,
        front: "both",
      },
    ],
    totalAmount: 1064.0,
    paymentMethod: "pix",
    efipayChargeId: "efi_pix_90421",
    nfeNumber: "NF-e 000.412.889",
    nfeAttachmentUrl: "/api/orders/ord_vfs_1042?nfe=pdf",
    internalChannelNotified: true,
    status: "SHIPPED",
    createdAt: "2026-12-10T11:20:00Z",
    shippedAt: "2026-12-11T15:00:00Z",
    deliveryConfirmDeadlineAt: "2026-12-18T15:00:00Z",
    deliveryDaysRemaining: 3,
  },
  {
    id: "ord_vfs_1038",
    code: "#VFS-1038",
    userId: "user_demo_b2c",
    customerName: "Mariana Costa",
    customerDocument: "321.654.987-00",
    front: "b2c",
    items: [
      {
        productId: "prod_caju_w1_250g",
        name: "Castanha de Caju W1 Torrada",
        presentation: "Pote 250g",
        unitPrice: 34.9,
        unitLabel: "pote",
        quantity: 2,
        front: "b2c",
      },
      {
        productId: "prod_caju_caramelizada_300g",
        name: "Castanha Caramelizada Artesanal",
        presentation: "Pote 300g",
        unitPrice: 32.5,
        unitLabel: "pote",
        quantity: 1,
        front: "b2c",
      },
    ],
    totalAmount: 102.3,
    paymentMethod: "credit_card",
    efipayChargeId: "efi_card_88310",
    nfeNumber: "NF-e 000.412.701",
    nfeAttachmentUrl: "/api/orders/ord_vfs_1038?nfe=pdf",
    internalChannelNotified: true,
    status: "DELIVERED_CONFIRMED",
    createdAt: "2026-12-03T14:10:00Z",
    shippedAt: "2026-12-04T10:00:00Z",
    deliveryNote: "Recebimento confirmado pelo cliente dentro do prazo de 7 dias.",
  },
];

const INITIAL_NOTIFICATIONS: NotificationRecord[] = [
  {
    id: "notif_1",
    userId: "user_demo_b2b",
    kind: "delivery_window_7d",
    title: "Confirme o recebimento do pedido #VFS-1042",
    message:
      "A VFS Castanhas confirmou o envio. Você tem até 7 dias corridos para confirmar o recebimento ou apontar divergência.",
    createdAtLabel: "Há 2 horas",
    read: false,
    href: "/pedidos",
  },
  {
    id: "notif_2",
    userId: "user_demo_b2b",
    kind: "nfe",
    title: "NF-e 000.412.889 emitida e enviada à operação",
    message:
      "Pagamento validado via EfiPay (Pix). A NF-e foi gerada e anexada na notificação do canal interno de preparo.",
    createdAtLabel: "Há 4 dias",
    read: true,
    href: "/pedidos",
  },
  {
    id: "notif_3",
    userId: "user_demo_b2c",
    kind: "payment",
    title: "Pagamento aprovado na EfiPay — #VFS-1038",
    message:
      "Seu pedido de varejo foi validado e entregue. Você pode refazer este pedido a qualquer momento sem perder itens do carrinho.",
    createdAtLabel: "Há 1 semana",
    read: false,
    href: "/pedidos",
  },
];

const INITIAL_COMMUNITY_POSTS: CommunityPostRecord[] = [
  {
    id: "post_1",
    slug: "nova-fornada-castanhas-itanhaem",
    title: "Nova fornada de castanhas W1 saindo hoje frente ao mar",
    excerpt:
      "Ajustamos o ponto de torra da semana aqui no Jardim Jamaica. Quem estiver por Itanhaém pode passar na fábrica e ainda curtir a adega parceira com sinuca ao lado.",
    body: "Nossa equipe iniciou a torra de segunda-feira cedo com castanhas W1 selecionadas. Quem passa pela R. José Plácido de Medeiros, 27 garante castanhas fresquinhas de frente para o mar.",
    category: "bastidores",
    authorName: "Equipe VFS",
    authorRole: "Fábrica Itanhaém",
    publishedAtLabel: "Hoje • 09:30",
    repliesCount: 12,
    published: true,
  },
  {
    id: "post_2",
    slug: "como-montar-display-pdv-adegas",
    title: "Guia rápido: onde posicionar displays de castanhas no PDV",
    excerpt:
      "Compartilhamos o que tem gerado maior giro para parceiros B2B em bares, mercados e adegas do litoral paulista.",
    body: "Posicionar o display de castanhas 60g próximo ao caixa ou junto à área de bebidas geladas aumenta a compra por impulso e facilita a reposição semanal.",
    category: "parceiros",
    authorName: "Atendimento B2B",
    authorRole: "Parcerias VFS",
    publishedAtLabel: "Ontem",
    repliesCount: 7,
    published: true,
  },
  {
    id: "post_3",
    slug: "duvidas-conservacao-castanhas-litoral",
    title: "Tira-dúvidas: como manter a crocância no clima litorâneo",
    excerpt:
      "Muitos clientes perguntam como conservar potes e caixas abertas perto da praia. Respondemos passo a passo aqui.",
    body: "Mantenha os potes sempre bem vedados em local fresco e seco. Para caixas de atacado, nossas embalagens a vácuo garantem crocância prolongada até o momento de abertura no PDV.",
    category: "tira-duvidas",
    authorName: "Qualidade VFS",
    authorRole: "Produção",
    publishedAtLabel: "Há 3 dias",
    repliesCount: 19,
    published: true,
  },
];

const globalForVfs = globalThis as unknown as {
  __vfsMemoryStore?: VfsMemoryStore;
};

export function getMemoryStore(): VfsMemoryStore {
  if (!globalForVfs.__vfsMemoryStore) {
    globalForVfs.__vfsMemoryStore = {
      products: [...INITIAL_PRODUCTS],
      orders: [...INITIAL_ORDERS],
      notifications: [...INITIAL_NOTIFICATIONS],
      communityPosts: [...INITIAL_COMMUNITY_POSTS],
      chatbotProfiles: new Map(),
    };
  }
  return globalForVfs.__vfsMemoryStore;
}
