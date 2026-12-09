-- Preserve links, original identifiers and read history when importing the older inbox.
INSERT INTO "notification" ("id", "userId", "kind", "title", "body", "url", "projectId", "dedupeKey", "createdAt", "readAt")
SELECT "id", "userId", "kind"::text, "title", "body", "href", "projectId",
       'legacy:' || COALESCE("dedupeKey", "id"), "createdAt", "readAt"
FROM "legacy_notification"
ON CONFLICT DO NOTHING;
