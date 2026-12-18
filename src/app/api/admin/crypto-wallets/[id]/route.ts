import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { recordAudit } from "@/lib/finance";
import { prisma } from "@/lib/prisma";
import { decodeRobotImage } from "@/lib/robot-image";

const walletSchema = z.object({
  name: z.string().trim().min(2).max(40),
  network: z.string().trim().min(2).max(60),
  address: z.string().trim().min(8).max(200),
  logoUrl: z.string().trim().url().max(500).optional().or(z.literal("")),
  logoData: z.string().max(2800000).optional(),
  logoContentType: z.enum(["image/jpeg", "image/png", "image/webp"]).optional(),
  removeLogo: z.boolean().optional(),
  enabled: z.boolean(),
}).refine((v) => Boolean(v.logoData) === Boolean(v.logoContentType), { message: "A logo image and its content type must be provided together." });

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, { params }: RouteContext) {
  const admin = await getCurrentUser();
  if (!admin || admin.role !== "ADMIN") {
    return NextResponse.json({ error: "Administrator access is required." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const parsed = walletSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter a name, network, and valid wallet address." }, { status: 400 });
  }

  const { id } = await params;
  try {
    let decodedLogo: Uint8Array<ArrayBuffer> | undefined;
    if (parsed.data.logoData && parsed.data.logoContentType) {
      try { decodedLogo = decodeRobotImage(parsed.data.logoData, parsed.data.logoContentType); } catch (e) {
        return NextResponse.json({ error: e instanceof Error ? e.message : "Logo image is invalid." }, { status: 400 });
      }
    }
    const data: Prisma.CryptoWalletUpdateInput = {
      name: parsed.data.name,
      network: parsed.data.network,
      address: parsed.data.address,
      logoUrl: parsed.data.logoUrl || null,
      enabled: parsed.data.enabled,
    };
    if (decodedLogo) {
      data.logoData = decodedLogo;
      data.logoContentType = parsed.data.logoContentType;
    } else if (parsed.data.removeLogo) {
      (data as unknown as { logoData: null; logoContentType: null }).logoData = null;
      (data as unknown as { logoData: null; logoContentType: null }).logoContentType = null;
    }
    const wallet = await prisma.cryptoWallet.update({
      where: { id },
      data,
      select: { id: true, name: true, network: true, address: true, logoUrl: true, logoContentType: true, enabled: true, updatedAt: true, createdAt: true },
    });
    await recordAudit(prisma, request, admin.id, "crypto_wallet.updated", "CryptoWallet", id, {
      name: wallet.name,
      network: wallet.network,
      enabled: wallet.enabled,
    });
    return NextResponse.json({ wallet: { ...wallet, logoImageUrl: wallet.logoContentType ? `/api/crypto-wallets/${encodeURIComponent(wallet.id)}/logo?v=${wallet.updatedAt.getTime()}` : null } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return NextResponse.json({ error: "Crypto wallet was not found." }, { status: 404 });
    }
    console.error("crypto_wallet_update_failed", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Crypto wallet could not be updated." }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, { params }: RouteContext) {
  const admin = await getCurrentUser();
  if (!admin || admin.role !== "ADMIN") {
    return NextResponse.json({ error: "Administrator access is required." }, { status: 403 });
  }

  const { id } = await params;
  try {
    const wallet = await prisma.cryptoWallet.delete({ where: { id } });
    await recordAudit(prisma, request, admin.id, "crypto_wallet.deleted", "CryptoWallet", id, {
      name: wallet.name,
      network: wallet.network,
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return NextResponse.json({ error: "Crypto wallet was not found." }, { status: 404 });
    }
    console.error("crypto_wallet_delete_failed", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Crypto wallet could not be removed." }, { status: 500 });
  }
}
