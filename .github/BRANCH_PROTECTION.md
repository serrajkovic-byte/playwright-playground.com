# Branch protection and pull request policy

<<<<<<< HEAD
This file documents repository policy. The workflow files validate branch
names and run CI; they do not enable GitHub repository rules. A repository
administrator must configure the protection settings in GitHub.

## Branch names

Name team branches using:
=======
## Branch names

Use `PW_playground_Name`, replacing `Name` with a non-empty name without `/`.
For example:

- `PW_playground_Ana`
- `PW_playground_Team`
>>>>>>> origin/main

```text
PW_playground_Name
```

Replace `Name` with your name. Examples:

- `PW_playground_Srdjan`
- `PW_playground_Gjore`

`.github/workflows/branch-policy.yml` checks this format on pull requests.
Names must start with `PW_playground_`, followed by a letter and then letters,
digits, underscores, or hyphens. Rename nonconforming branches before opening
a pull request. The CI workflow also runs for pushes to `PW_playground_*`
branches.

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
type checking, browser installation, and the Playwright test suite. The branch
policy check runs on pull requests and validates the source branch name.

## Repository access

Inviting contributors is separate from branch protection. A repository
administrator should invite the intended seven team members and Gjore, then
confirm their access in **Settings > Collaborators and teams**. Do not record
personal invitation status or access tokens in this file.
