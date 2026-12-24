# Easy Album — Variable-Based SCSS Design System

Implements the **Editorial Modern** design standard (Deep Burgundy `#800020`, warm neutral surfaces, `Plus Jakarta Sans` + `Instrument Sans` + `Spline Sans Mono`, `tabular-nums`, light & dark themes, and strict `4px`/`8px` spacing rhythm).

## File Structure

| File | Purpose |
| --- | --- |
| `_tokens.scss` | Primitive & scale Sass variables (`$ea-*`), light/dark color maps, typography map, spacing, radii, shadows, motion, breakpoints, z-index |
| `_themes.scss` | Emits semantic CSS custom properties (`--ea-*`) for `:root` / `[data-theme="light"]` and `[data-theme="dark"]` |
| `_mixins.scss` | Reusable Sass mixins: `type-scale()`, `tabular-nums`, `focus-ring()`, `card-surface()`, `transition-state()`, `button-base`, `respond-up()`, `extension-viewport` |
| `_typography.scss` | Utility classes matching the spec (`.ea-display-lg`, `.ea-headline-lg/md/sm`, `.ea-title-lg/md`, `.ea-body-lg/md/sm`, `.ea-label-lg/md/sm`, `.ea-mono-sm`, `.ea-tabular`) |
| `_components.scss` | Reusable `.ea-*` classes for **Buttons**, **Badges**, **Cards**, **KPI Cards**, **Form Controls**, **Drawers**, **Modals**, **Tables**, **Page Header**, and **Empty States** |
| `_index.scss` | Barrel file forwarding tokens + mixins for component-level SCSS |

## Using in Any Angular Component SCSS

```scss
@use '../../../../styles/index' as ea;

.my-panel {
  @include ea.card-surface;
  padding: ea.$ea-space-lg;

  &__amount {
    @include ea.type-scale('headline-md');
    @include ea.tabular-nums;
    color: var(--ea-primary);
  }
}
```

## Using Dark Mode

Set `data-theme="dark"` on `<html>` (or any container) to switch all `--ea-*` CSS custom properties and Tailwind `ea-*` utility classes automatically without changing component styles.
