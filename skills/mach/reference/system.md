# System

Turn a kept round into a design system on the board. The mock is evidence, not the standard: nothing from it is official until the reviewer keeps the System row.

Start only on a request such as `$mach system`, "create design system" or "make a design system from 01/2". Never start it as a side effect of a mock, a revision or a build.

## First pass

1. **Pick the source.** Use the round the reviewer names. Otherwise use the one kept round. With several kept rounds and no name, ask which one.
2. **Audit.** `node "$M" audit "$D" 01/2`. It writes `system/audit.md`: every colour, font, size, gap, radius, shadow, duration, easing and breakpoint the round uses, with counts and near duplicates. Read that file, not the round's whole source.
3. **Critique.** Follow the selected brand. Compare the audit with [typography](typography.md), [layout](layout.md), [color](color.md) and [motion](motion.md) where decisions remain open. Trace each proposed role to its actual use. Check contrast on real surfaces. Similar values can serve different purposes. Leave unsupported roles open.
4. **Propose.** Write the tightened system to a new file, `system/tokens-r1.css`. Give every proposal round its own file, so earlier rounds keep showing what they proposed.
   - Put the tokens in `:root`. A file header comment outside the block becomes the page's intro.
   - Start each section with a comment after a blank line, such as `/* Colour. Two neutrals and one accent. */`. The first sentence is the section title, the rest its note.
   - A comment on a token's line, or right above it, is that token's note. Say why it exists or what it replaced: `/* merges #a84e35 and #a94f36 */`.
   - Keep `@font-face` rules and asset paths working from the file's folder.
   - Values that appear once stay out unless they are part of a scale.
5. **Show it.** `node "$M" sheet "$D" --tokens system/tokens-r1.css --from 01/2 --logo system/logo.svg --note "Colours 30 → 12, font sizes 36 → 7, gaps 44 → 9"`. Give before → after per kind, never one total against another. Pass the logo the source round shows, as a path in the board folder; later rounds keep it. The first call adds the System row, labelled **S**, above the options. The page groups tokens by your section comments, draws a specimen for each kind, shows contrast against the darkest and lightest colours in each section, and copies `var(--name)` on click.
6. **Check the page against the source round's CSS before you hand it off.** Read the files, do not open a browser. The System page must look like the site it came from, not a generic token list.
   - **Brand at the top.** The logo shows in the rail. Pass `--logo`.
   - **Real fonts.** The tokens file's `@font-face` rules load from its folder, and type samples render in the system's first font.
   - **Type looks like the site.** Big sizes show with the heaviest weight, tightest tracking and tightest leading; small sizes with the lightest weight and loosest leading. So the proposal needs weight, tracking and leading tokens for both headings and body. Compare those tokens with the source round's `h1`, `h2` and body rules. If the tokens would set headings looser, lighter or plainer than the source, fix the tokens, not the page.
   - **Counts read plainly.** Give before → after per kind in the note and the intro, such as "Colours 30 → 12, font sizes 36 → 7". Never one total against a different total.
   - **Motion explains itself.** Easing shows a labelled curve and a dot racing a steady one. Durations show a dot that crosses in that time.
   - **Nothing blank.** Every token card has a specimen. A blank card means the page could not tell the token's kind; rename it in the usual pattern (`--w-bold`, `--t-title`, `--tracking-display`) or add a note.
7. [Finish the batch](../SKILL.md#finish-a-batch) with the printed round, then give the link `…#S/1`. Summarise in a few lines: before → after for each kind, and the biggest merges. Invite comments, then stop.

## Revisions

For feedback on the System row, read it with `summary "$D" --only S`. Copy the latest tokens file to the next name, change only what was asked, and run `sheet` again with the new file. The new round takes the old one's place. Never edit the file an earlier round points to.

## Keep

Keep on a System round approves those tokens. Then, and only then:

1. Copy the kept round's tokens file to `system/tokens.css` and record it with `node "$M" system "$D" system/tokens.css`. Later mocks on this board use it.
2. Report that the system is approved. Moving it into the project (tokens file, `DESIGN.md`, a `/system` route and a check) is a separate build. Do it only when asked, with the project's own workflow.

## Reusable patterns

For requested component extraction, identify repeated purpose and behavior, the closest existing component and its specific gap. Show a representative use, relevant states and accessible defaults. Propose the smallest useful change in the existing catalog. Migrate only approved uses during a build.

## Scope

- No automatic rewrite of the mock rounds onto the new tokens.
- No second System row. One board has one.
- No tokens from a cut or open round unless the reviewer names it.
