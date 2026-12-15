"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { VFS_BRAND } from "@/lib/brand";
import type { CatalogProduct, CommunityPostRecord } from "@/lib/types";
import { useVfs } from "@/components/providers/vfs-provider";
import {
  Button,
  CommunityCard,
  CommunityCardSkeleton,
  FrontBadge,
  FrontModeSelector,
  ProductCard,
  ProductCardSkeleton,
  StatusBadge,
} from "@/components";
import {
  ArrowRightIcon,
  ClockIcon,
  MapPinIcon,
  MessageCircleIcon,
} from "@/components/ui/icons";

export function HomeContent() {
  const {
    activeFront,
    setActiveFront,
    addToCart,
    openChatWithPrompt,
    setChatOpen,
  } = useVfs();
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [posts, setPosts] = useState<CommunityPostRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [prodRes, postRes] = await Promise.all([
          fetch("/api/products", { cache: "no-store" }),
          fetch("/api/community", { cache: "no-store" }),
        ]);
        if (cancelled) return;
        const prodData = (await prodRes.json()) as {
          products?: CatalogProduct[];
        };
        const postData = (await postRes.json()) as {
          posts?: CommunityPostRecord[];
        };
        setProducts(prodData.products ?? []);
        setPosts(postData.posts ?? []);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const featuredProducts = products
    .filter((p) => p.front === "both" || p.front === activeFront)
    .slice(0, 3);

  return (
    <div className="flex flex-col gap-14 pb-6">
      {/* Hero: Identidade autêntica + Frentes B2C e B2B */}
      <section className="relative overflow-hidden rounded-[var(--radius-vfs-xl)] border border-sand-border bg-surface p-7 shadow-vfs-card sm:p-10 animate-vfs-fade-up">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <FrontBadge front={activeFront} />
              <StatusBadge status="info" pulse>
                Itanhaém - SP • Frente para o mar
              </StatusBadge>
            </div>
            <h1 className="font-display text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
              Castanhas selecionadas, doces artesanais e comunidade direto da
              nossa fábrica no litoral.
            </h1>
            <p className="text-base leading-relaxed text-ink-secondary">
              {activeFront === "b2c"
                ? "Compra simples no varejo (unidade, potes e caixas) com a autenticidade de quem torra e embala no Jardim Jamaica, frente para o mar."
                : "Parcerias B2B com abastecimento contínuo, displays para PDV, pagamento EfiPay (Pix, Cartão e Boleto), NF-e automática e dupla validação de entrega em até 7 dias."}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button
                variant={activeFront === "b2b" ? "coastal" : "primary"}
                size="lg"
                leftIcon={<MessageCircleIcon className="h-4.5 w-4.5" />}
                onClick={() => setChatOpen(true)}
              >
                Falar com o Cajuzinho (Vendas)
              </Button>
              <Link
                href="/catalogo"
                className="inline-flex h-12 items-center gap-2 rounded-[var(--radius-vfs-md)] border border-sand-border-strong bg-surface-alt px-5 text-sm font-semibold text-ink transition-colors hover:bg-surface-warm"
              >
                <span>Explorar catálogo</span>
                <ArrowRightIcon className="h-4 w-4 text-brand" />
              </Link>
            </div>
          </div>

          <div className="flex flex-col items-start gap-2 rounded-[var(--radius-vfs-lg)] border border-sand-border bg-surface-alt/70 p-4 lg:items-end">
            <span className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
              Alternar frente comercial
            </span>
            <FrontModeSelector value={activeFront} onChange={setActiveFront} />
          </div>
        </div>
      </section>

      {/* Destaques do Catálogo */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-semibold text-ink">
              {activeFront === "b2c"
                ? "Destaques de Varejo (B2C)"
                : "Destaques de Atacado & PDV (B2B)"}
            </h2>
            <p className="text-sm text-ink-secondary">
              Adicione ao carrinho ou peça ao Cajuzinho para montar seu pedido
              sem apagar itens manuais.
            </p>
          </div>
          <Link
            href="/catalogo"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:text-brand-hover"
          >
            <span>Ver catálogo completo</span>
            <ArrowRightIcon className="h-4 w-4" />
          </Link>
        </div>

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {loading ? (
            <>
              <ProductCardSkeleton />
              <ProductCardSkeleton />
              <ProductCardSkeleton />
            </>
          ) : (
            featuredProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                onAddToCart={(p) =>
                  addToCart({
                    productId: p.id,
                    name: p.name,
                    presentation: p.presentation,
                    unitPrice: p.price ?? null,
                    unitLabel: p.unitLabel ?? "unidade",
                    source: "manual",
                    front: p.front,
                  })
                }
                onConsultPrice={(p) =>
                  openChatWithPrompt(
                    `Quero consultar preço de atacado B2B para ${p.name} (${p.presentation}).`
                  )
                }
              />
            ))
          )}
        </div>
      </section>

      {/* Espaço de Comunidade */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-semibold text-ink">
              Comunidade VFS Castanhas
            </h2>
            <p className="text-sm text-ink-secondary">
              Postagens da equipe, novidades da fábrica, tira-dúvidas e dicas
              para clientes e parceiros.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              openChatWithPrompt(
                "Tenho uma dúvida sobre conservação e pedidos na VFS Castanhas."
              )
            }
          >
            Tirar dúvida com a equipe
          </Button>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          {loading ? (
            <>
              <CommunityCardSkeleton />
              <CommunityCardSkeleton />
              <CommunityCardSkeleton />
            </>
          ) : (
            posts.slice(0, 3).map((post) => (
              <CommunityCard key={post.id} post={post} />
            ))
          )}
        </div>
      </section>

      {/* Localização e Apoio Presencial em Itanhaém */}
      <section className="grid gap-6 rounded-[var(--radius-vfs-xl)] border border-coastal-border bg-coastal-soft/55 p-7 lg:grid-cols-12 lg:items-center sm:p-9">
        <div className="space-y-4 lg:col-span-7">
          <StatusBadge status="info">
            Experiência presencial • Itanhaém - SP
          </StatusBadge>
          <h2 className="font-display text-2xl font-semibold text-ink sm:text-3xl">
            Venha conhecer nossa fábrica frente ao mar no Jardim Jamaica
          </h2>
          <p className="text-sm leading-relaxed text-ink-secondary sm:text-base">
            Buscando lugares autênticos em Itanhaém ou apoio local para seu
            estabelecimento? Nosso espaço fica{" "}
            <strong className="text-ink">
              de frente para o mar, ao lado de uma adega parceira com sinuca
            </strong>
            . Passe para experimentar castanhas recém-torradas, retirar pedidos
            ou conversar sobre parceria B2B.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <a
              href={VFS_BRAND.location.mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 items-center gap-2 rounded-[var(--radius-vfs-md)] bg-coastal px-4 text-sm font-semibold text-ink-inverse transition-colors hover:bg-coastal-hover"
            >
              <MapPinIcon className="h-4 w-4" />
              <span>Abrir rotas no Google Maps</span>
            </a>
            <Button
              variant="outline"
              size="md"
              onClick={() =>
                openChatWithPrompt("Como chegar na loja da VFS em Itanhaém?")
              }
            >
              Pedir orientação ao Cajuzinho
            </Button>
          </div>
        </div>

        <div className="space-y-3 rounded-[var(--radius-vfs-lg)] border border-sand-border bg-surface p-5 shadow-vfs-card lg:col-span-5">
          <div className="flex items-start gap-2.5 text-sm">
            <MapPinIcon className="mt-0.5 h-4.5 w-4.5 shrink-0 text-brand" />
            <div>
              <p className="font-semibold text-ink">
                {VFS_BRAND.location.street}
              </p>
              <p className="text-ink-secondary">
                {VFS_BRAND.location.neighborhood} —{" "}
                {VFS_BRAND.location.cityState}
              </p>
              <p className="font-mono text-xs text-ink-muted">
                CEP {VFS_BRAND.location.zipCode}
              </p>
            </div>
          </div>

          <div className="border-t border-sand-border pt-3">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">
              Funcionamento
            </p>
            <ul className="space-y-1.5 text-sm text-ink-secondary">
              {VFS_BRAND.location.hours.map((h) => (
                <li key={h.days} className="flex items-center gap-2">
                  <ClockIcon className="h-3.5 w-3.5 text-coastal" />
                  <span className="font-medium text-ink">{h.days}:</span>
                  <span>{h.time}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}
