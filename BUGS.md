# BUGS

Shared repro harness:

```ts
import { cssClassPositions } from './src/index.ts'

console.log([...cssClassPositions(input).entries()])
```

## BUG-004 — UTF-16 column counting

- Status: `by design`
- Severity: `n/a`
- Repro:

```ts
const input = '😀 .real {}'
```

- Expectation: `.real` at column 3 (character-based).
- Actual: `.real` at column 4 (UTF-16 code unit-based).

### Why this is by design

JavaScript strings are UTF-16. Every tool in the JS ecosystem uses UTF-16 offsets:

- **VS Code** — `Position.character` is UTF-16
- **Source maps** — column offsets are UTF-16
- **TypeScript** — all position APIs are UTF-16
- **LSP** — `positionEncoding` defaults to UTF-16

If we switched to codepoint-based columns, every consumer would need to convert back to UTF-16 to use the positions with any standard tool. The current behavior is the correct choice for the JS ecosystem.

### If you still want codepoint columns

The fix would be straightforward in `advance()` — use `codePointAt` and skip 2 code units for astral characters while only incrementing column by 1. But this should be opt-in (e.g. an options parameter) to avoid breaking the default behavior.

---

## BUG-039 — Stylus `{var}` interpolation without `-` prefix

- Status: `known limitation`
- Severity: `low`
- Repro:

```ts
const input = "bar = 'x'\n.foo{bar}\n  color red\n.foo\n  color blue"
```

- Expectation: `.foo{bar}` is a Stylus-interpolated selector, so the real `.foo` rule on line 4 should win.
- Actual: `foo` is recorded from line 2, column 1.

### Why this won't be fixed

`.foo{bar}` is structurally identical to `.foo{color:red}` in CSS/SCSS/Less. Fixing the general case requires a `syntax: 'stylus'` mode.

---

## BUG-076 — Less namespace containers are treated as real selectors

- Status: `known limitation`
- Severity: `low`
- Repro:

```ts
const input = '.ns { .mixin() { color:red; } }\n.ns {}'
```

- Expectation: `.ns { .mixin() { ... } }` is a Less namespace container, so the later real `.ns {}` on line 2 should win.
- Actual: with `fileName: 'x.less'`, the scanner records `ns` from line 1, column 1.

### Why this won't be fixed

`.ns { .mixin() { ... } }` is structurally identical to a regular CSS rule. In Less, `.ns` IS a selector — it defines the namespace scope. Distinguishing namespace containers from selectors requires full Less parsing.

---

## BUG-078 — Less mixin calls do not continue to next-line `;` or `}`

- Status: `known limitation`
- Severity: `low`
- Repro:

```ts
const input = '.button { .mixin()\n; }\n.mixin() { color:red; }\n.mixin {}'
```

- Expectation: `.mixin()\n;` is a valid Less mixin call, so the real `.mixin {}` on line 4 should win.
- Actual: with `fileName: 'x.less'`, the scanner records `mixin` from line 1, column 11.

### Why this won't be fixed

Adding `;` as a newline continuation token is unsafe — `.card\n;` in Sass/Stylus would be misidentified as a mixin call. The single-line form `.mixin();` works correctly.

---

## BUG-083/097 — Arbitrary token streams in declaration values can shadow selectors

- Status: `known limitation`
- Severity: `low`
- Repro:

```ts
const input = '.card { --x: foo(data:text/css;charset=UTF-8,.x{}); }\n.x {}'
```

- Expectation: the `.x{}` token sequence is part of a declaration value, so the real `.x {}` on line 2 should win.
- Actual: the scanner records `x` from line 1, column 46.

### Why this won't be fixed

Custom properties and regular declarations can contain arbitrary functional token streams. Distinguishing `.x{}` as value data from a real selector would require tracking declaration/value context, which is outside the scanner's context-free design.

---

## BUG-086/087/089/108/110 — `lineComments: true` treats `//` as comment inside non-URL functions

- Status: `known limitation`
- Severity: `low`
- Repro:

