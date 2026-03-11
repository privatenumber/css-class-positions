import { describe, test, expect } from 'manten';
import { cssClassPositions } from '../../../src/index.ts';

describe('lineComments option', () => {
	describe('lineComments: false (pure CSS)', () => {
		const options = { lineComments: false as const };

		test('// inside non-url() function args is data', () => {
			const css = '.icon{background:image-set(http://a//b.png 1x)}.button{color:red}';
			const result = cssClassPositions(css, options);
			expect(result.get('button')).toStrictEqual({
				line: 1,
				column: 48,
			});
		});

		test('// in custom property value is data', () => {
			const css = '@supports (--x: a // b) {}\n.real {}';
			const result = cssClassPositions(css, options);
			expect(result.get('real')).toStrictEqual({
				line: 2,
				column: 1,
			});
		});

		test('// in multiline style() is data', () => {
			const css = '@container\n  style(--x: a // b) { .real {} }\n.after {}';
			const result = cssClassPositions(css, options);
			expect(result.get('real')).toStrictEqual({
				line: 2,
				column: 24,
			});
		});
	});

	describe('lineComments: true (SCSS-like)', () => {
		const options = { lineComments: true as const };

		test('// after , inside parens is a comment', () => {
			const css = '@supports selector(.foo,// )\n  .bar\n) { .real {} }\n.bar {}';
			const result = cssClassPositions(css, options);
			expect(result.get('bar')).toStrictEqual({
				line: 4,
				column: 1,
			});
		});

		test('// after > inside parens is a comment', () => {
			const css = '@supports selector(.foo >// keep )\n  .bar\n) { .real {} }\n.bar {}';
			const result = cssClassPositions(css, options);
			expect(result.get('bar')).toStrictEqual({
				line: 4,
				column: 1,
			});
		});
	});

	describe('lineComments: true with URLs', () => {
		const options = { lineComments: true as const };

		test('// inside url() is still skipped (skipUrlFunction runs first)', () => {
			const css = '.icon{background:url(http://a//b.png)}.button{}';
			const result = cssClassPositions(css, options);
			expect(result.get('button')).toBeDefined();
		});

		test(':// in URLs is never a comment (protocol exception)', () => {
			const css = '.icon{background:url(http://example.com)}.button{}';
			const result = cssClassPositions(css, options);
			expect(result.get('button')).toBeDefined();
		});

		test('// inside url-prefix() is data', () => {
			const css = '@document url-prefix(http://example.com//theme.css) { .real {} }\n.after {}';
			const result = cssClassPositions(css, options);
			expect(result.get('real')).toStrictEqual({
				line: 1,
				column: 55,
			});
		});

		test('// inside domain() is data', () => {
			const css = '@document domain(example.com//path) { .real {} }\n.after {}';
			const result = cssClassPositions(css, options);
			expect(result.get('real')).toBeDefined();
		});

		test('// inside regexp() is data', () => {
			const css = '@document regexp(http://a//b) { .real {} }\n.after {}';
			const result = cssClassPositions(css, options);
			expect(result.get('real')).toBeDefined();
			expect(result.get('after')).toBeDefined();
		});

		test('file:/// triple slash is not a comment', () => {
			const css = '@document url-prefix(file:///tmp/theme.css) { .real {} }\n.after {}';
			const result = cssClassPositions(css, options);
			expect(result.get('real')).toStrictEqual({
				line: 1,
				column: 47,
			});
		});
	});

	describe('lineComments: false threads through @extend', () => {
		test('// inside @extend is not a comment', () => {
			const css = '.card {\n  @extend .foo, // note\n    .bar { color: red; }\n}\n.bar {}';
			const result = cssClassPositions(css, { lineComments: false });
			expect(result.get('bar')).toStrictEqual({
				line: 3,
				column: 5,
			});
		});
	});

	describe('lineComments: false threads through mixin lookahead', () => {
		test('// in mixin lookahead is not a comment', () => {
			const css = '.mixin // note\n() { color:red; }\n.mixin {}';
			const result = cssClassPositions(css, { lineComments: false });
			expect(result.get('mixin')).toStrictEqual({
				line: 1,
				column: 1,
			});
		});
	});

	describe('lineComments: true preserves :// and /// exceptions', () => {
		test('file:/// in scanLineForTerminator is not a comment', () => {
			const css = '@when\n  supports((background: image(file:///tmp/x.png))) { .real {} }\n.png {}';
			const result = cssClassPositions(css, { lineComments: true });
			expect(result.get('png')).toStrictEqual({
				line: 3,
				column: 1,
			});
		});

		test(':// in scanLineForTerminator is not a comment', () => {
			const css = '@document\n  url-prefix(http://example.com) { .real {} }\n.com {}';
			const result = cssClassPositions(css, { lineComments: true });
			expect(result.get('com')).toStrictEqual({
				line: 3,
				column: 1,
			});
		});
	});

	describe('lineComments: false threads through :export', () => {
		test('// inside :export body is not a comment', () => {
			const css = ':export { value: a//b; }\n.real {}';
			const result = cssClassPositions(css, { lineComments: false });
			expect(result.get('real')).toStrictEqual({
				line: 2,
				column: 1,
			});
		});
	});

	describe('lineComments: auto (default)', () => {
		test('default behavior matches auto', () => {
			const css = '.icon{background:url(http://a//b.png)}.button{}';
			const defaultResult = cssClassPositions(css);
			const autoResult = cssClassPositions(css, { lineComments: 'auto' });
			expect([...defaultResult.entries()]).toStrictEqual([...autoResult.entries()]);
		});
	});

	describe('fileName inference', () => {
		const css = '@supports (--x: a // b) {}\n.real {}';

		test('.css infers lineComments: false', () => {
			const result = cssClassPositions(css, { fileName: 'style.css' });
			expect(result.get('real')).toStrictEqual({
				line: 2,
				column: 1,
			});
		});

		test('.scss infers lineComments: true', () => {
			// // is a comment in SCSS, so .real is on line 2 after the comment eats the rest
			const result = cssClassPositions(css, { fileName: 'style.scss' });
			expect(result.size).toBe(0);
		});

		test('.less infers lineComments: true', () => {
			const result = cssClassPositions(css, { fileName: 'style.less' });
			expect(result.size).toBe(0);
		});

		test('.sass infers lineComments: true', () => {
			const result = cssClassPositions(css, { fileName: 'style.sass' });
			expect(result.size).toBe(0);
		});

		test('.styl infers lineComments: true', () => {
			const result = cssClassPositions(css, { fileName: 'style.styl' });
			expect(result.size).toBe(0);
		});

		test('explicit lineComments overrides fileName', () => {
			// .css would infer false, but explicit true wins
			const result = cssClassPositions(css, {
				fileName: 'style.css',
				lineComments: true,
			});
			expect(result.size).toBe(0);
		});

		test('unknown extension falls back to auto', () => {
			const result = cssClassPositions(css, { fileName: 'style.pcss' });
			// auto mode: // after whitespace is a comment → same as no option
			const defaultResult = cssClassPositions(css);
			expect([...result.entries()]).toStrictEqual([...defaultResult.entries()]);
		});
	});
});
