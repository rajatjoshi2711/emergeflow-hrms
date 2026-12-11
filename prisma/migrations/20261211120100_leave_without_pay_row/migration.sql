-- Leave without pay. Id 3 is what LEAVE_TYPE_ID.unpaid points at.
INSERT INTO "leave_types" ("id", "code") VALUES (3, 'unpaid') ON CONFLICT ("id") DO NOTHING;
