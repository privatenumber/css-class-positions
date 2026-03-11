import { describe, test, expect } from 'manten';
import { cssClassPositions } from '../../src/index.ts';

describe('at-rules', () => {
	describe('@layer', () => {
		test('@layer dotted name is not a class', () => {
			const css = '@layer framework.utilities;\n.button { color: red; }';
			const result = cssClassPositions(css);
			expect(result.has('utilities')).toBe(false);
			expect(result.get('button')).toStrictEqual({
				line: 2,
				column: 1,
			});
		});

		test('@layer multiple dotted segments', () => {
			const result = cssClassPositions('@layer framework.utilities.helpers;');
			expect(result.has('utilities')).toBe(false);
			expect(result.has('helpers')).toBe(false);
		});

		test('@layer block form with dotted name', () => {
			const css = `@layer components.cards {
	.card { padding: 1rem; }
}`;
			const result = cssClassPositions(css);
			expect(result.has('cards')).toBe(false);
			expect(result.get('card')).toStrictEqual({
				line: 2,
				column: 2,
			});
		});

		test('@layer list does not register segments', () => {
			const css = `@layer base, components.forms, utilities;

@layer base {
	.reset { margin: 0; }
}`;
			const result = cssClassPositions(css);
			expect(result.has('forms')).toBe(false);
			expect(result.get('reset')).toStrictEqual({
				line: 4,
				column: 2,
			});
		});

		test('@layer comma then // comment continues header', () => {
			const css = `@layer base, // keep going
  components.forms;
.forms {}`;
			const result = cssClassPositions(css);
			expect(result.get('forms')).toStrictEqual({
				line: 3,
				column: 1,
			});
		});

		test('@layer comma then /* comment */ continues header', () => {
			const css = `@layer base, /* keep going */
  components.forms;
.forms {}`;
			const result = cssClassPositions(css);
			expect(result.get('forms')).toStrictEqual({
				line: 3,
				column: 1,
			});
		});

		test('@layer with single name on next line', () => {
			const css = `@layer
  components.forms;
.forms {}`;
			const result = cssClassPositions(css);
			expect(result.get('forms')).toStrictEqual({
				line: 3,
				column: 1,
			});
		});

		test('@layer multiline comma-separated list', () => {
			const css = `@layer base,
  components.forms,
  utilities;
.forms {}`;
			const result = cssClassPositions(css);
			expect(result.get('forms')).toStrictEqual({
				line: 4,
				column: 1,
			});
		});

		test('@layer comma at start of continuation line', () => {
			const css = '@layer base\n  , components.forms;\n.forms {}';
			const result = cssClassPositions(css);
			expect(result.get('forms')).toStrictEqual({
				line: 3,
				column: 1,
			});
		});

		test('@layer with { on separate line', () => {
			const css = '@layer\n  components.forms\n{\n  .real {}\n}\n.forms {}';
			const result = cssClassPositions(css);
			expect(result.get('forms')).toStrictEqual({
				line: 6,
				column: 1,
			});
		});

		test('@layer comma then multi-line block comment', () => {
			const css = '@layer base, /* multi\nline */\n  components.forms;\n.forms {}';
			const result = cssClassPositions(css);
			expect(result.get('forms')).toStrictEqual({
				line: 4,
				column: 1,
			});
		});

		test(String.raw`@layer skips stop at \r`, () => {
			const result = cssClassPositions('@layer foo.bar\r.real {}');
			expect(result.has('bar')).toBe(false);
			expect(result.get('real')).toStrictEqual({
				line: 2,
				column: 1,
			});
		});
	});

	describe('@supports', () => {
		test('@supports with font-tech() on next line', () => {
			const css = `@supports
  font-tech(color-COLRv1) and selector(.foo) {
  .real {}
}
.foo {}`;
			const result = cssClassPositions(css);
			expect(result.get('foo')).toStrictEqual({
				line: 5,
				column: 1,
			});
		});

		test('@supports keyword alone on first line', () => {
			const css = `@supports
  selector(.foo) {
  .real {}
}
.foo {}`;
			const result = cssClassPositions(css);
			expect(result.get('foo')).toStrictEqual({
				line: 5,
				column: 1,
			});
			expect(result.get('real')).toStrictEqual({
				line: 3,
				column: 3,
			});
		});

		test('@supports multi-line condition', () => {
			const css = '@supports (display: grid)\n  and selector(.foo) { .real {} }\n.foo {}';
			const result = cssClassPositions(css);
			expect(result.get('foo')).toStrictEqual({
				line: 3,
				column: 1,
			});
			expect(result.get('real')).toStrictEqual({
				line: 2,
				column: 24,
			});
		});

		test('@supports multi-line parenthesized selector', () => {
			const css = `@supports selector(
  .foo
) {
  .real {}
}
.foo {}`;
			const result = cssClassPositions(css);
			expect(result.get('foo')).toStrictEqual({
				line: 6,
				column: 1,
			});
			expect(result.get('real')).toStrictEqual({
				line: 4,
				column: 3,
			});
		});

		test('@supports header with string containing {', () => {
			const css = '@supports selector([data-test="{"]) { .inner {} } .real {}';
			const result = cssClassPositions(css);
			expect(result.get('inner')).toStrictEqual({
				line: 1,
				column: 39,
			});
			expect(result.get('real')).toStrictEqual({
				line: 1,
				column: 51,
			});
		});

		test('@supports selector() does not shadow definition', () => {
			const css = `@supports selector(.foo) {
	.bar { color: red; }
}
.foo { color: blue; }`;
			const result = cssClassPositions(css);
			expect(result.get('foo')).toStrictEqual({
				line: 4,
				column: 1,
			});
			expect(result.get('bar')).toStrictEqual({
				line: 2,
				column: 2,
			});
		});

		test('@supports complex condition does not register classes', () => {
			const css = `@supports selector(.a) and (not selector(.b)) {
	.c { color: red; }
}
.a { color: blue; }
.b { color: green; }`;
			const result = cssClassPositions(css);
			expect(result.get('a')).toStrictEqual({
				line: 4,
				column: 1,
			});
			expect(result.get('b')).toStrictEqual({
				line: 5,
				column: 1,
			});
			expect(result.get('c')).toStrictEqual({
				line: 2,
				column: 2,
			});
		});

		test('@supports with { on separate line', () => {
			const css = '@supports\n  font-tech(color-COLRv1) and selector(.foo)\n{\n  .real {}\n}\n.foo {}';
			const result = cssClassPositions(css);
			expect(result.get('foo')).toStrictEqual({
				line: 6,
				column: 1,
			});
		});

		test('@supports // ) inside paren does not close depth', () => {
			const css = '@supports selector(\n  // )\n  .foo\n) { .real {} }\n.foo {}';
			const result = cssClassPositions(css);
			expect(result.get('foo')).toStrictEqual({
				line: 5,
				column: 1,
			});
		});

		test('@supports (// ) — auto mode suppresses // after (', () => {
			// In auto mode, // after ( inside parens is data (protocol-relative URLs)
			const css = '@supports (// )\n  .foo\n) { .real {} }\n.foo {}';
			const result = cssClassPositions(css);
			expect(result.get('foo')).toStrictEqual({
				line: 2,
				column: 3,
			});
		});

		test('@supports (// ) — true mode treats // as comment', () => {
			const css = '@supports (// )\n  .foo\n) { .real {} }\n.foo {}';
			const result = cssClassPositions(css, { lineComments: true });
			expect(result.get('foo')).toStrictEqual({
				line: 4,
				column: 1,
			});
		});

		test('@supports 3-line header with selector()', () => {
			const css = '@supports\n  selector(.foo)\n  and (display: grid) { .real {} }\n.foo {}';
			const result = cssClassPositions(css);
			expect(result.get('foo')).toStrictEqual({
				line: 4,
				column: 1,
			});
		});

		test('@supports multi-line with CRLF', () => {
			const css = '@supports (display: grid)\r\n  and selector(.foo) { .real {} }\r\n.foo {}';
			const result = cssClassPositions(css);
			expect(result.get('foo')).toStrictEqual({
				line: 3,
				column: 1,
			});
		});

		test('@supports with comment-only continuation line', () => {
			const css = '@supports (display: grid)\n  /* keep going */\n  and selector(.foo) { .real {} }\n.foo {}';
			const result = cssClassPositions(css);
			expect(result.get('foo')).toStrictEqual({
				line: 4,
				column: 1,
			});
		});
	});

	describe('@scope', () => {
		test('@scope multi-line header', () => {
			const css = '@scope\n  (.wrapper) { .real {} }\n.wrapper {}';
			const result = cssClassPositions(css);
			expect(result.get('wrapper')).toStrictEqual({
				line: 3,
				column: 1,
			});
			expect(result.get('real')).toStrictEqual({
				line: 2,
				column: 16,
			});
		});

		test('@scope multi-line parenthesized boundary', () => {
			const css = `@scope (
  .wrapper .foo
) {
  .real {}
}
.foo {}`;
			const result = cssClassPositions(css);
			expect(result.get('foo')).toStrictEqual({
				line: 6,
				column: 1,
			});
			expect(result.has('wrapper')).toBe(false);
			expect(result.get('real')).toStrictEqual({
				line: 4,
				column: 3,
			});
		});

		test('@scope header with comment containing {', () => {
			const css = '@scope /* { */ (.wrapper) { .inner {} } .wrapper {}';
			const result = cssClassPositions(css);
			expect(result.get('wrapper')).toStrictEqual({
				line: 1,
				column: 41,
			});
			expect(result.get('inner')).toStrictEqual({
				line: 1,
				column: 29,
			});
		});

		test('@scope boundary does not shadow definition', () => {
			const css = `@scope (.wrapper) {
	.child { color: red; }
}
.wrapper { display: flex; }`;
			const result = cssClassPositions(css);
			expect(result.get('wrapper')).toStrictEqual({
				line: 4,
				column: 1,
			});
			expect(result.get('child')).toStrictEqual({
				line: 2,
				column: 2,
			});
		});

		test('@scope with to boundary does not register classes', () => {
			const css = `@scope (.card) to (.footer) {
	.content { color: red; }
}
.card { display: flex; }
.footer { margin-top: 1rem; }`;
			const result = cssClassPositions(css);
			expect(result.get('card')).toStrictEqual({
				line: 4,
				column: 1,
			});
			expect(result.get('footer')).toStrictEqual({
				line: 5,
				column: 1,
			});
			expect(result.get('content')).toStrictEqual({
				line: 2,
				column: 2,
			});
		});

		test('@scope // ) inside paren does not close depth', () => {
			const css = '@scope (\n  // )\n  .wrapper\n) { .real {} }\n.wrapper {}';
			const result = cssClassPositions(css);
			expect(result.get('wrapper')).toStrictEqual({
				line: 5,
				column: 1,
			});
		});
	});

	describe('@container', () => {
		test('@container with named container on next line', () => {
			const css = `@container
  sidebar style(--variant: .bar) {
  .real {}
}
.bar {}`;
			const result = cssClassPositions(css);
			expect(result.get('bar')).toStrictEqual({
				line: 5,
				column: 1,
			});
		});

		test('@container with { on separate line', () => {
			const css = '@container\n  sidebar style(--variant: .bar)\n{\n  .real {}\n}\n.bar {}';
			const result = cssClassPositions(css);
			expect(result.get('bar')).toStrictEqual({
				line: 6,
				column: 1,
			});
		});

		test('@container name and style() on separate lines', () => {
			const css = '@container\n  sidebar\n  style(--variant: .bar) { .real {} }\n.bar {}';
			const result = cssClassPositions(css);
			expect(result.get('bar')).toStrictEqual({
				line: 4,
				column: 1,
			});
		});

		test('@container multiline with style(', () => {
			const css = `@container
style(--theme: .card) {
}

.card {}`;
			const result = cssClassPositions(css);
			expect(result.get('card')).toStrictEqual({
				line: 5,
				column: 1,
			});
		});

		test('@container style() does not register class from query', () => {
			const css = `@container style(--variant: .bar) {
  .real {}
}`;
			const result = cssClassPositions(css);
			expect(result.has('bar')).toBe(false);
			expect(result.get('real')).toStrictEqual({
				line: 2,
				column: 3,
			});
		});
	});

	describe('@import', () => {
		test('@import with layer() dotted name', () => {
			const css = '@import url("lib.css") layer(framework.default);\n.button { color: red; }';
			const result = cssClassPositions(css);
			expect(result.has('default')).toBe(false);
			expect(result.get('button')).toStrictEqual({
				line: 2,
				column: 1,
			});
		});

		test('@import with comment containing ;', () => {
			const css = '@import /* ; */ url("x.css") layer(foo.bar);\n.bar {}';
			const result = cssClassPositions(css);
			expect(result.get('bar')).toStrictEqual({
				line: 2,
				column: 1,
			});
		});

		test('@import multi-line with layer()', () => {
			const css = '@import url("x.css")\n  layer(foo.bar);\n.bar {}';
			const result = cssClassPositions(css);
			expect(result.get('bar')).toStrictEqual({
				line: 3,
				column: 1,
			});
		});

		test('@import with data URI containing ;', () => {
			const css = '@import url(data:text/css;charset=UTF-8,.x{}) layer(foo.bar);\n.bar {}';
			const result = cssClassPositions(css);
			expect(result.has('x')).toBe(false);
			expect(result.get('bar')).toStrictEqual({
				line: 2,
				column: 1,
			});
		});

		test('@import string with layer() dotted name', () => {
			const css = '@import "theme.css" layer(lib.theme);\n.card { color: red; }';
			const result = cssClassPositions(css);
			expect(result.has('theme')).toBe(false);
			expect(result.get('card')).toStrictEqual({
				line: 2,
				column: 1,
			});
		});

		test('@import with quoted path on next line', () => {
			const css = `@import
  "theme.css" layer(foo.bar);
.bar {}`;
			const result = cssClassPositions(css);
			expect(result.get('bar')).toStrictEqual({
				line: 3,
				column: 1,
			});
		});

		test('@import keyword alone on first line', () => {
			const css = `@import
  url("x.css") layer(foo.bar);
.bar {}`;
			const result = cssClassPositions(css);
			expect(result.get('bar')).toStrictEqual({
				line: 3,
				column: 1,
			});
		});

		test('@import with ; on separate line', () => {
			const css = '@import\n  url("x.css") layer(foo.bar)\n;\n.bar {}';
			const result = cssClassPositions(css);
			expect(result.get('bar')).toStrictEqual({
				line: 4,
				column: 1,
			});
		});

		test('@import split across 3 lines', () => {
			const css = '@import\n  url("x.css")\n  layer(foo.bar);\n.bar {}';
			const result = cssClassPositions(css);
			expect(result.get('bar')).toStrictEqual({
				line: 4,
				column: 1,
			});
		});

		test('tier 3 does not consume SCSS nested block after @import', () => {
			const css = `.container {
  @import url("theme")
  .btn { color: red; }
}`;
			const result = cssClassPositions(css);
			expect(result.get('btn')).toStrictEqual({
				line: 3,
				column: 3,
			});
		});
	});

	describe('@document', () => {
		test('@document url-prefix with ?q=//b', () => {
			const css = '@document url-prefix(http://example.com/?q=//b) { .real {} }\n.after {}';
			const result = cssClassPositions(css);
			expect(result.get('real')).toBeDefined();
			expect(result.get('after')).toStrictEqual({
				line: 2,
				column: 1,
			});
		});

		test('@document url-prefix with ,//b in query', () => {
			const css = '@document url-prefix(http://example.com/?q=a,//b) { .real {} }\n.after {}';
			const result = cssClassPositions(css);
			expect(result.get('real')).toBeDefined();
		});

		test('@document url-prefix with .// in path', () => {
			const css = '@document url-prefix(http://example.com/a.//b) { .real {} }\n.after {}';
			const result = cssClassPositions(css);
			expect(result.get('real')).toBeDefined();
			expect(result.get('after')).toStrictEqual({
				line: 2,
				column: 1,
			});
		});

		test('@document with { on separate line', () => {
			const css = '@document\n  url-prefix(http://example.com)\n{\n  .real {}\n}\n.after {}';
			const result = cssClassPositions(css);
			expect(result.get('real')).toStrictEqual({
				line: 4,
				column: 3,
			});
			expect(result.get('after')).toStrictEqual({
				line: 6,
				column: 1,
			});
		});

		test('@document with double // in URL path', () => {
			const css = '@document url-prefix(http://a//b) { .real {} }\n.after {}';
			const result = cssClassPositions(css);
			expect(result.get('real')).toBeDefined();
			expect(result.get('after')).toStrictEqual({
				line: 2,
				column: 1,
			});
		});

		test('@document url-prefix() does not trigger // comment', () => {
			const css = '@document url-prefix(http://example.com) { .real {} }\n.after {}';
			const result = cssClassPositions(css);
			expect(result.get('real')).toStrictEqual({
				line: 1,
				column: 44,
			});
			expect(result.get('after')).toStrictEqual({
				line: 2,
				column: 1,
			});
		});

		test('@-moz-document vendor prefix is recognized', () => {
			const css = '@-moz-document domain(example.com) { .real {} }\n.after {}';
			const result = cssClassPositions(css);
			expect(result.has('com')).toBe(false);
			expect(result.get('real')).toBeDefined();
			expect(result.get('after')).toStrictEqual({
				line: 2,
				column: 1,
			});
		});
	});

	describe('@apply', () => {
		test('class with @apply (Tailwind)', () => {
			const css = `.card {
	@apply .flex .items-center;
}

.flex {
	display: flex;
}`;
			const result = cssClassPositions(css);
			expect(result.get('card')).toStrictEqual({
				line: 1,
				column: 1,
			});
			expect(result.get('flex')).toStrictEqual({
				line: 5,
				column: 1,
			});
		});

		test('tier 2 // blindness does not swallow .bar', () => {
			// .bar // ; — the ; is inside a comment, tier 2 must not treat it as CSS
			const css = `.card
  @apply .foo
  .bar // ;
.baz`;
			const result = cssClassPositions(css);
			expect(result.get('bar')).toStrictEqual({
				line: 3,
				column: 3,
			});
		});

		test('tier 3 url() with quoted ) does not leak terminator', () => {
			// url(");") has ) inside a string — tier 3 must not close url() early
			const css = `.card
  @apply .foo
  .bar
    background: url(");")`;
			const result = cssClassPositions(css);
			expect(result.get('bar')).toStrictEqual({
				line: 3,
				column: 3,
			});
		});

		test('tier 2 escaped ; is not a terminator', () => {
			// .\;bar has an escaped ; — tier 2 must not treat it as CSS terminator
			const css = String.raw`.card
  @apply .foo
  .\;bar
    color: red`;
			const result = cssClassPositions(css);
			expect(result.get(';bar')).toStrictEqual({
				line: 3,
				column: 3,
			});
		});

		test('tier 3 // blindness does not swallow nested block', () => {
			// ";" on line 4 is inside a // comment, tier 3 must not count it
			const css = `.card
  @apply .foo
  .bar
    content: "" // ;`;
			const result = cssClassPositions(css);
			expect(result.get('bar')).toStrictEqual({
				line: 3,
				column: 3,
			});
		});

		test('tier 3 does not match ; inside url() data URI', () => {
			// The ; in url(data:image/png;base64,...) is URL content, not a terminator
			const css = `.card
  @apply .foo
  .bar
    background: url(data:image/png;base64,xxx)`;
			const result = cssClassPositions(css);
			expect(result.get('bar')).toStrictEqual({
				line: 3,
				column: 3,
			});
		});

		test('@apply stops at newline', () => {
			const css = `.card {
  @apply .foo;
}

.foo {}`;
			const result = cssClassPositions(css);
			expect(result.get('card')).toStrictEqual({
				line: 1,
				column: 1,
			});
			expect(result.get('foo')).toStrictEqual({
				line: 5,
				column: 1,
			});
		});

		test('@apply multiline skips continuation', () => {
			const css = '.card {\n  @apply .foo\n    .bar;\n}\n.bar {}';
			const result = cssClassPositions(css);
			expect(result.get('bar')).toStrictEqual({
				line: 5,
				column: 1,
			});
		});

		test('@apply with comment before whitespace', () => {
			const css = `.card {
  @apply/* keep going */ .foo;
}
.foo {}`;
			const result = cssClassPositions(css);
			expect(result.get('foo')).toStrictEqual({
				line: 4,
				column: 1,
			});
		});
	});

	describe('@extend', () => {
		test(String.raw`@extend with \r\n does not double-count lines`, () => {
			const result = cssClassPositions('.card {\r\n\t@extend .foo,\r\n\t\t.bar;\r\n}\r\n.real {}');
			expect(result.get('real')).toStrictEqual({
				line: 5,
				column: 1,
			});
		});

		test('@extend with comment before whitespace', () => {
			const css = `.card {
  @extend/* keep going */ .foo;
}
.foo {}`;
			const result = cssClassPositions(css);
			expect(result.get('foo')).toStrictEqual({
				line: 4,
				column: 1,
			});
		});
	});

	describe('@nest', () => {
		test('@nest multiline header', () => {
			const css = '@nest\n  .wrapper & { color: red; }\n.wrapper {}';
			const result = cssClassPositions(css);
			expect(result.get('wrapper')).toStrictEqual({
				line: 3,
				column: 1,
			});
		});

		test('multiline @nest selector list', () => {
			const css = `@nest
  .wrapper &,
  .panel & { color: red; }
.wrapper {}
.panel {}`;
			const result = cssClassPositions(css);
			expect(result.get('wrapper')).toStrictEqual({
				line: 4,
				column: 1,
			});
			expect(result.get('panel')).toStrictEqual({
				line: 5,
				column: 1,
			});
		});

		test('@nest header does not shadow definition', () => {
			const css = `.card {
  @nest .wrapper & { color: red; }
}
.wrapper {}`;
			const result = cssClassPositions(css);
			expect(result.get('wrapper')).toStrictEqual({
				line: 4,
				column: 1,
			});
		});
	});

	describe('@custom-selector', () => {
		test('multiline @custom-selector with classes on continuation', () => {
			const css = `@custom-selector :--x
  .a,
  .b;
.b {}`;
			const result = cssClassPositions(css);
			expect(result.get('b')).toStrictEqual({
				line: 4,
				column: 1,
			});
		});

		test('@custom-selector keyword alone on first line', () => {
			const css = '@custom-selector\n:--btn .foo;\n.foo {}';
			const result = cssClassPositions(css);
			expect(result.get('foo')).toStrictEqual({
				line: 3,
				column: 1,
			});
		});

		test('@custom-selector multiline with CRLF', () => {
			const css = '@custom-selector :--btn\r\n  .foo;\r\n.foo {}';
			const result = cssClassPositions(css);
			expect(result.get('foo')).toStrictEqual({
				line: 3,
				column: 1,
			});
		});

		test('@custom-selector comma continuation without indentation', () => {
			const css = `@custom-selector :--x .a,
.b;

.b {}`;
			const result = cssClassPositions(css);
			expect(result.get('b')).toStrictEqual({
				line: 4,
				column: 1,
			});
		});

		test('@custom-selector multiline does not shadow real class', () => {
			const css = `@custom-selector :--btn
  .foo;
.foo {}`;
			const result = cssClassPositions(css);
			expect(result.get('foo')).toStrictEqual({
				line: 3,
				column: 1,
			});
		});

		test('@custom-selector in semicolonless syntax', () => {
			const css = '@custom-selector :--btn .foo\n.bar\n  color: red';
			const result = cssClassPositions(css);
			expect(result.get('bar')).toStrictEqual({
				line: 2,
				column: 1,
			});
		});

		test('@custom-selector does not shadow real class', () => {
			const css = '@custom-selector :--btn .button;\n.button { color: red; }';
			const result = cssClassPositions(css);
			expect(result.get('button')).toStrictEqual({
				line: 2,
				column: 1,
			});
		});
	});

	describe('@custom-variant', () => {
		test('multiline @custom-variant with classes on continuation', () => {
			const css = `@custom-variant dark
  &:where(.dark),
  .theme-dark &;
.theme-dark {}
.dark {}`;
			const result = cssClassPositions(css);
			expect(result.get('theme-dark')).toStrictEqual({
				line: 4,
				column: 1,
			});
			expect(result.get('dark')).toStrictEqual({
				line: 5,
				column: 1,
			});
		});

		test('@custom-variant keyword alone on first line', () => {
			const css = '@custom-variant\ndark (&:where(.dark));\n.dark {}';
			const result = cssClassPositions(css);
			expect(result.get('dark')).toStrictEqual({
				line: 3,
				column: 1,
			});
		});

		test('@custom-variant multiline does not shadow real class', () => {
			const css = `@custom-variant dark
  (&:where(.dark));
.dark {}`;
			const result = cssClassPositions(css);
			expect(result.get('dark')).toStrictEqual({
				line: 3,
				column: 1,
			});
		});

		test('@custom-variant in semicolonless syntax', () => {
			const css = '@custom-variant dark (&:where(.dark))\n.dark\n  color: white';
			const result = cssClassPositions(css);
			expect(result.get('dark')).toStrictEqual({
				line: 2,
				column: 1,
			});
		});

		test('@custom-variant does not shadow real class', () => {
			const css = `@custom-variant dark (&:where(.dark, .dark *));
.dark { color: white; }`;
			const result = cssClassPositions(css);
			expect(result.get('dark')).toStrictEqual({
				line: 2,
				column: 1,
			});
		});
	});

	describe('@variant', () => {
		test('@variant header does not shadow real class', () => {
			const css = '@variant dark (&:where(.dark));\n.dark {}';
			const result = cssClassPositions(css);
			expect(result.get('dark')).toStrictEqual({
				line: 2,
				column: 1,
			});
		});

		test('@variant block form finds class inside body', () => {
			const css = '@variant dark { .real {} }\n.real {}';
			const result = cssClassPositions(css);
			expect(result.get('real')).toStrictEqual({
				line: 1,
				column: 17,
			});
		});
	});

	describe('@when', () => {
		test('@when condition does not shadow real class', () => {
			const css = '@when supports(selector(.foo)) { .real {} }\n.foo {}';
			const result = cssClassPositions(css);
			expect(result.get('foo')).toStrictEqual({
				line: 2,
				column: 1,
			});
		});
	});

	describe('@else', () => {
		test('@else condition does not shadow real class', () => {
			const css = '@else supports(selector(.foo)) { .real {} }\n.foo {}';
			const result = cssClassPositions(css);
			expect(result.get('foo')).toStrictEqual({
				line: 2,
				column: 1,
			});
		});

		test('@else without condition passes through to body', () => {
			const css = '@else { .real {} }';
			const result = cssClassPositions(css);
			expect(result.get('real')).toStrictEqual({
				line: 1,
				column: 9,
			});
		});
	});
});
