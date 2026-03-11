# css-class-positions

A fast, zero-dependency scanner that finds where CSS classes are defined in any stylesheet — CSS, SCSS, Less, Sass, Stylus, SugarSS. No AST or parser needed.

> [!NOTE]
> For CSS-like _file formats_ with `.className` selector syntax. CSS-in-JS (styled-components, Emotion, etc.) is not supported.

## Install

```bash
npm install css-class-positions
```

## Usage

```ts
import { cssClassPositions } from 'css-class-positions'

const positions = cssClassPositions(`
.button { color: red; }
.header { color: blue; }
`, { fileName: 'style.module.scss' })

positions.get('button') // { line: 2, column: 1 }
positions.get('header') // { line: 3, column: 1 }
```

Returns a `Map<string, Position>` of decoded class name → 1-based position of the `.` character. Records the first occurrence of each class (the definition site).

## Why

CSS tooling like [CSS Modules](https://github.com/css-modules/css-modules) knows _which_ class names exist in a file, but not _where_ they're defined. That position data is needed for source maps and IDE go-to-definition. Getting it normally requires a full AST parse — and every preprocessor needs its own parser.

This module does it with a single O(n) scanner. No AST, no dependencies, every syntax. It skips the many places where `.identifier` appears but isn't a class selector — comments, strings, URLs, at-rule headers, property values, Less mixins, preprocessor interpolation — so only real definitions are returned.

## Benchmarks

PostCSS only handles CSS — each additional syntax needs its own plugin (`postcss-scss`, `postcss-less`, `postcss-sass`, `postcss-styl`, `sugarss`), and you have to detect which one to use per file. This module handles all of them with one function.

| | css-class-positions | PostCSS approach |
| :--- | ---: | ---: |
| Install size | **36 KB** (0 deps) | 976 KB+ (core + syntax plugins) |
| Syntaxes | All, auto-detected | 1 per plugin, manual selection |

| Input | css-class-positions | PostCSS `parse()` + `walkRules()` |
| :--- | ---: | ---: |
| CSS, 50 classes | 52 µs | 111 µs (**2.1x** slower) |
| CSS, 500 classes | 478 µs | 1.16 ms (**2.4x**) |
| CSS, 5000 classes | 4.9 ms | 12.6 ms (**2.6x**) |
| SCSS, 50 classes | 107 µs | 237 µs (**2.2x**, via postcss-scss) |
| SCSS, 500 classes | 1.08 ms | 2.60 ms (**2.4x**) |
| Less, 50 classes | 81 µs | 501 µs (**6.2x**, via postcss-less) |

<sub>[mitata](https://github.com/evanwashere/mitata), Apple M2 Max, Node 24.11.1. Run `pnpm bench` to reproduce.</sub>

## API

### cssClassPositions(css, options?)

- `css` `string` — CSS source text
- `options.fileName` `string` — file path (used to infer syntax from extension)
- `options.lineComments` `boolean | 'auto'` — whether `//` is a comment (default: inferred from `fileName`, or `'auto'`)
- Returns `Map<string, Position>`

#### fileName

Pass the file path and the scanner configures itself:

| Extension | `//` handling |
| :--- | :--- |
| `.css` | data (not a comment) |
| `.scss` `.less` `.sass` `.styl` `.sss` | line comment |
| other / not set | heuristic |

#### lineComments

Override `//` handling explicitly. This is the main cross-syntax ambiguity: `//` is data in CSS but a comment in SCSS/Less/Sass/Stylus.

- `false` — never a comment
- `true` — always a comment
- `'auto'` — heuristic (comment unless it looks like a URL path)

#### Position

```ts
type Position = {
    line: number // 1-based
    column: number // 1-based, UTF-16 code units (matches VS Code, source maps, LSP)
}
```

<details>
<summary>What the scanner skips</summary>

The scanner identifies `.className` patterns while skipping all non-selector contexts:

- Block comments (`/* ... */`) and line comments (`// ...`)
- Strings (`"..."` and `'...'`)
- URL functions — `url()`, `url-prefix()`, `domain()`, `regexp()`
- At-rule headers — `@layer`, `@supports`, `@scope`, `@container`, `@when`/`@else`, `@document`, `@nest`, `@import`, `@apply`, `@variant`, `@custom-selector`, `@custom-variant`
- `@extend` / `@extends` references (SCSS, Sass, Stylus)
- `:export { }` blocks (CSS Modules)
- `:extend()` arguments (Less)
- Attribute selectors (`[data-type=.foo]`)
- Property values (backward look detects `:` before `.`)
- Less mixin calls (`.name()`, `.name;`) and definitions (`.name() { }`)
- Less variable assignments (`@var: value;`) and detached rulesets (`@var: { ... };`)
- Preprocessor interpolation — `#{}` (SCSS), `@{}` (Less), `-{var}` (Stylus)

Identifiers are decoded per the [CSS spec](https://drafts.csswg.org/css-syntax-3/#consume-name), including hex and character escape sequences.

</details>

## Sponsors

<p align="center">
	<a href="https://github.com/sponsors/privatenumber">
		<img src="https://cdn.jsdelivr.net/gh/privatenumber/sponsors/sponsorkit/sponsors.svg">
	</a>
</p>
