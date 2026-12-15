# Popup conventions (loaded when working under src/popup/)

- **Use Tyler Forge (`@tylertech/forge` web components) for UI.** Thin React wrappers live in `src/popup/components/ui/` (`Button`, `IconButton`, `TextField`, `SelectField`, `Switch`, `Card`, `Dialog`, `Tabs`, `Badge`, `Alert`, `Table`). Check there before writing new markup; add a wrapper (test first, see `forge-ui.test.tsx` / `forge-controls.test.tsx`) rather than using raw `<button>`/`<input>`/`<select>` in views. Wrappers keep a native control inside the Forge host where Forge expects one, so RTL queries by role/label keep working.
- Forge components are registered via side-effect imports in `src/popup/forge.ts` (only import what is used; bundle size matters). Forge CSS is imported in `src/popup/index.tsx`. Forge isn't loaded under Jest — elements are plain unknown tags there.
- `@tylertech/forge-react` is deliberately not used (archived, ESM-only, breaks ts-jest). Create elements with `React.createElement('forge-…')`; pass booleans as `''` or omit; custom events via `useForgeEvent`.
- **Collapsible rows use `Disclosure`** (`forge-expansion-panel` + `forge-open-icon`), not a `Button` — `forge-button` centers its content, so `flex justify-between` classes on it do nothing. **Card padding uses `<Card padding="sm|md|lg">`**, not Tailwind `p-*` (those pad the `forge-card` host *outside* its border); `style.backgroundColor` on `Card` is mapped to `--forge-card-background`. `flex`/`grid` on a `Card` host doesn't lay out its children — wrap them in a div.
- Tailwind is for layout/spacing only. Gaps with no Forge equivalent (e.g. native `type=color`/`type=file` inputs) stay native.
- **Always use shadcn + Recharts for charting.** Forge has no charts; `src/popup/components/ui/chart.tsx` (shadcn `ChartContainer`/`ChartTooltip` over Recharts) is used by `Dashboard.tsx`, `RequestDurationGraph.tsx`, `RequestTimelineGraph.tsx`. New charts follow that pattern.

## Appearance

One fixed light Forge look: no theme picker, custom themes or dark mode. `globals.css` defines one set of shadcn-style CSS variables and maps the `--forge-theme-*` tokens onto them; charts use `--chart-1..5`.