```ts
const input = '.icon { background: image(http://a//b.png); }.button {}'
```

- Expectation: with `lineComments: true`, `//` inside `image()` should be URL data.
- Actual: `//` is treated as a comment, swallowing `.button`.
- Works correctly in `auto` mode (paren depth suppression) and `false` mode.

### Why this won't be fixed

`lineComments: true` means `//` is always a comment — this is needed for SCSS `selector(.foo >// comment)`. But `image(http://a//b.png)` needs `//` as data. Without function-name awareness, these are fundamentally opposed. In valid CSS, URLs inside `image()` should be quoted: `image("http://a//b.png")` — quoted URLs work correctly in all modes. Use `auto` (default) or `false` for unquoted URLs in non-`url()` functions. The same limitation affects Less variable values, `:export` values, and at-rule headers.

---

## BUG-098 — Newline-split Less namespace chains require `fileName: '.less'`

- Status: `known limitation`
- Severity: `low`
- Repro:

```ts
const input = '.button { .ns\n.mixin(); }\n.ns { .mixin() { color:red; } }\n.ns {}'
```

- Expectation: `.ns\n.mixin()` is a valid Less namespace call, so the first real `.ns` should be the namespace block on line 2.
- Actual: without `fileName: 'x.less'`, the scanner records `ns` from line 1, column 11. With `fileName: 'x.less'`, it returns the expected line 3 occurrence.

### Why this won't be fixed

Continuing `.ns` across a newline is Less-specific and conflicts with Sass/Stylus nested-selector shapes. The scanner only enables that continuation when the caller identifies the input as Less.

---

## BUG-100 — `auto` mode still misreads SCSS `//` comments that contain `)`

- Status: `known limitation`
- Severity: `low`
- Repro:

```ts
const input = '@supports selector(.foo >// keep )\n  .bar\n) { .real {} }\n.bar {}'
```

- Expectation: in SCSS, `// keep )` is a line comment, so the real `.bar {}` on line 4 should win.
- Actual: default `auto` mode records `bar` from line 2, column 3. With `fileName: 'x.scss'` or `lineComments: true`, it returns the expected line 4 occurrence.

### Why this won't be fixed

`auto` mode suppresses `//` inside parentheses to preserve CSS URL-like data. It cannot also interpret every SCSS line comment inside parens correctly without a syntax signal from the caller.

---

## BUG-116/117/119 — URL-bearing functions are recognized context-free

- Status: `known limitation`
- Severity: `low`
- Repro:

```ts
const input = '.icon { background: regexp(http://a//b); }.button {}'
```

- Expectation: with `fileName: 'x.scss'`, SCSS should treat `//` as a line comment in an ordinary declaration value.
- Actual: the scanner treats `regexp(...)` as a URL-bearing function everywhere, so it still returns `.button`.

### Why this won't be fixed

The scanner is context-free — it doesn't track whether it's inside an at-rule header or a declaration value. `url()`, `url-prefix()`, `domain()`, `regexp()` (and their escaped/trivia-separated forms) are recognized as URL functions everywhere. Only recognizing them in `@document` headers would require context tracking. In practice, these functions never appear in declaration values.

---

## BUG-122 — The global `://` exception is too permissive in SCSS/Less value contexts

- Status: `known limitation`
- Severity: `low`
- Repro:

```ts
const input = '.icon { background: image(http://example.com/a.png); }.button {}'
```

- Expectation: with `cssClassPositions(input, { fileName: 'x.scss' })` or `{ fileName: 'x.less' }`, SCSS/Less should treat the `//` as the start of a line comment in an ordinary declaration value, so the trailing `.button {}` should not survive.
- Actual: the scanner preserves `http://` everywhere and still returns `.button`.

The same limitation also reproduces with `file:///tmp/x.png` in generic functions like `image(...)`.

### Why this won't be fixed

The `://` / `file:///` exception is applied context-free so real URLs in `url()`-like places don’t get chopped into comments. Restricting it to only true URL contexts would require more syntax tracking than the scanner currently does.
