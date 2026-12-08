-- Never infer public text from the legacy combined private work log.
ALTER TABLE public.assignments ADD COLUMN resolution_summary TEXT;
ALTER TABLE public.assignments ADD CONSTRAINT ck_assignment_resolution_summary
    CHECK (resolution_summary IS NULL OR (
        length(btrim(resolution_summary)) BETWEEN 5 AND 10000
        AND end_reason IS NOT NULL AND end_reason = 'RESOLVED' AND resolved_at IS NOT NULL AND ended_at IS NOT NULL
    ));
