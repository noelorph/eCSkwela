# Git workflow

Use short-lived branches and focused PRs into `main`. Branch protection and automation need separate setup; they are not assumed here.

## Branches and local work

- Inspect `git status --short`; preserve unrelated work and exclude it from commits. Use an isolated worktree when needed.
- Name branches `<type>/<short-kebab-description>`, such as `fix/completion-race` or `docs/project-standards`. Include the change's necessary tests and documentation.
- With a clean checkout and `origin` configured, begin from the current `main`:

```sh
git fetch origin
git switch main
git pull --ff-only origin main
git switch -c fix/completion-race
```

- Review incoming changes before resolving conflicts. Rebase unpublished work when useful; coordinate before rewriting published history. Never force-push shared/default branches or discard others' edits.
- Follow task authorisation for commits, pushes, PRs, and merges. Repository-setting changes need owner approval.

## Commits

- Use [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/): `<type>(<optional-scope>): <imperative description>`.
- Types: `feat`, `fix`, `docs`, `refactor`, `test`, `perf`, `build`, `ci`, `chore`. Use a useful scope such as `assessments` or `paths`.
- Describe the resulting behaviour; explain reasons, compatibility effects, and requirement or issue references in the body when needed.
- Mark incompatibility with `!` and a `BREAKING CHANGE:` footer explaining migration. Update callers and preserve required records.

```text
fix(learning): prevent duplicate completion records

Keep concurrent completion requests tied to one verified record.
Refs: FR-LEARN-06
```

## Before committing and publishing

1. Review `git diff --stat` and `git diff`; inspect untracked files separately.
2. Run `git diff --check` and applicable [TESTING.md](TESTING.md) checks. Check links for documentation-only edits.
3. Stage reviewed paths with `git add -- path/to/file` (replace the example path). Inspect `git diff --cached --stat`, `git diff --cached`, and `git diff --cached --check`.
4. Exclude secrets, sessions, private uploads, build output, and unrelated work. Include `package-lock.json` with authorised dependency changes.
5. When authorised, publish with `git push -u origin HEAD`. Review the complete PR diff against its base.

## Pull requests and merge

- Use a Conventional Commit title. Describe the problem and resulting behaviour; link requirement IDs, issues, and ADRs.
- Include check outcomes, unverified checks with reasons, compatibility and data effects, and UI evidence when useful.
- Review against [CODING_STANDARDS.md](CODING_STANDARDS.md) and [TYPESCRIPT.md](TYPESCRIPT.md). Check [CI status](TESTING.md#results-and-ci); a green build does not prove unrun tests passed.
- For migrations, provide SQL, target, access and constraint checks, and preservation evidence under [DATA_MODEL.md](../DATA_MODEL.md#migrations-and-version-history). Preserve applied migrations; add a new migration for subsequent changes.
- Obtain maintainer review; agents cannot approve on the maintainer's behalf. Record maintainer self-review when no separate reviewer is available.
- Recheck conflict resolutions and material review edits. Merge after relevant checks pass and critical defects are resolved; prefer squash merge when available.
- Delete merged branches when finished. Undo shared changes with a reviewed `git revert`; assess database recovery separately because reverting code does not reverse those effects.

## References

- [GitHub flow](https://docs.github.com/en/get-started/using-github/github-flow): branches, focused changes, review, and merge.
