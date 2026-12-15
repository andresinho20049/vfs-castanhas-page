import Link from "next/link";
import { VFS_BRAND } from "@/lib/brand";
import { FrontBadge, StatusBadge } from "@/components/ui/front-mode";
import {
  CheckCircleIcon,
  ClockIcon,
  MapPinIcon,
  PackageIcon,
} from "@/components/ui/icons";

export const metadata = {
  title: "Sobre Nós",
  description:
    "História da VFS Castanhas, compromisso de qualidade no varejo e atacado B2B, comunidade e fábrica frente ao mar em Itanhaém - SP.",
};

export default function SobrePage() {
  return (
    <div className="flex flex-col gap-10 pb-8">
      {/* Abertura */}
      <section className="rounded-[var(--radius-vfs-xl)] border border-sand-border bg-surface p-7 shadow-vfs-card sm:p-10">
        <div className="max-w-3xl space-y-4">
          <div className="flex flex-wrap gap-2">
            <FrontBadge front="both" />
            <StatusBadge status="success">Produção artesanal • Itanhaém</StatusBadge>
          </div>
          <h1 className="font-display text-3xl font-semibold text-ink sm:text-4xl">
            Nossa história nasce do cuidado com cada castanha e da proximidade
            com quem consome e revende.
          </h1>
          <p className="text-base leading-relaxed text-ink-secondary">
            A <strong>VFS Castanhas</strong> não nasceu para ser um e-commerce
            impessoal. Somos uma fábrica e ponto de encontro no litoral paulista
            que une torra selecionada, doces tradicionais e um relacionamento
            transparente tanto com famílias no varejo (B2C) quanto com lojistas,
            bares, mercados e adegas parceiras no atacado (B2B).
          </p>
        </div>
      </section>

      {/* Pilares: Qualidade B2B + Comunidade */}
      <section className="grid gap-6 md:grid-cols-2">
        <article className="space-y-3 rounded-[var(--radius-vfs-lg)] border border-coastal-border bg-surface p-6 shadow-vfs-card">
          <div className="flex items-center gap-2 text-coastal">
            <PackageIcon className="h-5 w-5" />
            <h2 className="font-display text-xl font-semibold text-ink">
              Compromisso de abastecimento B2B
            </h2>
          </div>
          <p className="text-sm leading-relaxed text-ink-secondary">
            Para parceiros comerciais, previsibilidade vale tanto quanto sabor.
            Operamos com padronização de lote, displays prontos para PDV,
            emissão de NF-e após confirmação via EfiPay e acompanhamento
            transparente até a entrega.
          </p>
          <ul className="space-y-2 pt-1 text-sm text-ink-secondary">
            <li className="flex items-start gap-2">
              <CheckCircleIcon className="mt-0.5 h-4 w-4 shrink-0 text-status-success" />
              <span>Castanhas selecionadas, doces tradicionais e displays PDV.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircleIcon className="mt-0.5 h-4 w-4 shrink-0 text-status-success" />
              <span>
                Dupla validação de entrega: após nosso envio, você tem até 7
                dias para confirmar recebimento ou apontar divergência.
              </span>
            </li>
          </ul>
        </article>

        <article className="space-y-3 rounded-[var(--radius-vfs-lg)] border border-brand-border bg-surface p-6 shadow-vfs-card">
          <h2 className="font-display text-xl font-semibold text-ink">
            Espaço vivo de comunidade
          </h2>
          <p className="text-sm leading-relaxed text-ink-secondary">
            Nossa equipe compartilha novidades de fornadas, bastidores da
            fábrica, dicas de conservação no clima praiano e recomendações de
            exposição no PDV. Clientes e parceiros tiram dúvidas diretamente no
            portal ou com o assistente Cajuzinho.
          </p>
          <div className="pt-2">
            <Link
              href="/catalogo"
              className="inline-flex h-10 items-center rounded-[var(--radius-vfs-md)] bg-brand px-4 text-sm font-semibold text-ink-inverse hover:bg-brand-hover"
            >
              Conhecer nosso catálogo
            </Link>
          </div>
        </article>
      </section>

      {/* Experiência Presencial em Itanhaém */}
      <section className="grid gap-6 rounded-[var(--radius-vfs-xl)] border border-sand-border bg-surface-alt p-7 lg:grid-cols-12 lg:items-center sm:p-9">
        <div className="space-y-3 lg:col-span-7">
          <StatusBadge status="info">Visite-nos em Itanhaém - SP</StatusBadge>
          <h2 className="font-display text-2xl font-semibold text-ink">
            Frente para o mar, ao lado de uma adega parceira com sinuca
          </h2>
          <p className="text-sm leading-relaxed text-ink-secondary">
            Quem passa pelo Jardim Jamaica encontra nossa fábrica de portas
            abertas de frente para o mar — com a facilidade de aproveitar a{" "}
            <strong className="text-ink">adega parceira com sinuca</strong>{" "}
            exatamente ao lado. Um ponto acolhedor para moradores, turistas e
            lojistas da região.
          </p>
          <a
            href={VFS_BRAND.location.mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-10 items-center gap-2 rounded-[var(--radius-vfs-md)] bg-coastal px-4 text-sm font-semibold text-ink-inverse hover:bg-coastal-hover"
          >
            <MapPinIcon className="h-4 w-4" />
            <span>Ver rotas para Itanhaém</span>
          </a>
        </div>

        <div className="space-y-3 rounded-[var(--radius-vfs-lg)] border border-sand-border bg-surface p-5 lg:col-span-5">
          <p className="text-sm font-semibold text-ink">
            {VFS_BRAND.location.fullAddress}
          </p>
          <ul className="space-y-1.5 text-sm text-ink-secondary">
            {VFS_BRAND.location.hours.map((h) => (
              <li key={h.days} className="flex items-center gap-2">
                <ClockIcon className="h-3.5 w-3.5 text-brand" />
                <span className="font-medium text-ink">{h.days}:</span>
                <span>{h.time}</span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-ink-muted">
            Telefone / WhatsApp (no rodapé para casos específicos):{" "}
            <span className="font-semibold text-ink">
              {VFS_BRAND.phoneDisplay}
            </span>
          </p>
        </div>
      </section>
    </div>
  );
}
