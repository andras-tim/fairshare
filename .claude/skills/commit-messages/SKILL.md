---
name: commit-messages
description: How the repo owner likes git commit messages - read this before writing OR amending any commit in this repo. Format is `<area>: <Capitalized subject>` where area is the component path (e.g. lib/calc, ui, test/e2e, ci, AGENTS.md). Bodies are brief bullet lists (`- ...`), not prose paragraphs, because short lists scan faster. A commit that fixes a mistake from an earlier patch MUST reference that patch (short SHA + its subject). Line length: subject up to 220 chars, every other line up to 120. Never add Co-Authored-By or any attribution/sign-off trailer. Use this skill whenever you are about to commit, write a commit message, amend, reword, squash, or fix up history. Trigger on: git commit, commit message, "make a commit", "commit this", amend, reword, fixup, squash, regression fix.
---

# commit-messages - how the owner likes commits

Read this before writing or amending any commit message in this repo.

## Subject line

`<area>: <Capitalized subject>`

- **area** = the component being changed, as a short path: `lib/calc`, `lib/state`, `lib/url`, `lib/i18n`, `lib/qr`, `ui`
  (`src/components/`, `src/App.vue`, `src/store.js`, `src/app.css`), `test`, `test/e2e`, `ci`, `README.md`, `AGENTS.md`, `.claude/plans`.
- One area / one concern per commit. Split unrelated changes.
- Subject may be long (up to 220 chars), but it reads as a title: one statement of what the commit brings (the
  change, or for a doc or plan commit its finding or decision), not a list. Comma-chained findings, numbers and side
  notes go into the body bullets, from line 3 (line 2 stays empty).
  - Not: `lib/calc: Gift overage, split mode, rounding fix, pairwise mode`
  - But: `lib/calc: The gift overage can be split among all families`, the rest as bullets.

Examples:

```
lib/calc: The gift overage can be split among all families
lib/i18n: Fix the Hungarian wording of the settle-up section
test/e2e: Check the URL round trip in a Hungarian browser
```

## Body - brief bullet lists, not prose

Short bullet lists are easier to read and understand than paragraphs. When a
commit needs a body, write one point per line:

```
- what changed, and the why if it isn't obvious
- second point
- third point
```

A subject alone (no body) is fine for trivial changes. Reach for a body when
there's a reason worth recording - and when you do, prefer bullets over a wall
of prose.

## Reference the patch a fix regresses

If the commit fixes a mistake an earlier patch introduced, name that patch so
history is self-documenting. Lead the body with it:

```
Fixup of <short-sha> (<that commit's subject>):

- what was wrong
- how this fixes it
```

Find the offending commit with `git log -S<symbol>` / `git blame` / `git log
--oneline | grep ...` before writing the message - guessing the SHA is worse than
omitting it.

## Line length

- **Subject (first line):** up to **220** chars.
- **Every other line:** up to **120** chars - wrap longer bullets onto a
  continuation line rather than overflowing.

## Never add trailers

No `Co-Authored-By`, no `Signed-off-by`, no tool attribution. Just the message.

## Writing multi-line messages non-interactively

`git rebase -i` / editors don't work non-interactively. Pipe the message in:

```bash
git commit -F - <<'EOF'
lib/calc: Split remainders go to the first wallets in order

Fixup of 1a2b3c4 (lib/calc: Gift pool shares):

- the remainder went to a random wallet, so the link gave different shares on reload
- splitEven() now gives it to the first parts
EOF
```

To reword a non-HEAD commit without `-i`: tag a backup, `git reset --hard
<target>`, `git commit --amend -F -`, then `git cherry-pick` the later commits
back on top. Verify with `git diff <backup> HEAD` (empty = content unchanged).

## Rewriting history safely (folds, amends, reorders)

- **Check the branch tip before you reset.** `git log --oneline -3` first, and back up the current tip
  (`git branch bak-tip HEAD`), so any mistake is one `git reset --hard bak-tip` away.
- **`git cherry-pick` has no `-q`.** Passing it prints the usage text and, under `set -e`, aborts mid-rewrite.
- **Folding new changes into a non-HEAD commit:** back up tip -> stash only the files you're folding -> reset to
  target -> pop -> stage -> `--amend` -> cherry-pick the rest.
- **Stash the specific paths, not the whole tree:** `git stash push -u -- <paths>`.
- **Verify by content:** after the rewrite, `git diff bak-tip HEAD` shows exactly the files you meant to touch (a
  pure reword: empty).

## Validation - always run after git operations

After every new commit, `git show HEAD`; after every rebase or history rewrite, `git log --oneline --graph -30`.
