# Markdown editing and draft recovery

GitHub stores issue and comment Markdown. The shared Tiptap editor accepts a controlled Markdown string and supports rich text and exact source editing.

## Safe mode switching

Opening the editor or switching modes leaves the controlled source unchanged. Rich mode is available when the original source and the serialized Markdown preserve the same semantics. Supported constructs include nested lists and task lists, tables, code fences with languages, links, and images. GitHub alerts, raw HTML, footnotes, and reference links may require source mode. A rejected rich edit leaves the last safe source available for editing.

`src/lib/markdown-safety.ts` checks supported syntax and compares Markdown structures. The editor checks the rich transaction before committing it. Clipboard Markdown and rendered links or images use the existing safety rules. Editing raw HTML in source mode preserves the text while rendered HTML remains inert.

## Save and conflict handling

Saving an existing description submits the complete body and the expected GitHub baseline. Opening the editor captures that baseline once. Refetching the detail cannot replace local edits. Typing, switching modes, and canceling leave GitHub unchanged.

The API serializes issue writes within the service process and rereads the provider body before writing. A matching submitted body confirms a previous write. A changed baseline reports a conflict while preserving the local edit. Force Save requires confirmation and compares against the remote body shown in the conflict. A second remote change can produce a new conflict. The GitHub read and write are separate operations, so an external edit can still occur between them.

If a write result is uncertain, the client checks GitHub before treating it as successful. Canceling a dirty edit requires confirmation, then refreshes the detail without a write. A refresh failure leaves the last loaded issue available. Existing comment edits use explicit Save and Cancel. Deleting an owned comment requires confirmation.

## Draft lifetime

Unsent new issue and new comment drafts persist in IndexedDB in the current profile and origin. Keys include GitHub user and repository. Comment drafts also include the issue number. Confirmed submission or explicit discard clears the matching draft. Existing description and comment edits live in the current page and use unsaved-change guards. Reloads or crashes can lose those page-only edits.
