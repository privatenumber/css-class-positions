import { describe, test, expect } from 'manten';
import { cssClassPositions } from '../../../src/index.ts';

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
