-- CreateEnum
CREATE TYPE "EarningPayoutMode" AS ENUM ('DAILY', 'COMPOUND');

-- AlterTable
ALTER TABLE "robot_plans" ADD COLUMN "payoutMode" "EarningPayoutMode" NOT NULL DEFAULT 'DAILY';

-- AlterTable
ALTER TABLE "subscriptions" ADD COLUMN "payoutMode" "EarningPayoutMode" NOT NULL DEFAULT 'DAILY',
ADD COLUMN "compoundReleasedAt" TIMESTAMP(3);
