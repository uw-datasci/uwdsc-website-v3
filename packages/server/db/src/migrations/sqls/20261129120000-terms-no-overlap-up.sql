-- Two terms with overlapping [start_date, end_date] windows would both qualify as
-- active, and refreshing is_active would then violate terms_at_most_one_active.
ALTER TABLE public.terms
  ADD CONSTRAINT terms_no_overlap
  EXCLUDE USING gist (tstzrange(start_date, end_date, '[]') WITH &&);
