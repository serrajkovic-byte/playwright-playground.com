# Branch protection and pull request policy

This file documents repository policy. The workflow files validate branch
names and run CI; they do not enable GitHub repository rules. A repository
administrator must configure the protection settings in GitHub.

## Branch names

Use `PW_playground_Name`, replacing `Name` with a name that starts with a
letter. Names may contain letters, digits, underscores, and hyphens, but not
slashes. Examples:

- `PW_playground_Srdjan`
- `PW_playground_Gjore`
- `PW_playground_Ana`

`.github/workflows/branch-policy.yml` checks this format on pull requests.
Rename nonconforming branches before opening a pull request. The CI workflow
runs on pull requests rather than feature-branch pushes to avoid duplicate runs.

## Configure protection for `main`

In GitHub, open **Settings > Rules > Rulesets** (or **Settings > Branches** on
repositories using classic branch protection) and create a rule targeting
`main`. Configure these requirements:

1. Require a pull request before merging.
2. Require at least one approving review and dismiss stale approvals when new
   commits are pushed.
3. Require the branch to be up to date before merging.
4. Require these status checks:
   - `test` from the **Playwright CI** workflow (`.github/workflows/ci.yml`)
   - `Validate feature branch name` from the **Branch policy** workflow
     (`.github/workflows/branch-policy.yml`)
5. Block force pushes and branch deletion.

GitHub may show a status check as selectable only after it has run at least
once. Open a pull request to trigger both workflows, then select the checks in
the protection rule. Confirm the ruleset is active and applies to `main`.

The Playwright CI `test` job runs `npm ci`, lint, formatting checks, TypeScript
type checking, and local script tests. The separate `live-smoke` job runs
Chromium smoke tests against the demo site; `generate-baseline` runs the visual
baseline workflow. Leave those live-site jobs optional if rate limiting should
not block merges. The full suite runs separately in regression. The branch
policy check runs on pull requests and validates the source branch name.

An administrator must verify the active ruleset requires the `test` and
`Validate feature branch name` checks, and does not require `live-smoke` or
`generate-baseline`. This allows merges without passing live-site checks; those
checks still run and report failures.

## Repository access

Inviting contributors is separate from branch protection. A repository
administrator should invite the intended seven team members and Gjore, then
confirm their access in **Settings > Collaborators and teams**. Do not record
personal invitation status or access tokens in this file.
