-- Step 1: Rename enum value
ALTER TYPE "Role" RENAME VALUE 'supervisor' TO 'advisor';

-- Step 2: Rename columns in projects table
ALTER TABLE projects RENAME COLUMN "supervisorId" TO "advisorId";
ALTER TABLE projects RENAME COLUMN "supervisorHistory" TO "advisorHistory";

-- Step 3: Rename columns in published_results table
ALTER TABLE published_results RENAME COLUMN "supervisorMark" TO "advisorMark";
ALTER TABLE published_results RENAME COLUMN "supervisorFeedback" TO "advisorFeedback";

-- Step 4: Rename column in system_settings table
ALTER TABLE system_settings RENAME COLUMN "supervisorWeight" TO "advisorWeight";

-- Step 5: Update string values in evaluations
UPDATE evaluations SET "evaluatorRole" = 'advisor' WHERE "evaluatorRole" = 'supervisor';

-- Step 6: Update channel values in messages
UPDATE messages SET channel = 'advisor' WHERE channel = 'supervisor';

-- Step 7: Update user roles (already handled by enum rename, but update any string refs in JSON fields)
-- The Role enum rename covers the users.role column automatically.

SELECT 'Migration complete!' AS status;
