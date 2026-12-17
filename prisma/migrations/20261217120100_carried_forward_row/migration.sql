-- Leave carried over from the previous year (50% of unused Casual + Sick). Lapses at year end.
INSERT INTO "leave_types" ("id", "code") VALUES (4, 'carried_forward') ON CONFLICT ("id") DO NOTHING;
