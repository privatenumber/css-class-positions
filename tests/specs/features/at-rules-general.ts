import { describe, test, expect } from 'manten';
import { cssClassPositions } from '../../../src/index.ts';

describe('at-rules (general behavior)', () => {
	test('tier 2 scan does not match ; inside string', () => {
		// Sass body line with attribute selector containing ; in a string
		// The ; is inside ";" — tier 2 should not treat it as a CSS terminator
		const css = '@layer components.cards\ndiv[data-val=";"] .foo\n  color: red';
		const result = cssClassPositions(css);
		expect(result.get('foo')).toStrictEqual({
			line: 2,
			column: 19,
		});
	});

	test('tier 2 scan does not match ; inside comment', () => {
		const css = '@layer components.cards\ndiv /* ; */ .foo\n  color: red';
		const result = cssClassPositions(css);
		expect(result.get('foo')).toStrictEqual({
			line: 2,
			column: 13,
		});
	});

	test('tier 3 scan does not match ; inside string', () => {
		// Sass: .bar is a body selector, not @apply content.
		// The ";" on line 4 should not trick tier 3 into continuing.
		const css = `.card
  @apply .foo
  .bar
    content: ";"

.bar
  color: red`;
		const result = cssClassPositions(css);
		expect(result.get('bar')).toStrictEqual({
			line: 3,
			column: 3,
		});
	});

	test('tier 3 does not scan for { on semicolonOnly at-rules', () => {
		// @import without ; — the { on the next line is a rule body, not header
		const r1 = cssClassPositions('@import url("theme")\n.card { color: red; }\n.card2 {}');
		expect(r1.get('card')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});

	test('uppercase at-rules are handled case-insensitively', () => {
		const r1 = cssClassPositions('@EXTEND .foo;\n.foo {}');
		expect(r1.get('foo')).toStrictEqual({
			line: 2,
			column: 1,
		});

		const r2 = cssClassPositions('@LAYER foo.bar;\n.bar {}');
		expect(r2.get('bar')).toStrictEqual({
			line: 2,
			column: 1,
		});

		const r3 = cssClassPositions('@SUPPORTS selector(.foo) { .real {} }\n.foo {}');
		expect(r3.get('foo')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});

	test('escaped at-rule name is recognized', () => {
		const css = String.raw`@\69 mport url("x.css") layer(foo.bar);
.bar {}`;
		const result = cssClassPositions(css);
		expect(result.get('bar')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});

	test('tier 3 continues past // comment line', () => {
		const css = '@supports\n  selector(.foo) and\n  // x\n  (display: grid) { .real {} }\n.foo {}';
		const result = cssClassPositions(css);
		expect(result.get('foo')).toStrictEqual({
			line: 5,
			column: 1,
		});
	});

	test('tier 2 scan suppresses // inside parens', () => {
		const css = '@document\n  url-prefix(http://a//b) { .real {} }\n.after {}';
		const result = cssClassPositions(css);
		expect(result.get('real')).toStrictEqual({
			line: 2,
			column: 29,
		});
	});

	test('protocol-relative URL inside generic function parens', () => {
		const css = '@supports (background: image(//cdn.example.com/a.png)) { .real {} }\n.after {}';
		const result = cssClassPositions(css);
		expect(result.get('real')).toBeDefined();
		expect(result.get('after')).toBeDefined();
	});

	test('comment-separated url() in header is recognized', () => {
		const css = '@supports (background: url/*x*/(http://example.com//a.png)) { .real {} }\n.after {}';
		const result = cssClassPositions(css, { lineComments: true });
		expect(result.get('real')).toBeDefined();
		expect(result.get('after')).toBeDefined();
	});

	test('escaped url() in @supports header is recognized', () => {
		const css = String.raw`@supports (background: u\72l(http://example.com//a.png)) { .real {} }
.after {}`;
		const result = cssClassPositions(css, { lineComments: true });
		expect(result.get('real')).toBeDefined();
		expect(result.get('after')).toBeDefined();
	});

	test('first-char escaped url() in header is recognized', () => {
		const css = String.raw`@supports (background: \75rl(http://example.com//a.png)) { .real {} }
.after {}`;
		const result = cssClassPositions(css, { lineComments: true });
		expect(result.get('real')).toBeDefined();
		expect(result.get('after')).toBeDefined();
	});

	test('escaped url() in @import header does not leak classes', () => {
		const css = String.raw`@import u\72l(data:text/css;charset=UTF-8,.x{}) layer(foo.bar);
.bar {}`;
		const result = cssClassPositions(css);
		expect(result.has('x')).toBe(false);
		expect(result.get('bar')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});

	test('multiline header with url/*comment*/( on continuation line', () => {
		const css = '@supports\n  selector(.fake) and (background: url/*x*/(http://a//b.png))\n{ .real {} }\n.fake {}';
		const result = cssClassPositions(css, { lineComments: true });
		expect(result.get('fake')).toStrictEqual({
			line: 4,
			column: 1,
		});
	});

	test('class after @media query', () => {
		const css = `@media (max-width: 768px) {
	.button { color: red; }
}`;
		const result = cssClassPositions(css);
		expect(result.get('button')).toStrictEqual({
			line: 2,
			column: 2,
		});
	});

	test('class after @keyframes', () => {
		const css = `@keyframes fade {
	from { opacity: 0; }
	to { opacity: 1; }
}

.button { animation: fade 1s; }`;
		const result = cssClassPositions(css);
		expect(result.get('button')).toStrictEqual({
			line: 6,
			column: 1,
		});
	});
});

describe('at-rules (fileName-based syntax inference)', () => {
	test('.css fileName allows unindented multiline headers', () => {
		const css = '@supports\nselector(.foo)\nand (display: grid) { .real {} }\n.foo {}';
		const result = cssClassPositions(css, { fileName: 'style.css' });
		expect(result.get('foo')).toStrictEqual({
			line: 4,
			column: 1,
		});
	});

	test('.scss fileName allows unindented multiline headers', () => {
		const css = '@supports\nselector(.foo)\nand (display: grid) { .real {} }\n.foo {}';
		const result = cssClassPositions(css, { fileName: 'style.scss' });
		expect(result.get('foo')).toStrictEqual({
			line: 4,
			column: 1,
		});
	});

	test('.sass fileName breaks at newline (indented syntax)', () => {
		const sass = '@supports selector(.foo)\n  .real\n    color: red\n.foo\n  color: blue';
		const result = cssClassPositions(sass, { fileName: 'style.sass' });
		expect(result.get('foo')).toStrictEqual({
			line: 4,
			column: 1,
		});
	});

	test('.scss semicolonOnly at-rules still break at newline', () => {
		const css = '@apply .foo\n.btn { color: red; }\n.btn {}';
		const result = cssClassPositions(css, { fileName: 'x.scss' });
		expect(result.get('btn')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});
});
