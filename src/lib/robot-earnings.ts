import { Prisma } from "@prisma/client";
import { newReference } from "@/lib/finance";
import { prisma } from "@/lib/prisma";

const DAY_MS = 24 * 60 * 60 * 1000;
const ROBOT_EARNINGS_JOB = "robot-daily-earnings";

export function getNextRobotEarningDueAt(startAt: Date, daysCompleted: number) {
  return new Date(startAt.getTime() + (daysCompleted + 1) * DAY_MS);
}

export function calculateDailyEarning(investment: Prisma.Decimal.Value, dailyReturnPercentage: Prisma.Decimal.Value) {
  return new Prisma.Decimal(investment)
    .mul(dailyReturnPercentage)
    .div(100)
    .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}

export function calculateCycleEarning(
  investment: Prisma.Decimal.Value,
  dailyReturnPercentage: Prisma.Decimal.Value,
  durationDays: number,
) {
  return calculateDailyEarning(investment, dailyReturnPercentage)
    .mul(durationDays)
    .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}

type CreditResult = "credited" | "not-due" | "skipped";

async function releaseCompoundIfMature(tx: Prisma.TransactionClient, subscriptionId: string, now: Date) {
  const subscription = await tx.subscription.findUnique({
    where: { id: subscriptionId },
    select: {
      id: true,
      userId: true,
      status: true,
      payoutMode: true,
      compoundReleasedAt: true,
      currency: true,
      price: true,
      daysCompleted: true,
      robotPlan: { select: { durationDays: true } },
      robot: { select: { name: true } },
    },
  });
  if (!subscription) return false;
  if (subscription.payoutMode !== "COMPOUND") return false;
  if (subscription.compoundReleasedAt) return false;
  // Release when plan is completed (all days credited) or subscription is expired.
  const matured = subscription.daysCompleted >= subscription.robotPlan.durationDays || subscription.status === "EXPIRED";
  if (!matured) return false;

  const earnedAgg = await tx.transaction.aggregate({
    where: { subscriptionId: subscription.id, type: "ROBOT_EARNING", status: "COMPLETED" },
    _sum: { amount: true },
  });
  const totalEarned = new Prisma.Decimal(earnedAgg._sum.amount ?? 0);
  if (totalEarned.lessThanOrEqualTo(0)) {
    await tx.subscription.update({ where: { id: subscription.id }, data: { compoundReleasedAt: now } });
    return false;
  }

  const wallet = await tx.wallet.findUnique({ where: { userId: subscription.userId } });
  if (!wallet) throw new Error(`Wallet not found for subscription ${subscription.id}.`);
  if (wallet.growthBalance.lessThan(totalEarned)) {
    // Defensive: release only what's available in growth balance.
    // This should not happen in normal operation.
    const releaseAmount = wallet.growthBalance;
    if (releaseAmount.lessThanOrEqualTo(0)) {
      await tx.subscription.update({ where: { id: subscription.id }, data: { compoundReleasedAt: now } });
      return false;
    }
    return doRelease(tx, subscription, wallet, releaseAmount, now);
  }
  return doRelease(tx, subscription, wallet, totalEarned, now);
}

async function doRelease(
  tx: Prisma.TransactionClient,
  subscription: { id: string; userId: string; currency: string; robot: { name: string } },
  wallet: { id: string; availableBalance: Prisma.Decimal; growthBalance: Prisma.Decimal },
  amount: Prisma.Decimal,
  now: Date,
) {
  // Idempotency: only release once.
  const claimed = await tx.subscription.updateMany({
    where: { id: subscription.id, compoundReleasedAt: null },
    data: { compoundReleasedAt: now },
  });
  if (claimed.count !== 1) return false;

  const mainAfter = wallet.availableBalance.plus(amount);
  const growthAfter = wallet.growthBalance.minus(amount);
  await tx.wallet.update({
    where: { id: wallet.id },
    data: {
      availableBalance: { increment: amount },
      growthBalance: { decrement: amount },
    },
  });

  const reference = newReference("RBR");
  const transaction = await tx.transaction.create({
    data: {
      userId: subscription.userId,
      subscriptionId: subscription.id,
      type: "ROBOT_EARNING",
      status: "COMPLETED",
      amount,
      currency: subscription.currency,
      reference,
      idempotencyKey: `robot-earning-release:${subscription.id}`,
      description: `${subscription.robot.name} compound earnings released`,
    },
  });
  await tx.walletLedger.create({
    data: {
      walletId: wallet.id,
      transactionId: transaction.id,
      entryType: "ROBOT_EARNING",
      balanceType: "GROWTH",
      amount: amount.negated(),
      currency: subscription.currency,
      balanceBefore: wallet.growthBalance,
      balanceAfter: growthAfter,
      reference,
    },
  });
  await tx.walletLedger.create({
    data: {
      walletId: wallet.id,
      transactionId: transaction.id,
      entryType: "ROBOT_EARNING",
      balanceType: "MAIN",
      amount,
      currency: subscription.currency,
      balanceBefore: wallet.availableBalance,
      balanceAfter: mainAfter,
      reference,
    },
  });
  return true;
}

