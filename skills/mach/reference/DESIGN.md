# Mach design guide

Use the [ground rules](../SKILL.md#ground-rules) and [UX reasoning](ux-reasoning.md) under every brand. Match the supplied frame, approved project patterns and voice. For each open decision, read only the relevant section below. Skip unrelated guides and reuse evidence for unchanged work.

## Choose a guide

| Decision | Use |
| --- | --- |
| First useful result, onboarding, empty states, help, before and after | [UX reasoning](ux-reasoning.md) |
| What to show together, images, density, reflow, tables, print or email | [Layout](layout.md) |
| Text roles, fonts, legibility and wrapping | [Typography](typography.md) |
| Palette, status, data and theme contrast | [Color](color.md) |
| Labels, consequences, errors and translated content | [Copy](copy.md) |
| Inputs, menus, permissions, dismissal, recovery and touch | [Interaction](interaction.md) |
| Transitions, feedback, ambitious effects and reduced motion | [Motion](motion.md) |
| Names, keyboard, assistive technology, zoom and contrast | [Accessibility](accessibility.md) |
| Working HTML, shared utilities, simulated state and complex rendering | [Technical choices](technical.md) |
| Responsiveness to input, loading and measured performance | [Performance](performance.md) |
| iOS, Android, resizing, platform conventions and device limits | [Native apps](native.md) |

## Choose the approach

- Identify what the person needs to do, understand, compare or experience. Read a neighboring screen and trace its type, spacing, controls and assets to the source. Keep project defaults unless the request changes them.
- For a supplied frame, match the same region at the same size first. Translate geometry into responsive constraints. Separate artwork from live text and controls. Mark estimates and missing references.
- Without an established identity, choose a direction from the product and audience. State the assumption. Explore a new identity only on request.
- For an open comparison, change the information order, composition or interaction for a specific reason. Build each alternative from the same brief. Share only fixed foundations. For a focused comparison, hold everything outside the requested variable steady.
- Make the central action work with local sample data. Show the result and way back. Never submit real data to demonstrate a mock.

## Creative directions

Use [explore](explore.md) for new work and [iterate](iterate.md) for a saved round. Apply each direction within the requested area. Keep the task, brand and approved details intact.

- **Boost** draws attention to what matters most. Give one element more weight through scale, contrast or placement.
- **Soften** reduces competing accents, heavy borders or distracting movement. Keep actions, status and focus easy to see.
- **Fun** adds a playful detail in the copy, artwork or interaction. Let people continue without waiting for it.
- **Wildcard** tries an unexpected composition or interaction that serves the same goal. For an ambitious effect, keep a simple fallback and flag the implementation cost.

For `/mach explore boost, soften and wildcard for the event page`, show three alternatives. For `/mach fun 02` or `/mach iterate 02 soften the header and make the confirmation fun`, make one revision.

For a [wildcard](technical.md#ambitious-ideas), name the benefit, fallback, device risk and cost. A different palette on the same composition rarely tests a different idea. For [fun](motion.md#feedback), keep serious or irreversible steps plain.
