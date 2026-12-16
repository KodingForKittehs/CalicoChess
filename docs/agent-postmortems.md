# Agent post-mortems

Before wrapping up a non-trivial task, take a short, evidence-based look at what could make a similar task smoother next time. This is a learning pass, not a requirement to write a report after every routine change.

## Review

- **Environment:** Were required runtimes, packages, browsers, and tools already available? Check the repository and environment instructions first; verify availability before installing anything. Install or restore dependencies only after a manifest change or when a required package/tool is actually missing. A browser binary may need separate installation even when Playwright is present.
- **Verification:** Did a check fail, get skipped, or give misleading output? Identify the exact cause, distinguish an environment/repository issue from a code regression, and report unresolved failures plainly. Continue independent checks when a preceding check blocks the standard script.
- **Documentation:** Did implementation or established behavior disagree with docs, or did the work reveal a missing setup, testing, or workflow instruction? Update the smallest relevant guide or spec when the information is durable and verified.
- **Design decisions:** Did the work make a consequential decision about architecture, persistence, data formats, or user-facing workflows? Record its rationale in a new ADR and update affected specs. Do not create an ADR for routine implementation choices.
- **Reusable skills:** Would the task benefit from a repeatable, bounded procedure with stable inputs and outputs? Consider a skill when the workflow is likely to recur; do not create one for a one-off task or use a skill to duplicate concise repository documentation.

## Capture useful learning

Make a documentation or configuration change when it prevents a likely repeat of the problem. Keep it actionable and in the canonical location: project instructions for agent-wide repository rules, `TESTING.md` for test setup and commands, specs for current behavior, and ADRs for historical design rationale. Avoid adding session-specific logs, speculative guidance, or duplicate instructions.

When no durable change is justified, carry the finding into the task handoff as a concise limitation or verification note. Do not claim a blocked or skipped check passed.
