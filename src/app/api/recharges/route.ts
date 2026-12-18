import { randomInt } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { consumeRateLimit, getCurrentUser, sameOriginRequest } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/lib/finance";
import { CURRENCY } from "@/lib/money";
import { getPlatformSettings } from "@/lib/settings";

const rechargeSchema = z.object({ 
  amount: z.number().int().min(1).max(3_000_000), 
  paymentMethod: z.enum(["AGENT", "CRYPTO", "BANK_TRANSFER", "MOBILE_MONEY", "ECASH", "CARD"]).default("AGENT"), 
  cryptoWalletId: z.string().min(1).optional(),
  methodProvider: z.string().optional(),
  methodNetwork: z.string().optional(),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to view deposit requests." }, { status: 401 });
  const recharges = await prisma.rechargeRequest.findMany({
    where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 50,
    select: {
      id: true, amount: true, currency: true, status: true, paymentMethod: true, cryptoName: true, cryptoNetwork: true, cryptoAddress: true,
      createdAt: true, reviewedAt: true, paymentInstructions: true, instructionsSentAt: true,
      proofContentType: true, proofFileName: true, proofUploadedAt: true,
      assignedAgent: { select: { name: true, phone: true } },
      instructionsSender: { select: { name: true, role: true } }, transaction: { select: { reference: true } },
    },
  });
  let cryptoWallets: Array<{ id: string; name: string; network: string; address: string; logoUrl: string | null; logoContentType: string | null; updatedAt: Date }> = [];
  try {
    cryptoWallets = await prisma.cryptoWallet.findMany({
      where: { enabled: true },
      orderBy: [{ name: "asc" }, { network: "asc" }],
      select: { id: true, name: true, network: true, address: true, logoUrl: true, logoContentType: true, updatedAt: true },
    });
  } catch {
    cryptoWallets = [];
  }
  return NextResponse.json({ cryptoWallets: cryptoWallets.map((w) => ({ id: w.id, name: w.name, network: w.network, address: w.address, logoUrl: w.logoUrl, logoImageUrl: w.logoContentType ? `/api/crypto-wallets/${encodeURIComponent(w.id)}/logo?v=${w.updatedAt.getTime()}` : null })), recharges: recharges.map((item) => ({
    id: item.id, amount: item.amount.toFixed(0), currency: item.currency, status: item.status,
    paymentMethod: item.paymentMethod, cryptoName: item.cryptoName, cryptoNetwork: item.cryptoNetwork, cryptoAddress: item.cryptoAddress,
    createdAt: item.createdAt.toISOString(), reviewedAt: item.reviewedAt?.toISOString() ?? null,
    paymentInstructions: item.paymentInstructions, instructionsSentAt: item.instructionsSentAt?.toISOString() ?? null,
    proofContentType: item.proofContentType, proofFileName: item.proofFileName, proofUploadedAt: item.proofUploadedAt?.toISOString() ?? null,
    instructionsSender: item.instructionsSender,
    agent: { name: item.assignedAgent.name, phone: item.assignedAgent.phone },
    reference: item.transaction?.reference ?? null,
  })) });
}

export async function POST(request: NextRequest) {
  if (!sameOriginRequest(request)) return NextResponse.json({ error: "Request origin could not be verified." }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in before requesting a recharge." }, { status: 401 });
  if (!await consumeRateLimit(request, "recharge-request", user.id, 5, 60 * 60 * 1000)) return NextResponse.json({ error: "Too many deposit requests. Try again later." }, { status: 429 });
  const idempotencyKey = request.headers.get("idempotency-key");
  if (!idempotencyKey || idempotencyKey.length > 100) return NextResponse.json({ error: "A valid request key is required." }, { status: 400 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request body." }, { status: 400 }); }
  const parsed = rechargeSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Enter a whole-dollar amount no greater than $3,000,000." }, { status: 400 });

  const existing = await prisma.rechargeRequest.findUnique({ where: { idempotencyKey }, include: { assignedAgent: { select: { name: true, phone: true } } } });
  if (existing) return existing.userId === user.id ? NextResponse.json({ id: existing.id, status: existing.status, amount: existing.amount.toFixed(0), paymentMethod: existing.paymentMethod, cryptoName: existing.cryptoName, cryptoNetwork: existing.cryptoNetwork, cryptoAddress: existing.cryptoAddress, agent: existing.assignedAgent }) : NextResponse.json({ error: "Request key already used." }, { status: 409 });

  try {
    const settings = await getPlatformSettings();
    if (new Prisma.Decimal(parsed.data.amount).lt(settings.minimumDepositAmount)) {
      return NextResponse.json({ error: `The minimum deposit is ${CURRENCY} ${settings.minimumDepositAmount.toFixed(0)}.` }, { status: 400 });
    }
    const agents = await prisma.user.findMany({ where: { role: "AGENT", status: "ACTIVE", phone: { not: null } }, select: { id: true } });
    if (!agents.length) return NextResponse.json({ error: "Deposits are temporarily unavailable. No active payment agents are configured." }, { status: 503 });
    if (parsed.data.paymentMethod === "CRYPTO" && !parsed.data.cryptoWalletId) return NextResponse.json({ error: "Choose a crypto wallet." }, { status: 400 });
    let cryptoWallet: { name: string; network: string; address: string } | null = null;
    if (parsed.data.paymentMethod === "CRYPTO") {
      try {
        cryptoWallet = await prisma.cryptoWallet.findFirst({
          where: { id: parsed.data.cryptoWalletId, enabled: true },
          select: { name: true, network: true, address: true },
        });
      } catch {
        cryptoWallet = null;
      }
    }
    if (parsed.data.paymentMethod === "CRYPTO" && !cryptoWallet) return NextResponse.json({ error: "That crypto wallet is unavailable. Choose another wallet." }, { status: 400 });
    const agentId = agents[randomInt(agents.length)].id;
    const result = await prisma.$transaction(async (tx) => {
      const agent = await tx.user.findUnique({ where: { id: agentId }, select: { rechargeInstructionsTemplate: true } });
      const instructions = parsed.data.paymentMethod === "CRYPTO" ? null : (agent?.rechargeInstructionsTemplate ?? null);
      const instructionsSentAt = instructions ? new Date() : null;
      const recharge = await tx.rechargeRequest.create({ data: {
        userId: user.id, assignedAgentId: agentId, amount: new Prisma.Decimal(parsed.data.amount), currency: CURRENCY, idempotencyKey,
        paymentMethod: parsed.data.paymentMethod, cryptoName: cryptoWallet?.name || parsed.data.methodProvider || null, cryptoNetwork: cryptoWallet?.network || parsed.data.methodNetwork || null, cryptoAddress: cryptoWallet?.address || null,
        paymentInstructions: instructions, instructionsSentAt, instructionsSenderId: instructions ? agentId : null,
      }, include: { assignedAgent: { select: { name: true, phone: true } } } });
      await recordAudit(tx, request, user.id, "recharge.requested", "RechargeRequest", recharge.id, { amount: parsed.data.amount, paymentMethod: recharge.paymentMethod, cryptoName: recharge.cryptoName, cryptoNetwork: recharge.cryptoNetwork });
      return recharge;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return NextResponse.json({ id: result.id, amount: result.amount.toFixed(0), status: result.status, paymentMethod: result.paymentMethod, cryptoName: result.cryptoName, cryptoNetwork: result.cryptoNetwork, cryptoAddress: result.cryptoAddress, agent: result.assignedAgent }, { status: 201 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const duplicate = await prisma.rechargeRequest.findUnique({ where: { idempotencyKey }, include: { assignedAgent: { select: { name: true, phone: true } } } });
      if (duplicate?.userId === user.id) return NextResponse.json({ id: duplicate.id, status: duplicate.status, amount: duplicate.amount.toFixed(0), paymentMethod: duplicate.paymentMethod, cryptoName: duplicate.cryptoName, cryptoNetwork: duplicate.cryptoNetwork, cryptoAddress: duplicate.cryptoAddress, agent: duplicate.assignedAgent });
    }
    console.error(JSON.stringify({ event: "recharge_request_failed", message: error instanceof Error ? error.message : "unknown error" }));
    return NextResponse.json({ error: "Deposit request could not be created. Please try again." }, { status: 500 });
  }
}
