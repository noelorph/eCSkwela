create or replace function private.course_generation_chat(
  p_version_id uuid, p_request_key uuid, p_revision integer, p_message text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  draft public.course_versions;
  preference private.course_generation_preferences;
  turn private.course_generation_turns;
  normalized_message text;
  chosen text[] := '{}';
  multiple_choice boolean;
  true_false boolean;
  both_types boolean;
  follow_up boolean;
  labels text;
begin
  draft := private.lock_course_draft(p_version_id);
  if draft.format <> 'text' or draft.published_at is not null then
    raise exception 'Chat requires an editable text course' using errcode = '42501';
  end if;
  if p_request_key is not null then
    if nullif(btrim(p_message), '') is null or length(p_message) > 2000 then
      raise invalid_parameter_value;
    end if;
    insert into private.course_generation_preferences(version_id) values (draft.id) on conflict do nothing;
    select * into strict preference from private.course_generation_preferences where version_id = draft.id;
    select * into turn from private.course_generation_turns
      where version_id = draft.id and request_key = p_request_key;
    if found then
      if turn.message is distinct from p_message then raise sqlstate 'PT409'; end if;
    else
      if preference.revision is distinct from p_revision then raise sqlstate 'PT409'; end if;
      -- The mock resolves the message against the preference under the draft lock.
      normalized_message := regexp_replace(lower(p_message), '\mtrue[-[:space:]/]+or[-[:space:]/]+false\M', 'true/false', 'g');
      multiple_choice := normalized_message ~ '\m(multiple[-[:space:]]+choice|mcqs?)\M';
      true_false := normalized_message ~ '\mtrue[-[:space:]/]+false\M';
      both_types := normalized_message ~ '\mboth[[:space:]]+(question[[:space:]]+)?(types|formats|choices)\M'
        or normalized_message ~ '^(use[[:space:]]+)?both([[:space:],]+please)?[[:space:]!.]*$'
        or ((multiple_choice or true_false) and normalized_message ~ '\mboth\M');
      follow_up := normalized_message ~ '\m(also|add|as well|too)\M';
      if (multiple_choice or true_false or both_types)
        and normalized_message !~ '\m(not|no|maybe|either|except|without|or)\M'
        and normalized_message !~ '\m(essays?|(short|long)[-[:space:]]+answers?|matching|fill[-[:space:]]+in|coding|numeric|open[-[:space:]]+ended|free[-[:space:]]+response|multiple[-[:space:]]+select|checkbox(es)?)\M'
      then
        if multiple_choice or both_types or (follow_up and 'multiple_choice' = any(preference.types)) then
          chosen := array_append(chosen, 'multiple_choice');
        end if;
        if true_false or both_types or (follow_up and 'true_false' = any(preference.types)) then
          chosen := array_append(chosen, 'true_false');
        end if;
      end if;
      select string_agg(case t when 'multiple_choice' then 'Multiple choice' else 'True/false' end, ' and ' order by t)
        into labels from unnest(chosen) t;
      update private.course_generation_preferences set revision = revision + 1, types = chosen
        where version_id = draft.id returning * into preference;
      insert into private.course_generation_turns(version_id, request_key, revision, message, reply)
      values (draft.id, p_request_key, preference.revision, p_message, coalesce(
        'Use ' || labels || ' in the draft assessment. Review the extraction and select Generate draft when ready.',
        'Choose Multiple choice, True/false, or both for this draft assessment.'
      ));
    end if;
  else
    select * into preference from private.course_generation_preferences where version_id = draft.id;
  end if;
  return jsonb_build_object('revision', coalesce(preference.revision, 0),
    'types', coalesce(to_jsonb(preference.types), '[]'::jsonb),
    'turns', coalesce((
      select jsonb_agg(jsonb_build_object('id', t.request_key, 'message', t.message, 'reply', t.reply) order by t.revision)
      from private.course_generation_turns t where t.version_id = draft.id
    ), '[]'::jsonb));
end;
$$;
