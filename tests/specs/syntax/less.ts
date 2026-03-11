import { describe, test, expect } from 'manten';
import { cssClassPositions } from '../../../src/index.ts';

describe('Less', () => {
	test('basic selector', () => {
		const less = `.button {
	color: red;
}`;
		const result = cssClassPositions(less);
		expect(result.get('button')).toStrictEqual({
			line: 1,
			column: 1,
		});
	});

	test('nesting with &', () => {
		const less = `.button {
	color: red;
	&.active {
		color: blue;
	}
}`;
		const result = cssClassPositions(less);
		expect(result.get('button')).toStrictEqual({
			line: 1,
			column: 1,
		});
		expect(result.get('active')).toStrictEqual({
			line: 3,
			column: 3,
		});
	});

	test('skips mixin calls', () => {
		const less = `.button {
	.mixin();
	color: red;
}
.mixin { display: none; }`;
		const result = cssClassPositions(less);
		expect(result.get('button')).toStrictEqual({
			line: 1,
			column: 1,
		});
		expect(result.get('mixin')).toStrictEqual({
			line: 5,
			column: 1,
		});
	});

	test('skips mixin call with url() arg containing //', () => {
		// The // in http:// must not trigger line comment inside isLessMixinStatement
		const less = '.card {\n  .bg-image(url(http://test.com//img.png));\n}\n.bg-image {}';
		const result = cssClassPositions(less);
		expect(result.get('bg-image')).toStrictEqual({
			line: 4,
			column: 1,
		});
	});

	test('skips mixin calls with space before ()', () => {
		const less = `.button {
	.mixin ();
	color: red;
}
.mixin { display: none; }`;
		const result = cssClassPositions(less);
		expect(result.get('mixin')).toStrictEqual({
			line: 5,
			column: 1,
		});
	});

	test('skips mixin calls with block comment before ()', () => {
		const less = '.card { .mixin/* keep */(); }\n.mixin {}';
		const result = cssClassPositions(less);
		expect(result.get('mixin')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});

	test('skips mixin calls with space and block comment before ()', () => {
		const less = '.card { .mixin /* keep */ (); }\n.mixin {}';
		const result = cssClassPositions(less);
		expect(result.get('mixin')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});

	test('skips parameterized mixin calls', () => {
		const less = `.button {
	.border-radius(4px);
	color: red;
}
.border-radius { border-radius: 4px; }`;
		const result = cssClassPositions(less);
		expect(result.get('button')).toStrictEqual({
			line: 1,
			column: 1,
		});
		expect(result.get('border-radius')).toStrictEqual({
			line: 5,
			column: 1,
		});
	});

	test('variables before selectors', () => {
		const less = `@primary: red;

.button {
	color: @primary;
}`;
		const result = cssClassPositions(less);
		expect(result.get('button')).toStrictEqual({
			line: 3,
			column: 1,
		});
	});

	test('line comments', () => {
		const less = `// .button styles
.button { color: red; }`;
		const result = cssClassPositions(less);
		expect(result.get('button')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});

	test(':extend with comment before ( is recognized', () => {
		const less = '.button:extend /* keep */ (.base) { color: red; }\n.base {}';
		const result = cssClassPositions(less);
		expect(result.get('base')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});

	test(':extend with ( on next line tracks lines correctly', () => {
		const less = '.button:extend\n(.base) { color: red; }\n.real {}';
		const result = cssClassPositions(less);
		expect(result.get('real')).toStrictEqual({
			line: 3,
			column: 1,
		});
	});

	test(':extend skips ) inside attribute string', () => {
		const less = '.button:extend([data-x=")"].bar) { color:red; }\n.real {}';
		const result = cssClassPositions(less);
		expect(result.get('real')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});

	test(':extend skips ) inside block comment', () => {
		const less = '.button:extend(.foo/* ) */.bar) { color:red; }\n.bar {}';
		const result = cssClassPositions(less);
		expect(result.get('bar')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});

	test(':extend skips ) inside // comment', () => {
		const less = `.button:extend(
  .foo, // ignore this )
  .bar
) {}
.bar {}`;
		const result = cssClassPositions(less);
		expect(result.get('bar')).toStrictEqual({
			line: 5,
			column: 1,
		});
	});

	test(':extend with nested parens skips entire argument', () => {
		// :is(.foo) inside :extend(...) has inner () that must not close early
		const less = '.button:extend(:is(.foo).bar) { color:red; }\n.bar {}\n.foo {}';
		const result = cssClassPositions(less);
		expect(result.get('bar')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});

	test(':extend() reference does not shadow definition', () => {
		const less = `.button:extend(.base) { color: red; }
.base { color: blue; }`;
		const result = cssClassPositions(less);
		expect(result.get('base')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});

	test('mixin call without parens (.mixin;) is not a class', () => {
		// .mixin; is a Less mixin call (no parens), not a selector
		const less = '.card {\n  .mixin;\n}\n.mixin {}';
		const result = cssClassPositions(less);
		expect(result.get('mixin')).toStrictEqual({
			line: 4,
			column: 1,
		});
	});

	test('namespaced mixin .ns.mixin() does not register .ns', () => {
		// .ns in .ns.mixin() is a namespace, not a standalone class
		const less = '.button { .ns.mixin(); }\n.ns {}';
		const result = cssClassPositions(less);
		expect(result.get('ns')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});

	test('mixin definition .mixin() { } is not a class', () => {
		const less = '.mixin() { color: red; }\n.mixin {}';
		const result = cssClassPositions(less);
		expect(result.get('mixin')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});

	test('mixin definition with when guard is not a class', () => {
		const less = '.mixin() when (@x > 0) { color: red; }\n.mixin {}';
		const result = cssClassPositions(less);
		expect(result.get('mixin')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});

	test('mixin definition with () on next line is not a class', () => {
		// .mixin\n() — parens on next line
		const less = '.mixin\n() { color: red; }\n.mixin {}';
		const result = cssClassPositions(less);
		expect(result.get('mixin')).toStrictEqual({
			line: 3,
			column: 1,
		});
	});

	test('mixin definition with when guard on next line is not a class', () => {
		// .mixin()\nwhen — guard on next line
		const less = '.mixin()\nwhen (@x > 0) { color:red; }\n.mixin {}';
		const result = cssClassPositions(less);
		expect(result.get('mixin')).toStrictEqual({
			line: 3,
			column: 1,
		});
	});

	test('namespaced mixin across newline with fileName .less', () => {
		const less = '.button { .ns\n.mixin(); }\n.ns { .mixin() { color:red; } }\n.ns {}';
		const result = cssClassPositions(less, { fileName: 'x.less' });
		// .ns inside .button is skipped (namespace chain), first real .ns is line 3
		expect(result.get('ns')).toStrictEqual({
			line: 3,
			column: 1,
		});
	});

	test('namespaced mixin with > combinator across newlines', () => {
		const less = '.button { .ns\n>\n.mixin(); }\n.ns { .mixin() { color:red; } }\n.ns {}';
		const result = cssClassPositions(less, { fileName: 'x.less' });
		expect(result.get('ns')).toStrictEqual({
			line: 4,
			column: 1,
		});
	});

	test('selector with when guard', () => {
		const less = `.button when (@mode = dark) {
	color: white;
}`;
		const result = cssClassPositions(less);
		expect(result.get('button')).toStrictEqual({
			line: 1,
			column: 1,
		});
	});

	test('detached ruleset does not shadow real selector', () => {
		// @rules: { .foo {} }; is a Less variable assignment
		const less = '@rules: { .foo { color:red; } };\n.foo { color: blue; }';
		const result = cssClassPositions(less);
		expect(result.get('foo')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});

	test('detached ruleset with space before : is skipped', () => {
		// @rules : { .foo {} }; with space before :
		const less = '@rules : { .foo { color:red; } };\n.foo { color: blue; }';
		const result = cssClassPositions(less);
		expect(result.get('foo')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});

	test('detached ruleset with newline before : is skipped', () => {
		// @rules\n: { .foo {} }; — newline before : with { after
		const less = '@rules\n: { .foo { color:red; } };\n.foo { color: blue; }';
		const result = cssClassPositions(less);
		expect(result.get('foo')).toStrictEqual({
			line: 3,
			column: 1,
		});
	});

	test('@page as Less variable name is skipped', () => {
		const less = '@page: { .foo { color:red; } };\n.foo { color: blue; }';
		const result = cssClassPositions(less, { fileName: 'x.less' });
		expect(result.get('foo')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});

	test('@supports as Less variable name is skipped', () => {
		const less = '@supports: { .foo { color:red; } };\n.foo { color: blue; }';
		const result = cssClassPositions(less, { fileName: 'x.less' });
		expect(result.get('foo')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});

	test('@supports with cross-line : as Less variable', () => {
		const less = '@supports\n: { .foo { color:red; } };\n.foo { color: blue; }';
		const result = cssClassPositions(less, { fileName: 'x.less' });
		expect(result.get('foo')).toStrictEqual({
			line: 3,
			column: 1,
		});
	});

	test('@extend with cross-line : as Less variable', () => {
		const less = '@extend\n: { .foo { color:red; } };\n.foo { color: blue; }';
		const result = cssClassPositions(less, { fileName: 'x.less' });
		expect(result.get('foo')).toStrictEqual({
			line: 3,
			column: 1,
		});
	});

	test('Less variable with ; inside function parens', () => {
		const less = '@rules: foo(data:text/css;charset=UTF-8,.x{});\n.x {}';
		const result = cssClassPositions(less);
		expect(result.get('x')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});

	test('mixin definition with { on next line', () => {
		const less = '.mixin()\n{ color:red; }\n.mixin {}';
		const result = cssClassPositions(less, { fileName: 'x.less' });
		expect(result.get('mixin')).toStrictEqual({
			line: 3,
			column: 1,
		});
	});

	test('simple Less variable assignment is skipped', () => {
		const less = '@color: red;\n.button { color: @color; }';
		const result = cssClassPositions(less);
		expect(result.get('button')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});

	test(':extend() with escaped quote does not swallow closing paren', () => {
		// Escaped " inside :extend() must not trigger string skipping
		const less = '.button:extend(.foo\\") { color: red; }\n.real {}';
		const result = cssClassPositions(less);
		expect(result.get('real')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});
});
