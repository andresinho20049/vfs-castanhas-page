import { VFS_BRAND } from "@/lib/brand";
import type { OrderRecord } from "@/lib/types";
import {
  buildS3Key,
  resolveFileAccessUrl,
  uploadBufferToS3,
  VFS_S3_FOLDERS,
} from "@/lib/aws/s3-storage";

export interface IssuedNfeResult {
  nfeNumber: string;
  nfeS3Key: string;
  nfeAttachmentUrl: string;
  uploadedToS3: boolean;
}

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Gera documento XML da NF-e do pedido e envia para o bucket Amazon S3 único
 * na pasta `pedidos/nfe/<orderId>/...`.
 */
export async function generateAndStoreNfeInS3(
  order: OrderRecord
): Promise<IssuedNfeResult> {
  const nfeNumber =
    order.nfeNumber ?? `NF-e 000.413.${Date.now().toString().slice(-3)}`;
  const numericNfe = nfeNumber.replace(/[^0-9]/g, "") || Date.now().toString();
  const filename = `nfe-${numericNfe}.xml`;

  const itemsXml = order.items
    .map(
      (item, index) => `    <det nItem="${index + 1}">
      <prod>
        <cProd>${escapeXml(item.productId)}</cProd>
        <xProd>${escapeXml(item.name)} (${escapeXml(item.presentation)})</xProd>
        <qCom>${item.quantity}</qCom>
        <vUnCom>${item.unitPrice.toFixed(2)}</vUnCom>
        <vProd>${(item.unitPrice * item.quantity).toFixed(2)}</vProd>
      </prod>
    </det>`
    )
    .join("\n");

  const xmlBody = `<?xml version="1.0" encoding="UTF-8"?>
<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00">
  <NFe>
    <infNFe>
      <ide>
        <nNF>${escapeXml(numericNfe)}</nNF>
        <dhEmi>${new Date().toISOString()}</dhEmi>
        <xPed>${escapeXml(order.code)}</xPed>
      </ide>
      <emit>
        <xNome>${escapeXml(VFS_BRAND.name)}</xNome>
        <enderEmit>${escapeXml(VFS_BRAND.location.fullAddress)}</enderEmit>
      </emit>
      <dest>
        <xNome>${escapeXml(order.customerName)}</xNome>
        <doc>${escapeXml(order.customerDocument)}</doc>
      </dest>
${itemsXml}
      <total>
        <vNF>${order.totalAmount.toFixed(2)}</vNF>
        <efipayChargeId>${escapeXml(order.efipayChargeId)}</efipayChargeId>
      </total>
    </infNFe>
  </NFe>
</nfeProc>
`;

  try {
    const uploaded = await uploadBufferToS3({
      folder: VFS_S3_FOLDERS.pedidosNfe,
      subfolder: order.id,
      filename,
      contentType: "application/xml",
      body: Buffer.from(xmlBody, "utf-8"),
    });
    return {
      nfeNumber,
      nfeS3Key: uploaded.key,
      nfeAttachmentUrl: uploaded.fileUrl,
      uploadedToS3: true,
    };
  } catch (err) {
    // Permite testes/dev sem bucket provisionado registrando a chave padronizada
    const fallbackKey = buildS3Key({
      folder: VFS_S3_FOLDERS.pedidosNfe,
      subfolder: order.id,
      filename,
    });
    console.warn(
      "[VFS NF-e] Não foi possível gravar XML no S3 agora; registrando chave padronizada:",
      err instanceof Error ? err.message : err
    );
    return {
      nfeNumber,
      nfeS3Key: fallbackKey,
      nfeAttachmentUrl: resolveFileAccessUrl(fallbackKey),
      uploadedToS3: false,
    };
  }
}
