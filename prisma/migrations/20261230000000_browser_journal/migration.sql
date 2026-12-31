CREATE TABLE IF NOT EXISTS "BrowserJournal" (
  "userId" TEXT PRIMARY KEY,
  "payload" JSONB NOT NULL,
  "revision" INTEGER NOT NULL DEFAULT 1,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'BrowserJournal_userId_fkey' AND conrelid = '"BrowserJournal"'::regclass) THEN
    ALTER TABLE "BrowserJournal" ADD CONSTRAINT "BrowserJournal_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "AppUser"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
