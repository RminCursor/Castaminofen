ALTER TABLE "user_profiles"
  ADD COLUMN "dateOfBirth" DATE,
  ADD COLUMN "phoneNumber" VARCHAR(16),
  ADD COLUMN "interestCategoryIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "onboardingCompletedAt" TIMESTAMPTZ(3);
