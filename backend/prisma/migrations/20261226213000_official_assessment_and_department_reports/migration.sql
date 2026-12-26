-- Official St. Mary's assessment criteria (OF/SMU/013, OF/UGP/014) need no
-- schema change: Evaluation.rubric already stores the criteria as JSON and
-- the server now always writes the official rubric. This migration only
-- adds the letter grade on published results and the department-report
-- channel (advisor/examiner <-> department admin). All changes additive.

-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'department_report';

-- AlterEnum
ALTER TYPE "EntityType" ADD VALUE 'DepartmentReport';

-- CreateEnum
CREATE TYPE "DeptReportCategory" AS ENUM ('assessment_issue', 'student_group_issue', 'schedule_defense', 'document_problem', 'other');

-- CreateEnum
CREATE TYPE "DeptReportPriority" AS ENUM ('low', 'normal', 'high', 'urgent');

-- CreateEnum
CREATE TYPE "DeptReportStatus" AS ENUM ('open', 'in_progress', 'resolved');

-- AlterTable
ALTER TABLE "published_results" ADD COLUMN "grade" TEXT;

-- CreateTable
CREATE TABLE "department_reports" (
    "id" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "senderRole" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "category" "DeptReportCategory" NOT NULL DEFAULT 'other',
    "priority" "DeptReportPriority" NOT NULL DEFAULT 'normal',
    "projectId" TEXT,
    "message" TEXT NOT NULL,
    "status" "DeptReportStatus" NOT NULL DEFAULT 'open',
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "department_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "department_report_replies" (
    "id" TEXT NOT NULL,
    "reportId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "department_report_replies_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "department_reports_senderId_idx" ON "department_reports"("senderId");

-- CreateIndex
CREATE INDEX "department_reports_status_idx" ON "department_reports"("status");

-- CreateIndex
CREATE INDEX "department_report_replies_reportId_idx" ON "department_report_replies"("reportId");

-- AddForeignKey
ALTER TABLE "department_reports" ADD CONSTRAINT "department_reports_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "department_reports" ADD CONSTRAINT "department_reports_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "department_report_replies" ADD CONSTRAINT "department_report_replies_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "department_reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "department_report_replies" ADD CONSTRAINT "department_report_replies_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
