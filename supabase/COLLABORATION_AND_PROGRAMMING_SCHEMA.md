# StudentOS — Collaboration & Programming Hub Schema Guide

## Inspection Finding (Pre-Migration)
Before adding migrations `0009` and `0010`, the repository contained migrations `0001` through `0008` only. None of the following tables existed in local migrations, docs, or `src/types/database.ts`:
- `collaboration_teams`
- `collaboration_team_members`
- `collaboration_team_invitations`
- `programming_languages`
- `programming_topics`
- `code_snippets`
- `coding_practice_logs`

Because no live Supabase credentials are present in this environment, verify these table definitions against your live Supabase project **before** running `0009` or `0010`. Both migrations use `CREATE TABLE IF NOT EXISTS` and `ON CONFLICT DO NOTHING` so they do not drop, overwrite, or destroy existing data.

## Migration 0009 — Collaboration Hub
Creates / aligns:
- `public.collaboration_teams`
- `public.collaboration_team_members`
- `public.collaboration_team_invitations` (column-level `SELECT` intentionally omits `token_hash`)
- `public.collaboration_team_activity`

### Security model
- Membership & ownership checks use non-recursive `SECURITY DEFINER` helpers (`is_team_member`, `is_team_owner`, `current_user_email`) with locked `search_path = public`.
- Invitation tokens are generated and SHA-256 hashed inside `create_team_invitation()` and are never returned or readable by any browser role.
- Invitations are matched strictly by `lower(invitee_email) = current_user_email()` inside `get_my_pending_invitations()` and `respond_team_invitation()`.
- Shared study progress (`get_team_shared_study_progress`) exposes only aggregated `overall_study_progress` metrics to fellow team members. Individual assignments, notes, and exams remain strictly private.

## Migration 0010 — Programming Hub
Creates / aligns:
- Catalog tables (read-only for authenticated users): `programming_languages`, `programming_topics`, `programming_problems`
- User-owned tables (`auth.uid() = user_id` RLS): `programming_topic_progress`, `code_snippets`, `coding_practice_logs`
- Idempotent seed data for 4 languages (`JavaScript`, `Python`, `Java`, `SQL`), 12 learning topics, and 8 practice problems.

## Migration 0011 — Collaboration Leader Role & Programming Resources
Additive upgrade applied after `0009` and `0010` (preserves all existing data):
- Widens Collaboration Hub roles to `'owner'`, `'leader'`, and `'member'`.
  - **Owner**: edit/archive/delete team, invite leaders or members, revoke any invite, remove leaders or members, change member roles (`leader` ↔ `member`).
  - **Leader**: invite members, view/revoke pending member invitations, remove regular `member`s, leave team.
  - **Member**: view team details, teammates, activity, and shared study progress; leave team.
- Adds `public.update_team_member_role(p_team_id, p_member_user_id, p_new_role)` (owner-only) and replaces `public.create_team_invitation` to accept `p_role` (drops legacy 3-arg signature to prevent PostgREST ambiguity).
- Adds `public.programming_topics.resources jsonb NOT NULL DEFAULT '[]'::jsonb` and populates curated HTTPS docs links idempotently for the 12 starter topics.

### Rollback
Each migration ends with a commented rollback block that can be run manually if reverting the new objects.
