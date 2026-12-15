import test from "node:test";
import assert from "node:assert/strict";
import {
  buildS3Key,
  isAllowedS3Key,
  isSensitiveS3Key,
  validateUploadFile,
  VFS_S3_FOLDERS,
  VfsStorageError,
} from "@/lib/aws/s3-storage";

test("buildS3Key organiza pastas e sub-pastas higienizadas no bucket S3 único", () => {
  const prodKey = buildS3Key({
    folder: VFS_S3_FOLDERS.produtosImagens,
    subfolder: "VFS-CAJU W1/250g",
    filename: "Castanha Torrada!.webp",
    timestamp: 1734250000,
  });
  assert.equal(
    prodKey,
    "produtos/imagens/vfs-caju-w1/250g/1734250000-castanha-torrada.webp"
  );
  assert.equal(isAllowedS3Key(prodKey), true);
  assert.equal(isSensitiveS3Key(prodKey), false);

  const nfeKey = buildS3Key({
    folder: VFS_S3_FOLDERS.pedidosNfe,
    subfolder: "ord_vfs_1042",
    filename: "NF-e 000412889.pdf",
    timestamp: 1734250001,
  });
  assert.equal(nfeKey, "pedidos/nfe/ord_vfs_1042/1734250001-nf-e-000412889.pdf");
  assert.equal(isAllowedS3Key(nfeKey), true);
  assert.equal(isSensitiveS3Key(nfeKey), true);
});

test("isAllowedS3Key bloqueia path traversal e prefixos fora das pastas autorizadas", () => {
  assert.equal(isAllowedS3Key("produtos/imagens/../secrets.txt"), false);
  assert.equal(isAllowedS3Key("/produtos/imagens/a.png"), false);
  assert.equal(isAllowedS3Key("outro-prefixo/arquivo.png"), false);
});

test("validateUploadFile rejeita MIME inválido e tamanho excedente", () => {
  assert.throws(
    () =>
      validateUploadFile({
        folder: VFS_S3_FOLDERS.produtosImagens,
        contentType: "application/pdf",
        sizeBytes: 1024,
      }),
    VfsStorageError
  );

  assert.throws(
    () =>
      validateUploadFile({
        folder: VFS_S3_FOLDERS.produtosImagens,
        contentType: "image/webp",
        sizeBytes: 6 * 1024 * 1024,
      }),
    VfsStorageError
  );
});
