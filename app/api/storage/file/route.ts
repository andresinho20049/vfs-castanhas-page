import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth/session";
import {
  createPresignedDownloadUrl,
  isAllowedS3Key,
  isSensitiveS3Key,
  VfsStorageError,
} from "@/lib/aws/s3-storage";

/**
 * Resolve acesso seguro a arquivos do bucket S3 único via URL pré-assinada (GET).
 * Prefixos sensíveis (`pedidos/nfe/...`, `documentos/...`) exigem sessão autenticada.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const key = searchParams.get("key") ?? "";
  const mode = searchParams.get("mode");

  if (!isAllowedS3Key(key)) {
    return NextResponse.json(
      { error: "Chave de arquivo inválida ou fora das pastas autorizadas." },
      { status: 400 }
    );
  }

  if (isSensitiveS3Key(key)) {
    const session = await getServerSession();
    if (!session.authenticated) {
      return NextResponse.json(
        { error: "Autenticação necessária para acessar este arquivo." },
        { status: 401 }
      );
    }
  }

  try {
    const url = await createPresignedDownloadUrl(key, 300);
    if (mode === "json") {
      return NextResponse.json({ key, url, expiresIn: 300 });
    }
    return NextResponse.redirect(url);
  } catch (err) {
    if (err instanceof VfsStorageError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.statusCode }
      );
    }
    return NextResponse.json(
      { error: "Erro ao obter arquivo do S3." },
      { status: 500 }
    );
  }
}
