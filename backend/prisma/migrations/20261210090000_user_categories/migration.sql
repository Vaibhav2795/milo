-- People can make their own categories ("Food and Supplements"). Built-in ones
-- keep userId NULL and are shared; a user's own are theirs alone.
ALTER TABLE "categories" ADD COLUMN "userId" UUID;
ALTER TABLE "categories" ADD COLUMN "glyph" TEXT;
ALTER TABLE "categories" ADD COLUMN "tone" TEXT;

ALTER TABLE "categories"
  ADD CONSTRAINT "categories_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Names and slugs were unique across everyone; now per user.
DROP INDEX "categories_name_key";
DROP INDEX "categories_slug_key";
CREATE UNIQUE INDEX "categories_userId_slug_key" ON "categories"("userId", "slug");
CREATE INDEX "categories_userId_idx" ON "categories"("userId");

-- NULLs never clash in a unique index, so built-in slugs get their own.
CREATE UNIQUE INDEX "categories_builtin_slug_key" ON "categories"("slug") WHERE "userId" IS NULL;
