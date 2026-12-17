-- Its own migration: Postgres will not let a new enum value be used in the
-- same transaction that adds it, and the next migration inserts a row with it.
ALTER TYPE "LeaveCode" ADD VALUE 'carried_forward';
