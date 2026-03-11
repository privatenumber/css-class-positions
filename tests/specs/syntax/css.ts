import { describe, test, expect } from 'manten';
import { cssClassPositions } from '../../../src/index.ts';

describe('CSS', () => {
	describe('selectors', () => {
		test('single class', () => {
			const result = cssClassPositions('.button { color: red; }');
			expect(result.get('button')).toStrictEqual({
				line: 1,
				column: 1,
			});
		});

		test('multiple classes', () => {
			const css = `.button { color: red; }
.header { color: blue; }`;
			const result = cssClassPositions(css);
			expect(result.get('button')).toStrictEqual({
				line: 1,
				column: 1,
			});
			expect(result.get('header')).toStrictEqual({
				line: 2,
				column: 1,
			});
		});

		test('compound selector', () => {
			const result = cssClassPositions('.button.active { color: red; }');
			expect(result.get('button')).toStrictEqual({
				line: 1,
				column: 1,
			});
			expect(result.get('active')).toStrictEqual({
				line: 1,
				column: 8,
			});
		});

		test('multi-selector rule', () => {
			const result = cssClassPositions('.foo, .bar { color: red; }');
			expect(result.get('foo')).toStrictEqual({
				line: 1,
				column: 1,
			});
			expect(result.get('bar')).toStrictEqual({
				line: 1,
				column: 7,
			});
		});

		test('descendant selector', () => {
			const result = cssClassPositions('.parent .child { color: red; }');
			expect(result.get('parent')).toStrictEqual({
				line: 1,
				column: 1,
			});
			expect(result.get('child')).toStrictEqual({
				line: 1,
				column: 9,
			});
		});

		test('child combinator', () => {
			const result = cssClassPositions('.parent > .child { color: red; }');
			expect(result.get('parent')).toStrictEqual({
				line: 1,
				column: 1,
			});
			expect(result.get('child')).toStrictEqual({
				line: 1,
				column: 11,
			});
		});

		test('sibling combinator', () => {
			const result = cssClassPositions('.a + .b ~ .c { color: red; }');
			expect(result.get('a')).toStrictEqual({
				line: 1,
				column: 1,
			});
			expect(result.get('b')).toStrictEqual({
				line: 1,
				column: 6,
			});
			expect(result.get('c')).toStrictEqual({
				line: 1,
				column: 11,
			});
		});

		test('pseudo-selector after class', () => {
			const result = cssClassPositions('.button:hover { color: blue; }');
			expect(result.get('button')).toStrictEqual({
				line: 1,
				column: 1,
			});
		});

		test('hyphenated class name', () => {
			const result = cssClassPositions('.my-button { color: red; }');
			expect(result.get('my-button')).toStrictEqual({
				line: 1,
				column: 1,
			});
		});

		test('underscored class name', () => {
			const result = cssClassPositions('.my_button { color: red; }');
			expect(result.get('my_button')).toStrictEqual({
				line: 1,
				column: 1,
			});
		});

		test('first occurrence wins for duplicate selectors', () => {
			const css = `.button { color: red; }
.button:hover { color: blue; }`;
			const result = cssClassPositions(css);
			expect(result.get('button')).toStrictEqual({
				line: 1,
				column: 1,
			});
		});

		test(':global() wrapper (CSS Modules)', () => {
			const result = cssClassPositions(':global(.button) { color: red; }');
			expect(result.get('button')).toStrictEqual({
				line: 1,
				column: 9,
			});
		});

		test('prefix collision', () => {
			const css = '.btn-primary { color: red; }\n.btn { color: blue; }';
			const result = cssClassPositions(css);
			expect(result.get('btn-primary')).toStrictEqual({
				line: 1,
				column: 1,
			});
			expect(result.get('btn')).toStrictEqual({
				line: 2,
				column: 1,
			});
		});

		test('class with element selector', () => {
			const result = cssClassPositions('div.button { color: red; }');
			expect(result.get('button')).toStrictEqual({
				line: 1,
				column: 4,
			});
		});

		test('class inside attribute selector', () => {
			const result = cssClassPositions('.wrapper [class~="item"] { color: red; }');
			expect(result.get('wrapper')).toStrictEqual({
				line: 1,
				column: 1,
			});
		});
	});

	describe('comments', () => {
		test('skips block comment before selector', () => {
			const css = `/* .button is a class */
.button { color: red; }`;
			const result = cssClassPositions(css);
			expect(result.get('button')).toStrictEqual({
				line: 2,
				column: 1,
			});
		});

		test('skips multiline block comment', () => {
			const css = `/*
.button
.header
*/
.button { color: red; }
.header { color: blue; }`;
			const result = cssClassPositions(css);
			expect(result.get('button')).toStrictEqual({
				line: 5,
				column: 1,
			});
			expect(result.get('header')).toStrictEqual({
				line: 6,
				column: 1,
			});
		});

		test('consecutive block comments', () => {
			const css = '/* .a */ /* .b */\n.a { color: red; }';
			const result = cssClassPositions(css);
			expect(result.get('a')).toStrictEqual({
				line: 2,
				column: 1,
			});
		});

		test('unterminated block comment does not crash', () => {
			const result = cssClassPositions('/* .button');
			expect(result.size).toBe(0);
		});

		test('class before unterminated block comment is found', () => {
			// Defensive: unterminated comments shouldn't affect earlier results.
			// No observable output difference from the EOF guard — JS handles
			// out-of-bounds gracefully — but documents the expected behavior.
			const result = cssClassPositions('.foo {} /* unterminated');
			expect(result.get('foo')).toStrictEqual({
				line: 1,
				column: 1,
			});
		});
	});

	describe('strings', () => {
		test('skips double-quoted strings', () => {
			const css = `.label {
	content: ".button";
}
.button { color: red; }`;
			const result = cssClassPositions(css);
			expect(result.get('label')).toStrictEqual({
				line: 1,
				column: 1,
			});
			expect(result.get('button')).toStrictEqual({
				line: 4,
				column: 1,
			});
		});

		test('skips single-quoted strings', () => {
			const css = `.label {
	content: '.button';
}
.button { color: red; }`;
			const result = cssClassPositions(css);
			expect(result.get('button')).toStrictEqual({
				line: 4,
				column: 1,
			});
		});

		test('skips strings with escaped quotes', () => {
			const css = String.raw`.label {
	content: "it\'s .button";
}
.button { color: red; }`;
			const result = cssClassPositions(css);
			expect(result.get('button')).toStrictEqual({
				line: 4,
				column: 1,
			});
		});

		test('skips grid template strings', () => {
			const css = `.grid {
	grid-template: ".header .header" / 1fr;
}
.header { color: red; }`;
			const result = cssClassPositions(css);
			expect(result.get('grid')).toStrictEqual({
				line: 1,
				column: 1,
			});
			expect(result.get('header')).toStrictEqual({
				line: 4,
				column: 1,
			});
		});

		test('unterminated string does not crash', () => {
			const result = cssClassPositions('".button');
			expect(result.size).toBe(0);
		});
	});

	describe('url()', () => {
		test('skips url() path', () => {
			const css = `.icon {
	background: url(./button.png);
}
.button { color: red; }`;
			const result = cssClassPositions(css);
			expect(result.get('icon')).toStrictEqual({
				line: 1,
				column: 1,
			});
			expect(result.get('button')).toStrictEqual({
				line: 4,
				column: 1,
			});
		});

		test('myurl( is not treated as url(', () => {
			// Identifier boundary: url( must not be a suffix of a larger name
			const css = '@supports (background: myurl(http://a//b)) { .real {} }\n.after {}';
			const result = cssClassPositions(css, { lineComments: true });
			// myurl() is not a URL function — // should be a comment, swallowing .real
			expect(result.has('real')).toBe(false);
		});

		test('skips url() with //', () => {
			const css = '.icon{background:url(https://example.com/img.png)}.button{color:red}';
			const result = cssClassPositions(css);
			expect(result.get('icon')).toStrictEqual({
				line: 1,
				column: 1,
			});
			expect(result.get('button')).toBeDefined();
		});

		test('skips case-insensitive URL()', () => {
			const css = `.icon {
	background: URL(https://example.com/img.png);
}
.button { color: red; }`;
			const result = cssClassPositions(css);
			expect(result.get('icon')).toStrictEqual({
				line: 1,
				column: 1,
			});
			expect(result.get('button')).toStrictEqual({
				line: 4,
				column: 1,
			});
		});

		test('skips Url() mixed case', () => {
			const css = '.icon{background:Url(https://x.com)}.button{color:red}';
			const result = cssClassPositions(css);
			expect(result.get('button')).toBeDefined();
		});

		test('skips escaped url() function name', () => {
			// u\72l( decodes to url( — should skip the URL body
			const css = String.raw`.icon { background: u\72l(https://example.com/x.png); } .real {}`;
			const result = cssClassPositions(css);
			expect(result.has('com')).toBe(false);
			expect(result.has('png')).toBe(false);
			expect(result.get('real')).toStrictEqual({
				line: 1,
				column: 57,
			});
		});

		test('skips escaped url() with // in query string', () => {
			// u\72l( with // should skip the entire URL body
			const css = String.raw`.icon { background: u\72l(http://example.com/?q=//b.png); } .real {}`;
			const result = cssClassPositions(css);
			expect(result.has('com')).toBe(false);
			expect(result.get('real')).toStrictEqual({
				line: 1,
				column: 61,
			});
		});
	});

	test('skips escaped url() with newline in hex escape', () => {
		// u\72\nl( — hex escape consumes newline, must update line/column
		const css = String.raw`.icon { background: u\72
l(http://example.com/x.png); } .real {}`;
		const result = cssClassPositions(css);
		expect(result.get('real')).toStrictEqual({
			line: 2,
			column: 32,
		});
	});

	test('skips escaped url() with escape on first char', () => {
		// \75rl( decodes to url(
		const css = String.raw`.icon { background: \75rl(http://example.com/?q=//b.png); } .real {}`;
		const result = cssClassPositions(css);
		expect(result.has('com')).toBe(false);
		expect(result.get('real')).toStrictEqual({
			line: 1,
			column: 61,
		});
	});

	test('skips escaped url() with escape on middle char', () => {
		// ur\6c( decodes to url(
		const css = String.raw`.icon { background: ur\6c(http://example.com/x.png); } .real {}`;
		const result = cssClassPositions(css);
		expect(result.has('com')).toBe(false);
		expect(result.get('real')).toBeDefined();
	});

	test('skips mid-escape url() with // in URL', () => {
		// ur\6c( with // — must not treat // as comment
		const css = String.raw`.icon { background: ur\6c(http://example.com//x.png); } .real {}`;
		const result = cssClassPositions(css);
		expect(result.has('com')).toBe(false);
		expect(result.get('real')).toBeDefined();
	});

	test('skips escaped url-prefix() in property values', () => {
		// Escaped url-prefix() is recognized in the main loop
		const css = String.raw`.icon { background: u\72l-prefix(http://example.com/x.png); } .real {}`;
		const result = cssClassPositions(css);
		expect(result.has('com')).toBe(false);
		expect(result.get('real')).toBeDefined();
	});

	test('skips domain() in declaration values', () => {
		const css = '.card { --x: domain(.foo//bar); }\n.foo {}';
		const result = cssClassPositions(css);
		expect(result.get('foo')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});

	test('url() with comment before ( is recognized', () => {
		const css = '.icon{background:url /*x*/(http://a//b.png)}.button{}';
		const result = cssClassPositions(css);
		expect(result.get('button')).toBeDefined();
	});

	test('escaped url() with trivia before ( is recognized', () => {
		const css = String.raw`.icon{background:u\72l /*x*/(http://a//b.png)}.button{}`;
		const result = cssClassPositions(css);
		expect(result.get('button')).toBeDefined();
	});

	test('url() with ( on next line', () => {
		const css = '.icon { background: url\n(http://example.com//a.png); }\n.com {}';
		const result = cssClassPositions(css);
		expect(result.get('com')).toStrictEqual({
			line: 3,
			column: 1,
		});
	});

	test('url-prefix() with nested parens', () => {
		const css = '.card { --x: url-prefix(http://example.com/(a).foo//bar); }\n.foo {}';
		const result = cssClassPositions(css);
		expect(result.get('foo')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});

	test('url-prefix() with ) inside block comment', () => {
		const css = '.card { --x: url-prefix(http://a/* ) */.foo//bar); }\n.foo {}';
		const result = cssClassPositions(css);
		expect(result.get('foo')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});

	test('url-prefix() with quoted string containing )', () => {
		const css = '@document url-prefix("http://example.com/foo)bar") { .real {} }\n.after {}';
		const result = cssClassPositions(css);
		expect(result.get('real')).toBeDefined();
		expect(result.get('after')).toBeDefined();
	});

	describe('@page', () => {
		test('@page :first does not break scanner', () => {
			// @page :first must not be treated as a Less variable
			const css = '@page :first { margin: 0 }\n.after {}';
			const result = cssClassPositions(css);
			expect(result.get('after')).toStrictEqual({
				line: 2,
				column: 1,
			});
		});

		test('@page :left works', () => {
			const css = '@page :left { margin: 2cm }\n.after {}';
			const result = cssClassPositions(css);
			expect(result.get('after')).toStrictEqual({
				line: 2,
				column: 1,
			});
		});

		test('@page:first (glued) is not a Less variable', () => {
			const css = '@page:first { margin: 0 }\n.after {}';
			const result = cssClassPositions(css);
			expect(result.get('after')).toStrictEqual({
				line: 2,
				column: 1,
			});
		});

		test('escaped @page:first is not a Less variable', () => {
			const css = String.raw`@\70 age:first { margin: 0 }
.after {}`;
			const result = cssClassPositions(css);
			expect(result.get('after')).toStrictEqual({
				line: 2,
				column: 1,
			});
		});

		test('@page:/*comment*/first is not a Less variable', () => {
			const css = '@page:/*x*/first { margin: 0 }\n.after {}';
			const result = cssClassPositions(css);
			expect(result.get('after')).toStrictEqual({
				line: 2,
				column: 1,
			});
		});

		test('@page: with pseudo on next line is not a Less variable', () => {
			const css = '@page:\nfirst { margin: 0 }\n.after {}';
			const result = cssClassPositions(css);
			expect(result.get('after')).toStrictEqual({
				line: 3,
				column: 1,
			});
		});
	});

	describe('@value (CSS Modules)', () => {
		test('class after @value declaration', () => {
			const css = `@value primary: red;
.button { color: primary; }`;
			const result = cssClassPositions(css);
			expect(result.get('button')).toStrictEqual({
				line: 2,
				column: 1,
			});
		});
	});
});
