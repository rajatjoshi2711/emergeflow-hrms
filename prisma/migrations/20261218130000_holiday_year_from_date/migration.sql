-- Holidays were filed under the year of the page they were added from, so a 2027 date
-- added from the 2026 page counted as a 2026 holiday. File each under its date's year.
UPDATE "holidays"
SET "applicable_year" = EXTRACT(YEAR FROM "holiday_date")::INT
WHERE "applicable_year" <> EXTRACT(YEAR FROM "holiday_date")::INT;

-- Floating holiday picks count against the cap of their holiday's year.
UPDATE "floating_holiday_selections" AS s
SET "year" = h."applicable_year"
FROM "holidays" AS h
WHERE h."id" = s."holiday_id" AND s."year" <> h."applicable_year";
