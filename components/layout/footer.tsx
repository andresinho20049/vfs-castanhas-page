import Link from "next/link";
import { cn } from "@/lib/cn";
import { VFS_BRAND } from "@/lib/brand";
import { ClockIcon, MapPinIcon, WhatsAppIcon } from "@/components/ui/icons";

export interface FooterProps {
  copyrightYear?: number;
  className?: string;
}

export function Footer({ copyrightYear = 2026, className }: FooterProps) {
  return (
    <footer
      className={cn(
        "mt-auto border-t border-sand-border bg-surface-alt text-ink",
        className
      )}
    >
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-4">
          {/* Marca & Propósito */}
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <span
                aria-hidden="true"
                className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-vfs-md)] bg-brand text-ink-inverse font-display text-lg font-bold"
              >
                VFS
              </span>
              <div>
                <p className="font-display text-lg font-semibold text-ink">
                  {VFS_BRAND.name}
                </p>
                <p className="text-xs text-ink-muted">
                  Tradição artesanal • Itanhaém - SP
                </p>
              </div>
            </div>
            <p className="text-sm leading-relaxed text-ink-secondary">
              Castanhas selecionadas, doces tradicionais e displays para PDV no
              varejo (B2C) e atacado (B2B). Um espaço autêntico de comunidade e
              abastecimento contínuo.
            </p>
          </div>

          {/* Localização Presencial em Itanhaém */}
          <div className="space-y-3">
            <h2 className="font-display text-base font-semibold text-ink">
              Visite nossa fábrica em Itanhaém
            </h2>
            <div className="flex items-start gap-2.5 text-sm text-ink-secondary">
              <MapPinIcon className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
              <div>
                <p>{VFS_BRAND.location.street}</p>
                <p>
                  {VFS_BRAND.location.neighborhood}, {VFS_BRAND.location.cityState}
                </p>
                <p className="font-mono text-xs text-ink-muted">
                  CEP {VFS_BRAND.location.zipCode}
                </p>
              </div>
            </div>
            <p className="rounded-[var(--radius-vfs-sm)] border border-coastal-border bg-coastal-soft/70 px-3 py-2 text-xs font-medium text-coastal">
              {VFS_BRAND.location.highlight}.
            </p>
            <a
              href={VFS_BRAND.location.mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex text-xs font-semibold text-brand underline decoration-brand-border underline-offset-4 hover:text-brand-hover"
            >
              Ver como chegar no mapa →
            </a>
          </div>

          {/* Horários & Navegação Secundária */}
          <div className="space-y-4">
            <div className="space-y-2">
              <h2 className="font-display text-base font-semibold text-ink">
                Horário de funcionamento
              </h2>
              <ul className="space-y-1.5 text-sm text-ink-secondary">
                {VFS_BRAND.location.hours.map((item) => (
                  <li key={item.days} className="flex items-center gap-2">
                    <ClockIcon className="h-3.5 w-3.5 text-ink-muted" />
                    <span className="font-medium text-ink">{item.days}:</span>
                    <span>{item.time}</span>
                  </li>
                ))}
              </ul>
            </div>

            <nav aria-label="Navegação secundária" className="pt-1">
              <ul className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
                <li>
                  <Link
                    href="/catalogo"
                    className="text-ink-secondary hover:text-brand"
                  >
                    Catálogo B2C/B2B
                  </Link>
                </li>
                <li>
                  <Link
                    href="/sobre"
                    className="text-ink-secondary hover:text-coastal"
                  >
                    Sobre Nós
                  </Link>
                </li>
                <li>
                  <Link
                    href="/carrinho"
                    className="text-ink-secondary hover:text-brand"
                  >
                    Carrinho
                  </Link>
                </li>
                <li>
                  <Link
                    href="/pedidos"
                    className="text-ink-secondary hover:text-brand"
                  >
                    Meus Pedidos
                  </Link>
                </li>
                <li>
                  <Link
                    href="/notificacoes"
                    className="text-ink-secondary hover:text-brand"
                  >
                    Notificações
                  </Link>
                </li>
                <li>
                  <Link
                    href="/console"
                    className="text-ink-secondary hover:text-coastal"
                  >
                    Console Admin
                  </Link>
                </li>
              </ul>
            </nav>
          </div>

          {/* Atendimento: Chatbot prioritário + WhatsApp obrigatório para casos específicos */}
          <div className="space-y-3">
            <h2 className="font-display text-base font-semibold text-ink">
              Atendimento e contato direto
            </h2>
            <p className="text-sm leading-relaxed text-ink-secondary">
              No portal, nosso assistente de vendas faz a triagem rápida e monta
              seu pedido. Para situações específicas ou suporte direto com a
              equipe:
            </p>
            <a
              href={VFS_BRAND.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex w-full items-center justify-center gap-2 rounded-[var(--radius-vfs-md)] border border-status-success-border bg-status-success-soft px-4 py-2.5 text-sm font-semibold text-status-success transition-colors hover:bg-status-success hover:text-ink-inverse"
            >
              <WhatsAppIcon className="h-4.5 w-4.5" />
              <span>WhatsApp {VFS_BRAND.phoneDisplay}</span>
            </a>
            <p className="text-xs text-ink-muted">
              Pagamentos via EfiPay (Cartão, Pix e Boleto) • NF-e e dupla
              validação de entrega em até 7 dias.
            </p>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-2 border-t border-sand-border pt-6 text-xs text-ink-muted sm:flex-row">
          <p>© {copyrightYear} {VFS_BRAND.name}. Todos os direitos reservados.</p>
          <p>Jardim Jamaica • Itanhaém - SP</p>
        </div>
      </div>
    </footer>
  );
}
