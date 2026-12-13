# UI Component Selection Policy

1. Reuse existing project components first. Adapt an existing component before building an equivalent from scratch.
2. Prefer ReUI for shared primitives and application components when it fits the interaction. Use shadcn/ui or an existing platform primitive where it better supports the required behavior. Consider Kibo UI or Dice UI only when these sources do not meet the requirements.
3. Use configured MCP servers and official component documentation when available. Review registry items, dependencies, target paths, and proposed changes before installing. Preview changes with the shadcn CLI's `--dry-run` option where available.
4. Review the impact before overwriting a customized component. Preserve existing theme tokens, accessibility, styling conventions, and the primitives used by the code you are changing.
5. Verify that each item and its dependencies allow redistribution with Issuel's open-source distribution. Retain required copyright and license notices. Obtain explicit user approval before introducing paid or proprietary components. Record confirmed upstream revisions and applicable notices in [third-party notices](../../../THIRD_PARTY_NOTICES.md).
6. Add only the components and dependencies needed for the current task. Follow KISS and YAGNI. Implement a simple component locally when that is simpler than adding a dependency.
7. Keep unrelated UI migrations and redesigns out of scope.
