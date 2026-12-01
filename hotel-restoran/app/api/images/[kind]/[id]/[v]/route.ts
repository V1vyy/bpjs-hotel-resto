import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";

const SESSION_COOKIE = "sips_session";
const PUBLIC_CACHE = "public, max-age=31536000, immutable";
const PRIVATE_CACHE = "private, max-age=3600";

async function findImage(kind: string, id: string) {
  if (kind === "hotel") {
    const row = await prisma.hotel.findUnique({ where: { id }, select: { gambar: true } });
    return row?.gambar;
  }
  if (kind === "restoran") {
    const row = await prisma.restoran.findUnique({ where: { id }, select: { gambar: true } });
    return row?.gambar;
  }
  if (kind === "pengajuan") {
    const row = await prisma.pengajuan.findUnique({ where: { id }, select: { gambar: true } });
    return row?.gambar;
  }
  return undefined;
}

// Alamat: /api/images/{hotel|restoran|pengajuan}/{id}/{versi}
// Segmen {versi} tidak dipakai di sini; fungsinya hanya supaya alamat berubah
// (dan cache browser dibuang) saat data diubah.
export async function GET(
  request: Request,
  { params }: { params: Promise<{ kind: string; id: string; v: string }> }
) {
  const { kind, id } = await params;

  // Foto pengajuan yang belum disetujui hanya boleh dilihat admin.
  if (kind === "pengajuan") {
    const cookieStore = await cookies();
    if (!cookieStore.get(SESSION_COOKIE)?.value) {
      return new NextResponse("Unauthorized", { status: 401 });
    }
  }

  const gambar = await findImage(kind, id);
  if (!gambar) {
    return new NextResponse("Not found", { status: 404 });
  }

  const cache = kind === "pengajuan" ? PRIVATE_CACHE : PUBLIC_CACHE;

  // Foto yang diunggah lewat form: berbentuk data:image/...;base64,....
  const match = gambar.match(/^data:([^;,]+);base64,([\s\S]*)$/);
  if (match) {
    const bytes = new Uint8Array(Buffer.from(match[2], "base64"));
    return new NextResponse(bytes, {
      headers: { "Content-Type": match[1], "Cache-Control": cache },
    });
  }

  // Foto bawaan (/images/...) atau alamat penuh: cukup arahkan ke sana.
  const redirect = NextResponse.redirect(new URL(gambar, request.url), 307);
  redirect.headers.set("Cache-Control", cache);
  return redirect;
}
