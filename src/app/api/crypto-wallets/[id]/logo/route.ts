import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const wallet = await prisma.cryptoWallet.findUnique({
    where: { id },
    select: { logoData: true, logoContentType: true, updatedAt: true, enabled: true },
  });
  if (!wallet?.logoData || !wallet.logoContentType) return new NextResponse(null, { status: 404 });
  const body = Buffer.from(wallet.logoData);
  return new NextResponse(body, {
    headers: {
      "Content-Type": wallet.logoContentType,
      "Content-Length": String(body.byteLength),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": wallet.enabled ? "public, max-age=300, stale-while-revalidate=3600" : "private, no-store",
    },
  });
}
