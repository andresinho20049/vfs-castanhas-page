import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { getS3Client } from "@/lib/aws/clients";
import { VFS_ENV } from "@/lib/services/env";

/**
 * Pastas padronizadas dentro do ÚNICO bucket S3 da VFS Castanhas (`VFS_S3_BUCKET`).
 */
export const VFS_S3_FOLDERS = {
  produtosImagens: "produtos/imagens",
  pedidosNfe: "pedidos/nfe",
  comunidadeMidia: "comunidade/midia",
  documentos: "documentos",
} as const;

export type VfsS3Folder = (typeof VFS_S3_FOLDERS)[keyof typeof VFS_S3_FOLDERS];

const ALLOWED_FOLDERS = new Set<string>(Object.values(VFS_S3_FOLDERS));

const IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
]);

const DOCUMENT_MIME_TYPES = new Set([
  "application/pdf",
  "application/xml",
  "text/xml",
  ...IMAGE_MIME_TYPES,
]);

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024; // 10 MB

export class VfsStorageError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(code: string, message: string, statusCode = 400) {
    super(message);
    this.name = "VfsStorageError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

export function getSingleS3BucketName(): string {
  return VFS_ENV.s3.bucket;
}

export function isValidS3Folder(value: string): value is VfsS3Folder {
  return ALLOWED_FOLDERS.has(value);
}

export function isSensitiveS3Key(key: string): boolean {
  return (
    key.startsWith(`${VFS_S3_FOLDERS.pedidosNfe}/`) ||
    key.startsWith(`${VFS_S3_FOLDERS.documentos}/`)
  );
}

export function isAllowedS3Key(key: string): boolean {
  if (!key || key.includes("..") || key.startsWith("/")) return false;
  return Array.from(ALLOWED_FOLDERS).some((prefix) =>
    key.startsWith(`${prefix}/`)
  );
}

function sanitizeSegment(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/-\./g, ".")
    .replace(/^-|-$/g, "");
}

/**
 * Gera chave organizada por pasta e sub-pasta dentro do bucket S3 único.
 * Exemplos:
 * - `produtos/imagens/prod_123/1734250000-castanha-w1.webp`
 * - `pedidos/nfe/ord_vfs_1042/1734250000-nfe-000412889.pdf`
 * - `comunidade/midia/post_1/1734250000-fornada.jpg`
 */
export function buildS3Key(params: {
  folder: VfsS3Folder;
  subfolder?: string;
  filename: string;
  timestamp?: number;
}): string {
  const safeName = sanitizeSegment(params.filename) || "arquivo";
  const ts = params.timestamp ?? Date.now();
  const safeSub = params.subfolder
    ? params.subfolder
        .split("/")
        .map(sanitizeSegment)
        .filter(Boolean)
        .join("/")
    : "";

  return safeSub
    ? `${params.folder}/${safeSub}/${ts}-${safeName}`
    : `${params.folder}/${ts}-${safeName}`;
}

export function validateUploadFile(params: {
  folder: VfsS3Folder;
  contentType: string;
  sizeBytes?: number;
}) {
  const isImageOnly = params.folder === VFS_S3_FOLDERS.produtosImagens;
  const allowedMimes = isImageOnly ? IMAGE_MIME_TYPES : DOCUMENT_MIME_TYPES;
  const maxBytes = isImageOnly ? MAX_IMAGE_BYTES : MAX_DOCUMENT_BYTES;

  if (!allowedMimes.has(params.contentType)) {
    throw new VfsStorageError(
      "INVALID_CONTENT_TYPE",
      isImageOnly
        ? "Formato inválido para imagem de produto. Use JPG, PNG, WEBP ou AVIF."
        : "Formato de arquivo não permitido para esta pasta.",
      400
    );
  }

  if (typeof params.sizeBytes === "number" && params.sizeBytes > maxBytes) {
    const limitMb = Math.round(maxBytes / (1024 * 1024));
    throw new VfsStorageError(
      "FILE_TOO_LARGE",
      `Arquivo excede o limite de ${limitMb} MB.`,
      400
    );
  }
}

export function resolveFileAccessUrl(key: string): string {
  if (VFS_ENV.s3.publicBaseUrl && !isSensitiveS3Key(key)) {
    const base = VFS_ENV.s3.publicBaseUrl.replace(/\/$/, "");
    return `${base}/${key}`;
  }
  return `/api/storage/file?key=${encodeURIComponent(key)}`;
}

export async function createPresignedUploadUrl(params: {
  folder: VfsS3Folder;
  subfolder?: string;
  filename: string;
  contentType: string;
  sizeBytes?: number;
  expiresInSeconds?: number;
}) {
  validateUploadFile({
    folder: params.folder,
    contentType: params.contentType,
    sizeBytes: params.sizeBytes,
  });

  const bucket = getSingleS3BucketName();
  const key = buildS3Key({
    folder: params.folder,
    subfolder: params.subfolder,
    filename: params.filename,
  });

  try {
    const client = getS3Client();
    const command = new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      ContentType: params.contentType,
    });
    const expiresIn = params.expiresInSeconds ?? 300;
    const uploadUrl = await getSignedUrl(client, command, { expiresIn });
    return {
      bucket,
      key,
      uploadUrl,
      fileUrl: resolveFileAccessUrl(key),
      expiresIn,
    };
  } catch {
    throw new VfsStorageError(
      "S3_PRESIGN_FAILED",
      `Não foi possível gerar URL pré-assinada no bucket "${bucket}". Verifique credenciais AWS e permissões IAM s3:PutObject.`,
      503
    );
  }
}

export async function uploadBufferToS3(params: {
  folder: VfsS3Folder;
  subfolder?: string;
  filename: string;
  contentType: string;
  body: Buffer | Uint8Array;
}) {
  validateUploadFile({
    folder: params.folder,
    contentType: params.contentType,
    sizeBytes: params.body.byteLength,
  });

  const bucket = getSingleS3BucketName();
  const key = buildS3Key({
    folder: params.folder,
    subfolder: params.subfolder,
    filename: params.filename,
  });

  try {
    const client = getS3Client();
    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: params.body,
        ContentType: params.contentType,
      })
    );
    return {
      bucket,
      key,
      fileUrl: resolveFileAccessUrl(key),
    };
  } catch (err) {
    const errName =
      err && typeof err === "object" && "name" in err
        ? String((err as { name: string }).name)
        : "S3Error";
    throw new VfsStorageError(
      errName,
      `Falha ao enviar arquivo para o bucket S3 "${bucket}" (${errName}). Verifique se o bucket existe e se as credenciais AWS estão configuradas.`,
      503
    );
  }
}

export async function createPresignedDownloadUrl(
  key: string,
  expiresInSeconds = 300
): Promise<string> {
  if (!isAllowedS3Key(key)) {
    throw new VfsStorageError("INVALID_S3_KEY", "Chave S3 inválida.", 400);
  }

  const bucket = getSingleS3BucketName();
  try {
    const client = getS3Client();
    const command = new GetObjectCommand({
      Bucket: bucket,
      Key: key,
    });
    return await getSignedUrl(client, command, { expiresIn: expiresInSeconds });
  } catch {
    throw new VfsStorageError(
      "S3_DOWNLOAD_FAILED",
      `Não foi possível gerar link de leitura no bucket "${bucket}".`,
      503
    );
  }
}

export async function deleteFromS3(key: string): Promise<void> {
  if (!isAllowedS3Key(key)) return;
  const bucket = getSingleS3BucketName();
  const client = getS3Client();
  await client.send(
    new DeleteObjectCommand({
      Bucket: bucket,
      Key: key,
    })
  );
}
