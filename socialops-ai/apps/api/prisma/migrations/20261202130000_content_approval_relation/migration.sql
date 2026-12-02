-- Link each approval request to the content item that reviewers need to inspect.
ALTER TABLE "socialops"."Approval"
ADD CONSTRAINT "Approval_contentId_fkey"
FOREIGN KEY ("contentId")
REFERENCES "socialops"."ContentItem"("id")
ON DELETE CASCADE
ON UPDATE CASCADE;
