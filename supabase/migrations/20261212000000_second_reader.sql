-- BuilderSpace: MedSigLIP second reader (Google Health AI Developer Foundations).
-- Additive for the shared database: new nullable columns and one new function. The CYE deployment never
-- writes these columns, and its existing queries are unchanged.
--
-- Safety rule, enforced here and not only in the app: the second reader can only ESCALATE. A flag on a
-- non-referable result turns it into 'refer' (referral pending, the clinic's specialists notified). It never
-- lowers a grade, an urgency or a referral.

alter table public.screenings
  add column if not exists second_read_score     real check (second_read_score between 0 and 1),
  add column if not exists second_read_threshold real check (second_read_threshold between 0 and 1),
  add column if not exists second_read_flag      boolean,
  add column if not exists second_read_escalated boolean not null default false,
  add column if not exists second_read_model     text check (char_length(second_read_model) between 1 and 80),
  add column if not exists second_read_at        timestamptz;

comment on column public.screenings.second_read_score is
  'MedSigLIP embedding + logistic probe: probability of referable DR. Validated on Messidor-2 (see DECISIONS.md).';
comment on column public.screenings.second_read_escalated is
  'true when the second reader turned a non-referable result into a referral. It can never do the reverse.';

create or replace function public.apply_second_read(p_id uuid, p_score real, p_threshold real, p_model text)
returns public.screenings
language plpgsql security definer set search_path = '' as $$
declare
  s public.screenings;
  flag boolean := p_score >= p_threshold;
  escalate boolean;
  sp record;
begin
  select * into s from public.screenings where id = p_id for update;
  if not found or not s.quality_ok then
    return null;  -- rejected images are never graded, by either reader
  end if;
  if s.second_read_at is not null then
    return s;     -- already recorded: idempotent
  end if;
  escalate := flag and not s.referable;

  update public.screenings set
    second_read_score     = p_score,
    second_read_threshold = p_threshold,
    second_read_flag      = flag,
    second_read_model     = p_model,
    second_read_at        = now(),
    second_read_escalated = escalate,
    referable       = case when escalate then true    else referable end,
    urgency         = case when escalate then 'refer' else urgency end,
    referral_status = case when escalate and referral_status = 'not_required' then 'pending' else referral_status end
  where id = p_id
  returning * into s;

  if escalate then
    -- Report wording was written for the earlier decision; it is regenerated on the next view.
    delete from public.screening_reports where screening_id = p_id;
    perform private.audit('screening.second_read_escalate', 'screening', p_id, s.clinic_id,
                          jsonb_build_object('score', p_score, 'threshold', p_threshold, 'model', p_model), s.created_by);
    if s.clinic_id is not null then
      for sp in select p.id from public.profiles p
                where p.clinic_id = s.clinic_id and p.role = 'specialist' and p.is_active loop
        perform private.notify(sp.id, 'referral', 'New referral',
          'The second reader flagged a screening for specialist follow-up.', '/screenings/' || p_id);
      end loop;
    end if;
  end if;
  return s;
end $$;

revoke all on function public.apply_second_read(uuid, real, real, text) from public, anon, authenticated;
grant execute on function public.apply_second_read(uuid, real, real, text) to service_role;
