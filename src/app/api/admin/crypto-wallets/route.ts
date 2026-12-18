import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { recordAudit } from "@/lib/finance";
import { prisma } from "@/lib/prisma";
import { decodeRobotImage } from "@/lib/robot-image";

export const dynamic = "force-dynamic";

const walletSchema = z.object({
  name: z.string().trim().min(2).max(40),
  network: z.string().trim().min(2).max(60),
  address: z.string().trim().min(8).max(200),
  logoUrl: z.string().trim().url().max(500).optional().or(z.literal("")),
  logoData: z.string().max(2800000).optional(),
  logoContentType: z.enum(["image/jpeg", "image/png", "image/webp"]).optional(),
  removeLogo: z.boolean().optional(),
  enabled: z.boolean().default(true),
}).refine((v) => Boolean(v.logoData) === Boolean(v.logoContentType), { message: "A logo image and its content type must be provided together." });

export async function GET() {
  try {
    const admin = await getCurrentUser();
    if (!admin || admin.role !== "ADMIN") {
      return NextResponse.json({ error: "Administrator access is required." }, { status: 403 });
    }

    const wallets = await prisma.cryptoWallet.findMany({
      orderBy: [{ name: "asc" }, { network: "asc" }],
      select: { id: true, name: true, network: true, address: true, logoUrl: true, logoContentType: true, enabled: true, updatedAt: true, createdAt: true },
    });
    return NextResponse.json({ wallets: wallets.map((w) => ({ ...w, logoImageUrl: w.logoContentType ? `/api/crypto-wallets/${encodeURIComponent(w.id)}/logo?v=${w.updatedAt.getTime()}` : null })) });
  } catch (error) {
    console.error("crypto_wallets_get_failed", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Unable to load crypto wallets." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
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

    let decodedLogo: Uint8Array<ArrayBuffer> | undefined;
    if (parsed.data.logoData && parsed.data.logoContentType) {
      try { decodedLogo = decodeRobotImage(parsed.data.logoData, parsed.data.logoContentType); } catch (e) {
        return NextResponse.json({ error: e instanceof Error ? e.message : "Logo image is invalid." }, { status: 400 });
      }
    }
    const wallet = await prisma.cryptoWallet.create({
      data: {
        id: randomUUID(),
        name: parsed.data.name,
        network: parsed.data.network,
        address: parsed.data.address,
        logoUrl: parsed.data.logoUrl || null,
        logoData: decodedLogo,
        logoContentType: decodedLogo ? parsed.data.logoContentType : null,
        enabled: parsed.data.enabled,
        updatedAt: new Date(),
      },
      select: { id: true, name: true, network: true, address: true, logoUrl: true, logoContentType: true, enabled: true, updatedAt: true, createdAt: true },
    });

    await recordAudit(prisma, request, admin.id, "crypto_wallet.created", "CryptoWallet", wallet.id, {
      name: wallet.name,
      network: wallet.network,
    });

    return NextResponse.json({ wallet: { ...wallet, logoImageUrl: wallet.logoContentType ? `/api/crypto-wallets/${encodeURIComponent(wallet.id)}/logo?v=${wallet.updatedAt.getTime()}` : null } }, { status: 201 });
  } catch (error) {
    console.error("crypto_wallets_post_failed", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Wallet could not be saved." }, { status: 500 });
  }
}