async function creditOneDay(subscriptionId: string, now: Date): Promise<CreditResult> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await prisma.$transaction(async (tx) => {
        const subscription = await tx.subscription.findUnique({
          where: { id: subscriptionId },
          include: {
            robot: { select: { id: true, name: true, status: true } },
            robotPlan: { select: { durationDays: true } },
          },
        });
        if (!subscription || subscription.status !== "ACTIVE" || subscription.robot.status !== "ACTIVE") return "skipped";

        const nextDay = subscription.daysCompleted + 1;
        if (!subscription.startAt || nextDay > subscription.robotPlan.durationDays) {
          // If mature compound but not released, try release.
          await releaseCompoundIfMature(tx, subscription.id, now);
          return "skipped";
        }
        const scheduledAt = getNextRobotEarningDueAt(subscription.startAt, subscription.daysCompleted);
        if (scheduledAt > now) return "not-due";

        const earning = calculateDailyEarning(subscription.price, subscription.dailyReturnPercentage);
        if (earning.lessThanOrEqualTo(0)) throw new Error("Daily earning rounds to zero; increase the plan price or daily return percentage.");

        const completesPlan = nextDay >= subscription.robotPlan.durationDays;
        const advanced = await tx.subscription.updateMany({
          where: { id: subscription.id, status: "ACTIVE", daysCompleted: subscription.daysCompleted },
          data: {
            daysCompleted: { increment: 1 },
            lastCreditedAt: scheduledAt,
            ...(completesPlan ? { status: "EXPIRED" } : {}),
          },
        });
        if (advanced.count !== 1) return "skipped";

        const wallet = await tx.wallet.findUnique({ where: { userId: subscription.userId } });
        if (!wallet) throw new Error(`Wallet not found for subscription ${subscription.id}.`);

        const isCompound = (subscription as any).payoutMode === "COMPOUND";
        const balanceType = isCompound ? "GROWTH" : "MAIN";
        const balanceBefore = isCompound ? wallet.growthBalance : wallet.availableBalance;
        const balanceAfter = balanceBefore.plus(earning);

        await tx.wallet.update({
          where: { id: wallet.id },
          data: isCompound ? { growthBalance: { increment: earning } } : { availableBalance: { increment: earning } },
        });

        const idempotencyKey = `robot-earning:${subscription.id}:${nextDay}`;
        const transaction = await tx.transaction.create({
          data: {
            userId: subscription.userId,
            robotId: subscription.robotId,
            subscriptionId: subscription.id,
            type: "ROBOT_EARNING",
            status: "COMPLETED",
            amount: earning,
            currency: subscription.currency,
            reference: newReference("RBE"),
            idempotencyKey,
            description: `${subscription.robot.name} daily earning (${nextDay}/${subscription.robotPlan.durationDays})${isCompound ? " (compound)" : ""}`,
          },
        });
        await tx.walletLedger.create({
          data: {
            walletId: wallet.id,
            transactionId: transaction.id,
            entryType: "ROBOT_EARNING",
            balanceType,
            amount: earning,
            currency: subscription.currency,
            balanceBefore,
            balanceAfter,
            reference: transaction.reference,
          },
        });

        if (completesPlan && isCompound) {
          await releaseCompoundIfMature(tx, subscription.id, now);
        }

        return "credited";
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034" && attempt < 2) continue;
      throw error;
    }
  }
  throw new Error(`Could not serialize daily earning credit for subscription ${subscriptionId}.`);
}

