---
title: "Exposed Git History Recovery"
summary: "Use this guide when OtaMaps credentials or dotenv files have reached GitHub history and the repository needs a coordinated rewrite, provider rotation, GitHub Support purge, and collaborator cleanup."
topics: [guides, deployment, security, configuration]
sources:
  - id: git-ignore
    type: file
    path: .gitignore
  - id: eas-ignore
    type: file
    path: .easignore
  - id: history-rewrite-session
    type: conversation
    path: /Users/renesaarikko/.codex/sessions/2026/08/24/rollout-2026-08-24T14-55-42-01a033a0-5b86-7fa3-bd3b-30837c957990.jsonl
  - id: github-sensitive-data-removal
    type: web
    url: https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository
---

# Exposed Git History Recovery

Use this guide when a real credential, dotenv file, signing secret, or provider token has reached the pushed OtaMaps Git history. The August 24, 2026 recovery rewrote the public writable branches and `v0.0.1`, verified a fresh clone, and still left GitHub-managed pull-request refs pointing at old objects until GitHub Support could purge them [@history-rewrite-session]. A completed recovery therefore has four separate outcomes: rewritten reachable repository refs, revoked or rotated exposed provider credentials, GitHub-side removal of pull-request refs and cached views, and collaborator cleanup so old clones do not reintroduce the commits [@history-rewrite-session] [@github-sensitive-data-removal].

This guide belongs with [deployment guides](../deployment) because exposed build and runtime credentials affect the same provider-controlled surfaces as EAS, Mapbox, SumUp, Supabase, and server deployment. Use [runtime and build config](../../reference/configuration/runtime-and-build-config) to identify which public environment variables are expected in the client and which values must stay out of committed history. Use [EAS production build](eas-production-build) before the next native upload, because Git cleanup does not prove the EAS archive excludes local dotenv files and signing material [@eas-ignore].

## Immediate Boundary

History rewriting does not invalidate credentials that were already exposed. In the August 24 incident, the handoff explicitly required rotation or revocation of both Mapbox secret tokens and the SumUp secret after the rewrite passed, because those providers remain the authority for whether leaked tokens can be used [@history-rewrite-session]. Treat provider rotation as a parallel incident task, not as a cleanup step that waits for GitHub object garbage collection.

Separate public client config from secrets before editing history. OtaMaps intentionally exposes some `EXPO_PUBLIC_*` values through the Expo client bundle, but a local `.env` or secret-looking provider key in Git history is a repository exposure even if the app also has public build-time values documented elsewhere [@history-rewrite-session]. `.gitignore` excludes local dotenv files while keeping `.env.example` trackable, and `.easignore` excludes the same dotenv files plus local signing/build artifacts from EAS upload archives [@git-ignore] [@eas-ignore]. After removal, verify both that `.env` is absent from reachable history, that the EAS archive scan still excludes local credentials, and that the active build configuration contains only intended public values [@history-rewrite-session] [@eas-ignore].

## Rewrite And Verify

Run the rewrite from a dedicated clone or temporary worktree and preserve all active public refs that should survive. The August 24 run finished with public heads for `claude/add-claude-documentation-FSjTf`, `codex/otawilma-full-integration`, `codex/release-0.4.0`, `liquidass`, `main`, plus tag `v0.0.1`; the final verification also noted that concurrent lunch-shift PR work was preserved [@history-rewrite-session]. Do not collapse or delete active work simply to simplify the rewrite.

After force-pushing rewritten refs, verify from a fresh clone rather than only from the rewrite worktree. The accepted verification for the August 24 run checked that writable branches and tags contained no targeted secret patterns, `.env` was absent from reachable history, local and GitHub `main` matched at `5dd68f0`, and TypeScript, lint, and 40 targeted tests passed [@history-rewrite-session]. Keep the validation scoped to the incident: secret-pattern scans and `.env` history checks prove cleanup, while TypeScript, lint, and targeted tests prove the preserved branches still build enough for the touched work [@history-rewrite-session].

## GitHub Support Purge

Expect GitHub-managed pull-request refs to survive a normal branch and tag rewrite. In the August 24 recovery, `refs/pull/1/head` and `refs/pull/2/head` still exposed the old objects after all writable public branches and `v0.0.1` were rewritten [@history-rewrite-session]. GitHub's sensitive-data procedure says that old commits can remain reachable through cached views and pull requests after a force-push, and that GitHub Support is the path for removing cached views, pull-request references, and server objects on GitHub.com [@github-sensitive-data-removal].

Prepare the Support ticket with exact repository and rewrite metadata. The August 24 handoff used repository `otamaps/otamaps-app`, affected PRs `#1` and `#2`, first changed commit `9e3a2a9d6739991f6d9f59e50dacf496ec4ebcf5`, and noted that LFS was not used [@history-rewrite-session]. Include the affected PR numbers because GitHub Support needs to dereference or delete those pull-request refs separately from ordinary heads and tags [@history-rewrite-session] [@github-sensitive-data-removal].

## Collaborator Cleanup

Coordinate with collaborators after the rewrite. GitHub's sensitive-data guide warns that old commits may still exist in clones, forks, direct SHA links, cached views, and pull requests, and says other clones must be cleaned separately because GitHub cannot remove objects from users' local repositories [@github-sensitive-data-removal]. For OtaMaps, tell collaborators to re-clone or rebase onto the rewritten history and not merge old branches that still contain the exposed objects [@history-rewrite-session].

Do not close the incident only because GitHub heads and tags look clean. The durable close condition is: providers have revoked or rotated the exposed secrets, fresh-clone scans pass for writable refs, GitHub Support has purged the affected PR refs and cached views, and collaborators have been told how to avoid pushing old objects back [@history-rewrite-session] [@github-sensitive-data-removal].
