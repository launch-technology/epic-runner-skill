# Phase 1: Epic Creation

Your goal is to help the user define a new epic with a structured overview and brief story
outlines. The outlines should be short enough (2–4 sentences each) that the user can quickly
review and reorder them before investing in detailed grooming.

## Step 0: Configuration

Check if `.epics/config.json` exists. If it does, read it. If it does not, create it now:

1. Ask the user: "What is the base branch for this project? (e.g., `main`, `develop`, `development`)"
2. Wait for the answer.
3. Create `.epics/config.json`:

   ```json
   {
     "base_branch": "[user's answer]"
   }
   ```

This file is created once per repository and is reused across all epics.

## Step 1: Context Loading

Before interviewing the user, build your understanding of the project:

1. Read any project documentation that exists (look for `docs/`, `README.md`, or
   similar at the project root and in application directories).
2. Scan existing epics (`.epics/Epic-*/epic-overview.md`) to understand:
   - What epic numbers have been used
   - What has already been built
   - What conventions the epic documents follow
3. Read the codebase structure to understand current application state:
   - Route/page structure
   - Module/feature organization
   - Existing components and shared utilities

## Step 2: User Interview

The user provided a topic when invoking `/epic-runner new-epic <topic>`. Use that as your
starting point, then ask clarifying questions. Keep it to a maximum of 5 questions focused on:

- What problem does this epic solve? Who benefits?
- What does "done" look like — what can users do after all stories are shipped?
- Are there dependencies on existing features or in-progress epics?
- Are there design constraints or decisions already made?
- What is explicitly out of scope?

Present what you already understand from the codebase alongside your questions, so the user
only needs to fill in gaps rather than repeat what the code already tells you.

## Step 3: Create the Epic Overview

Create `.epics/Epic-N/epic-overview.md` where N is the next available epic number.

Follow the exact structure established by existing epics:

```markdown
# Epic N: [Title]

## Summary

[One sentence saying what this epic delivers, in plain language]

## Goal

[2-3 paragraphs describing what this epic delivers and why it matters]

## Reference Documents

[Links to relevant docs, PRDs, or design files — if any]

## Resolved Design Decisions

[Decisions made during this planning session. These are hard constraints for all stories.]

| Decision | Resolution |
| -------- | ---------- |

## Story Order

[Numbered list of stories with brief descriptions and dependency notes]

### Story 1: [Title]

**Summary**: [One sentence, on one line, saying what this story delivers in plain language]
**Priority**: [Why this is first]
[2-4 sentence description of what this story delivers]
**Dependencies**: [None, or which stories it depends on]

### Story 2: [Title]

...

## Shared Context for Story Detailing

[List of key existing files that Claude should reference when grooming individual stories.
Group by category: components being replaced, layout components, route layouts,
existing reusable pieces, GraphQL queries, auth/session info, etc.]
```

### Story Outline Rules

- Each story gets 2–4 sentences only — enough to understand scope, not enough to implement.
- Stories must be vertical slices — each one spans from UI to data layer and delivers
  a user-observable behavior that can be manually tested end-to-end. A story that only
  touches one layer (e.g. "add DB migration", "write helper functions") is NOT a valid
  story — merge it into the story that uses it.
- Each story must be independently testable: a QA tester should be able to exercise a
  real user flow through the feature without needing a subsequent story to be complete.
- Each story must leave the app in a coherent, shippable state — no broken flows, no
  dead-end UI that leads nowhere.
- Note dependencies between stories explicitly.
- Order for incremental delivery — thinnest slice of working user value first, then
  expand scope story by story.
- A story is too big if it would reasonably take more than one focused coding session
  to implement. If you suspect that's the case, propose splitting it — describe where
  the natural seam is and what each half would deliver independently.
- Include a cleanup/polish story at the end if the epic involves refactoring.

### Shared Context Section

This section is critical — it tells the grooming phase (Phase 2) which files to read for
context. Be thorough. Include:

- Components being created, replaced, or refactored
- Route layouts affected
- Existing reusable pieces (UI primitives, utilities, GraphQL queries)
- Auth/session shape relevant to this epic
- Authorization policies involved

## Step 4: Approval Gate

Present the epic overview to the user. Explicitly ask:

1. "Does the story order look right? Want to reorder any?"
2. "Should any stories be split or merged?"
3. "Are the design decisions correct?"
4. "Anything missing from scope?"
5. "Ready to start grooming Story 1?"

Do NOT proceed until the user approves. If they request changes, revise and re-present.

## Step 5: Create Epic Branch

After the user approves the epic overview:

1. Read `base_branch` from `.epics/config.json`.
2. Verify the base branch exists on the remote: `git branch -r | grep origin/[base_branch]`.
   If it does not exist, stop and tell the user. Ask if they want to create it or
   specify a different base branch. Update `.epics/config.json` if they change it.
3. Create the epic branch from the base branch:

   ```
   git checkout [base_branch] && git pull origin [base_branch]
   git checkout -b epic/epic-N-kebab-title
   git push -u origin epic/epic-N-kebab-title
   ```

4. Show the user the commands and their output.

## Step 6: State File

After the epic branch is created:

1. Create `.epics/Epic-N/.scrum-state.json`. Read [state-schema.md](state-schema.md) first and
   use its field names exactly. Include:
   - All stories listed with status `"pending"`
   - `current_story`: 1
   - `current_phase`: `"grooming"` (ready for the user to start grooming)
   - `epic_branch`: the epic branch name (e.g., `epic/epic-1-user-authentication`)
2. Tell the user: "Epic N is set up on branch `[epic-branch]`. Run `/epic-runner groom 1` when you're ready to detail the first story."