async function processSubscription(subscriptionId: string, now: Date) {
  let processed = 0;
  while (true) {
    const state = await prisma.subscription.findUnique({
      where: { id: subscriptionId },
      select: { id: true, status: true, daysCompleted: true, payoutMode: true, compoundReleasedAt: true, robotPlan: { select: { durationDays: true } } },
    });
    if (!state) break;
    // Release matured compound subscriptions even if no more days to credit.
    if ((state as any).payoutMode === "COMPOUND" && !(state as any).compoundReleasedAt && (state.daysCompleted >= state.robotPlan.durationDays || state.status === "EXPIRED")) {
      await prisma.$transaction(async (tx) => { await releaseCompoundIfMature(tx, subscriptionId, now); }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    }
    if (state.daysCompleted >= state.robotPlan.durationDays) break;
    if (state.status !== "ACTIVE") break;
    const result = await creditOneDay(subscriptionId, now);
    if (result !== "credited") break;
    processed += 1;
  }
  return processed;
}

/**
 * Releases compound earnings for subscriptions that are already expired but not
 * yet released (e.g. expired by the maintenance cron in the same window). Safe to
 * call repeatedly; release is idempotent.
 */
export async function releaseMaturedCompoundSubscriptions(now = new Date()) {
  let released = 0;
  const subscriptions = await prisma.subscription.findMany({
    where: { status: "EXPIRED", payoutMode: "COMPOUND" as any, compoundReleasedAt: null },
    select: { id: true },
  });
  for (const subscription of subscriptions) {
    try {
      const did = await prisma.$transaction(async (tx) => releaseCompoundIfMature(tx, subscription.id, now), {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      });
      if (did) released += 1;
    } catch (error) {
      console.error(JSON.stringify({ event: "compound_release_failed", subscriptionId: subscription.id, message: error instanceof Error ? error.message : "unknown error" }));
    }
  }
  return released;
}

/**
 * Credits any robot-earning days that have become due for one user.
 * Invoked when a signed-in user reads their wallet/robots so the first earning
 * appears at ~24h instead of waiting for the once-daily scheduler. It reuses the
 * same guarded per-day credit as the cron job, so it is idempotent and can never
 * double-credit alongside a concurrent cron run. Never throws: it logs and
 * returns the number of days credited so a failure cannot break a page load.
 */
export async function settleDueEarnings(userId: string, now = new Date()) {
  let credited = 0;
  try {
    const subscriptions = await prisma.subscription.findMany({
      where: {
        userId,
        OR: [
          { status: "ACTIVE", dailyReturnPercentage: { gt: 0 }, robot: { status: "ACTIVE" } },
          { status: "EXPIRED", payoutMode: "COMPOUND" as any, compoundReleasedAt: null },
        ],
      },
      select: { id: true },
      orderBy: { createdAt: "asc" },
    });
    for (const subscription of subscriptions) {
      try {
        credited += await processSubscription(subscription.id, now);
      } catch (error) {
        console.error(JSON.stringify({ event: "robot_earning_on_access_failed", subscriptionId: subscription.id, message: error instanceof Error ? error.message : "unknown error" }));
      }
    }
  } catch (error) {
    console.error(JSON.stringify({ event: "robot_earning_on_access_failed", userId, message: error instanceof Error ? error.message : "unknown error" }));
  }
  return credited;
}

export async function runRobotEarnings(now = new Date()) {
  const run = await prisma.cronJobRun.create({ data: { job: ROBOT_EARNINGS_JOB, status: "RUNNING" } });
  console.log(JSON.stringify({ event: "robot_earnings_job_started", runId: run.id, startedAt: run.startedAt.toISOString() }));
  let processedCount = 0;
  let failedCount = 0;
  const errors: string[] = [];

  try {
    const subscriptions = await prisma.subscription.findMany({
      where: {
        OR: [
          { status: "ACTIVE", dailyReturnPercentage: { gt: 0 }, robot: { status: "ACTIVE" } },
          { status: "EXPIRED", payoutMode: "COMPOUND" as any, compoundReleasedAt: null },
        ],
      },
      select: { id: true },
      orderBy: { createdAt: "asc" },
    });

    for (const subscription of subscriptions) {
      try {
        processedCount += await processSubscription(subscription.id, now);
      } catch (error) {
        failedCount += 1;
        const message = error instanceof Error ? error.message : "Unknown error";
        errors.push(`${subscription.id}: ${message}`.slice(0, 500));
        console.error(JSON.stringify({ event: "robot_earning_credit_failed", subscriptionId: subscription.id, message }));
      }
    }

    const completedAt = new Date();
    const status = failedCount === 0 ? "COMPLETED" : "FAILED";
    const errorSummary = errors.length ? errors.join("\n").slice(0, 4000) : null;
    await prisma.cronJobRun.update({
      where: { id: run.id },
      data: { status, completedAt, processedCount, failedCount, errorSummary },
    });
    console.log(JSON.stringify({ event: "robot_earnings_job_finished", runId: run.id, status, processedCount, failedCount, completedAt: completedAt.toISOString() }));
    return { runId: run.id, status, processedCount, failedCount, completedAt, errorSummary };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error(JSON.stringify({ event: "robot_earnings_job_failed", runId: run.id, message }));
    await prisma.cronJobRun.update({
      where: { id: run.id },
      data: { status: "FAILED", completedAt: new Date(), processedCount, failedCount: failedCount + 1, errorSummary: message.slice(0, 4000) },
    });
    throw error;
  }
}
