# Inline canvas

Use inline rendering for one small component with light assets when the chat supports it. Use the board for pages, heroes, photos, Claude or missing inline tools.

## Codex

Follow the Visualize plugin's `mockups.md` for the carousel, Tweak helper and width. Name each variant after its option. Keep IDs in the manifest and reply. Embed system values in the fragment's styles since it cannot load board files. Keep the fragment under 300 KB.

## Save each revision

Use the same board folder, brief and CLI as in SKILL.md. Save each new fragment under a fresh name such as `inline-01.html`, then `inline-02.html`. Point each included option's new round at that fragment with `add` or `round`. Leave earlier files intact so past picks keep their original content.

Run the manifest check. For a successful inline render, inspect each variant in the widget using the same sketch or polish criteria. Skip serving, board screenshots, links and canvas controls. Show the widget with IDs, tradeoffs, a recommendation and any gaps. If the widget cannot be checked or styling or images fail, split the variants into separate HTML files and follow the board checks and handoff.

Ask which variant by name if needed. The carousel position is private to the viewer. Record feedback by option ID and round.
