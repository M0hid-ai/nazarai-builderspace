-- BuilderSpace: patient report wording now comes from Gemini on Vertex AI.
-- Widens the allowed generator values. Additive for the shared database: the CYE deployment
-- only writes 'claude' or 'template', which stay valid.
alter table public.screening_reports drop constraint if exists screening_reports_generator_check;
alter table public.screening_reports
  add constraint screening_reports_generator_check check (generator in ('claude', 'template', 'gemini'));
