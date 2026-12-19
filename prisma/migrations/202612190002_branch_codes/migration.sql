-- Rollback: preserve profiles. Replace the branch constraint in a new migration before rolling back incompatible code.
ALTER TABLE "StudentProfile" ADD CONSTRAINT "StudentProfile_branch_check"
CHECK ("branch" IN ('it', 'ce', 'ecs', 'aids', 'mca'));
