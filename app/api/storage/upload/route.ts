import { NextResponse } from "next/server";
import {
  getServerSession,
  isAdminSession,
  isStaffSession,
} from "@/lib/auth/session";
import {
  createPresignedUploadUrl,
  isValidS3Folder,
  uploadBufferToS3,
  VFS_S3_FOLDERS,
  VfsStorageError,
} from "@/lib/aws/s3-storage";

/**
 * Rota segura server-side para upload no bucket S3 único (`VFS_S3_BUCKET`).
 * - `Admin`: todas as pastas (`produtos/imagens`, `pedidos/nfe`, `comunidade/midia`, `documentos`).
 * - `staff_ops`: pastas operacionais (`pedidos/nfe`, `comunidade/midia`, `documentos`).
 */
export async function POST(request: Request) {
  const session = await getServerSession();
  if (!session.authenticated) {
    return NextResponse.json(
      { error: "Autenticação necessária para envio de arquivos." },
      { status: 401 }
    );
  }
  if (!isStaffSession(session)) {
    return NextResponse.json(
      { error: "Permissão administrativa necessária para envio de arquivos." },
      { status: 403 }
    );
  }

  const adminUser = isAdminSession(session);

  try {
    const contentType = request.headers.get("content-type") ?? "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const file = formData.get("file");
      const rawFolder =
        String(formData.get("folder") ?? VFS_S3_FOLDERS.produtosImagens);
      const subfolder = formData.get("subfolder")
        ? String(formData.get("subfolder"))
        : undefined;

      if (!(file instanceof File)) {
        return NextResponse.json(
          { error: "Nenhum arquivo recebido no campo 'file'." },
          { status: 400 }
        );
      }

      if (!isValidS3Folder(rawFolder)) {
        return NextResponse.json(
          { error: `Pasta S3 não permitida: ${rawFolder}` },
          { status: 400 }
        );
      }

      if (rawFolder === VFS_S3_FOLDERS.produtosImagens && !adminUser) {
        return NextResponse.json(
          {
            error:
              "Upload de imagens do catálogo (produtos/imagens) é restrito ao grupo Admin.",
          },
          { status: 403 }
        );
      }

      const arrayBuffer = await file.arrayBuffer();
      const result = await uploadBufferToS3({
        folder: rawFolder,
        subfolder,
        filename: file.name,
        contentType: file.type || "application/octet-stream",
        body: Buffer.from(arrayBuffer),
      });

      return NextResponse.json(result, { status: 201 });
    }

    const body = (await request.json().catch(() => null)) as {
      folder?: string;
      subfolder?: string;
      filename?: string;
      contentType?: string;
      sizeBytes?: number;
    } | null;

    if (!body?.filename || !body.contentType) {
      return NextResponse.json(
        { error: "Informe 'filename' e 'contentType' para gerar URL pré-assinada." },
        { status: 400 }
      );
    }

    const folder = body.folder ?? VFS_S3_FOLDERS.produtosImagens;
    if (!isValidS3Folder(folder)) {
      return NextResponse.json(
        { error: `Pasta S3 não permitida: ${folder}` },
        { status: 400 }
      );
    }

    if (folder === VFS_S3_FOLDERS.produtosImagens && !adminUser) {
      return NextResponse.json(
        {
          error:
            "Upload de imagens do catálogo (produtos/imagens) é restrito ao grupo Admin.",
        },
        { status: 403 }
      );
    }

    const presigned = await createPresignedUploadUrl({
      folder,
      subfolder: body.subfolder,
      filename: body.filename,
      contentType: body.contentType,
      sizeBytes: body.sizeBytes,
    });

    return NextResponse.json(presigned, { status: 201 });
  } catch (err) {
    if (err instanceof VfsStorageError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.statusCode }
      );
    }
    return NextResponse.json(
      { error: "Erro inesperado ao processar upload no S3." },
      { status: 500 }
    );
  }
}
