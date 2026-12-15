import { createHmac, timingSafeEqual } from "node:crypto";
import type { OrderItem, OrderPaymentDetails, PaymentMethod } from "@/lib/types";
import { VFS_ENV } from "@/lib/services/env";

export class EfipayError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(code: string, message: string, statusCode = 502) {
    super(message);
    this.name = "EfipayError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

export interface CreateEfipayChargeInput {
  orderId: string;
  orderCode: string;
  customerName: string;
  customerDocument: string;
  customerEmail?: string;
  paymentMethod: PaymentMethod;
  totalAmount: number;
  items: OrderItem[];
  paymentToken?: string;
  cardLast4?: string;
}

export interface CreateEfipayChargeResult {
  chargeId: string;
  initialStatus: "AWAITING_PAYMENT" | "PAYMENT_VALIDATED";
  paymentDetails: OrderPaymentDetails;
}

function getChargesBaseUrl(): string {
  return VFS_ENV.efipay.sandbox
    ? "https://cobrancas-h.api.efipay.com.br"
    : "https://cobrancas.api.efipay.com.br";
}

function getPixBaseUrl(): string {
  return VFS_ENV.efipay.sandbox
    ? "https://pix-h.api.efipay.com.br"
    : "https://pix.api.efipay.com.br";
}

async function fetchChargesAccessToken(): Promise<string> {
  const credentials = Buffer.from(
    `${VFS_ENV.efipay.clientId}:${VFS_ENV.efipay.clientSecret}`,
    "utf-8"
  ).toString("base64");

  const res = await fetch(`${getChargesBaseUrl()}/v1/authorize`, {
    method: "POST",
    headers: {
      authorization: `Basic ${credentials}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ grant_type: "client_credentials" }),
  });

  if (!res.ok) {
    throw new EfipayError(
      "EFIPAY_AUTH_FAILED",
      `Falha ao autenticar na API EfiPay Cobranças (HTTP ${res.status}).`,
      502
    );
  }

  const data = (await res.json()) as { access_token?: string };
  if (!data.access_token) {
    throw new EfipayError(
      "EFIPAY_TOKEN_MISSING",
      "Token OAuth2 não retornado pela EfiPay.",
      502
    );
  }
  return data.access_token;
}

function cleanDocument(doc: string): string {
  return doc.replace(/\D/g, "");
}

/**
 * Cria cobrança na API EfiPay (`https://dev.efipay.com.br/`) para:
 * - **Pix** (API Pix `/v2/cob` — requer mTLS + `EFIPAY_PIX_KEY`)
 * - **Cartão de Crédito** (API Cobranças `/v1/charge/one-step`)
 * - **Boleto** (API Cobranças `/v1/charge/one-step` com `banking_billet`)
 */
export async function createEfipayCharge(
  input: CreateEfipayChargeInput
): Promise<CreateEfipayChargeResult> {
  const hasCredentials = Boolean(
    VFS_ENV.efipay.clientId && VFS_ENV.efipay.clientSecret
  );

  if (!hasCredentials) {
    if (!VFS_ENV.allowLocalFallback) {
      throw new EfipayError(
        "EFIPAY_NOT_CONFIGURED",
        "Credenciais EFIPAY_CLIENT_ID / EFIPAY_CLIENT_SECRET não configuradas.",
        503
      );
    }

    const suffix = Date.now().toString().slice(-6);
    if (input.paymentMethod === "pix") {
      return {
        chargeId: `efi_pix_${suffix}`,
        initialStatus: "AWAITING_PAYMENT",
        paymentDetails: {
          pixCopyPaste: `00020126580014br.gov.bcb.pix0136vfs-castanhas-${suffix}5204000053039865406${input.totalAmount.toFixed(2)}5802BR5913VFS CASTANHAS6009ITANHAEM6304ABCD`,
          expiresAt: new Date(Date.now() + 3600 * 1000).toISOString(),
          provider: "efipay_sandbox_fallback",
        },
      };
    }

    if (input.paymentMethod === "boleto") {
      return {
        chargeId: `efi_bol_${suffix}`,
        initialStatus: "AWAITING_PAYMENT",
        paymentDetails: {
          boletoBarcode: `36490.00009 00000.123456 00000.${suffix} 1 999900000${Math.round(input.totalAmount * 100)}`,
          boletoPdfUrl: `https://dev.efipay.com.br/sandbox/boleto/${suffix}.pdf`,
          expiresAt: new Date(Date.now() + 3 * 24 * 3600 * 1000).toISOString(),
          provider: "efipay_sandbox_fallback",
        },
      };
    }

    return {
      chargeId: `efi_card_${suffix}`,
      initialStatus: "PAYMENT_VALIDATED",
      paymentDetails: {
        cardLast4: input.cardLast4 || "4242",
        provider: "efipay_sandbox_fallback",
      },
    };
  }

  const digits = cleanDocument(input.customerDocument);
  const isCnpj = digits.length === 14;

  if (input.paymentMethod === "pix") {
    const credentials = Buffer.from(
      `${VFS_ENV.efipay.clientId}:${VFS_ENV.efipay.clientSecret}`,
      "utf-8"
    ).toString("base64");

    const tokenRes = await fetch(`${getPixBaseUrl()}/oauth/token`, {
      method: "POST",
      headers: {
        authorization: `Basic ${credentials}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ grant_type: "client_credentials" }),
    });

    if (!tokenRes.ok) {
      throw new EfipayError(
        "EFIPAY_PIX_AUTH_FAILED",
        `Falha ao autenticar na API Pix EfiPay (HTTP ${tokenRes.status}). Verifique certificado mTLS e credenciais.`,
        502
      );
    }

    const tokenData = (await tokenRes.json()) as { access_token: string };
    const cobRes = await fetch(`${getPixBaseUrl()}/v2/cob`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${tokenData.access_token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        calendario: { expiracao: 3600 },
        devedor: isCnpj
          ? { cnpj: digits, nome: input.customerName }
          : { cpf: digits.padEnd(11, "0").slice(0, 11), nome: input.customerName },
        valor: { original: input.totalAmount.toFixed(2) },
        chave: VFS_ENV.efipay.pixKey,
        solicitacaoPagador: `Pedido ${input.orderCode} - VFS Castanhas`,
      }),
    });

    if (!cobRes.ok) {
      throw new EfipayError(
        "EFIPAY_PIX_COB_FAILED",
        `Erro ao gerar cobrança Pix na EfiPay (HTTP ${cobRes.status}).`,
        502
      );
    }

    const cob = (await cobRes.json()) as {
      txid: string;
      pixCopiaECola?: string;
    };

    return {
      chargeId: cob.txid,
      initialStatus: "AWAITING_PAYMENT",
      paymentDetails: {
        pixCopyPaste: cob.pixCopiaECola,
        expiresAt: new Date(Date.now() + 3600 * 1000).toISOString(),
        provider: "efipay_live",
      },
    };
  }

  // Cartão de Crédito ou Boleto (API Cobranças EfiPay `/v1/charge/one-step`)
  const accessToken = await fetchChargesAccessToken();
  const customer = isCnpj
    ? {
        juridical_person: {
          corporate_name: input.customerName,
          cnpj: digits,
        },
        email: input.customerEmail ?? "pedidos@vfscastanhas.com.br",
      }
    : {
        name: input.customerName,
        cpf: digits.padEnd(11, "0").slice(0, 11),
        email: input.customerEmail ?? "pedidos@vfscastanhas.com.br",
      };

  const expireDate = new Date(Date.now() + 3 * 24 * 3600 * 1000)
    .toISOString()
    .slice(0, 10);

  const paymentBody =
    input.paymentMethod === "boleto"
      ? {
          banking_billet: {
            expire_at: expireDate,
            customer,
          },
        }
      : {
          credit_card: {
            installments: 1,
            payment_token: input.paymentToken ?? "",
            customer,
          },
        };

  const chargeRes = await fetch(`${getChargesBaseUrl()}/v1/charge/one-step`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${accessToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      items: input.items.map((item) => ({
        name: `${item.name} (${item.presentation})`,
        value: Math.round(item.unitPrice * 100),
        amount: item.quantity,
      })),
      metadata: {
        custom_id: input.orderId,
      },
      payment: paymentBody,
    }),
  });

  if (!chargeRes.ok) {
    throw new EfipayError(
      "EFIPAY_CHARGE_FAILED",
      `Erro ao criar cobrança ${input.paymentMethod} na EfiPay (HTTP ${chargeRes.status}).`,
      502
    );
  }

  const chargeJson = (await chargeRes.json()) as {
    data?: {
      charge_id?: number;
      status?: string;
      barcode?: string;
      pdf?: { charge?: string };
    };
  };

  const chargeId = String(chargeJson.data?.charge_id ?? `efi_${Date.now()}`);
  const paid = chargeJson.data?.status === "paid";

  return {
    chargeId,
    initialStatus: paid ? "PAYMENT_VALIDATED" : "AWAITING_PAYMENT",
    paymentDetails: {
      boletoBarcode: chargeJson.data?.barcode,
      boletoPdfUrl: chargeJson.data?.pdf?.charge,
      cardLast4: input.cardLast4,
      expiresAt: input.paymentMethod === "boleto" ? expireDate : undefined,
      provider: "efipay_live",
    },
  };
}

export function verifyEfipayWebhookSignature(
  rawBody: string,
  signatureHeader: string | null
): boolean {
  if (!VFS_ENV.efipay.webhookSecret) {
    return VFS_ENV.allowLocalFallback;
  }
  if (!signatureHeader) return false;

  // Aceita igualdade direta ou assinatura HMAC-SHA256 hex
  const expectedHmac = createHmac("sha256", VFS_ENV.efipay.webhookSecret)
    .update(rawBody)
    .digest("hex");

  const sigBuf = Buffer.from(signatureHeader);
  const directBuf = Buffer.from(VFS_ENV.efipay.webhookSecret);
  const hmacBuf = Buffer.from(expectedHmac);

  if (sigBuf.length === directBuf.length && timingSafeEqual(sigBuf, directBuf)) {
    return true;
  }
  if (sigBuf.length === hmacBuf.length && timingSafeEqual(sigBuf, hmacBuf)) {
    return true;
  }
  return false;
}
