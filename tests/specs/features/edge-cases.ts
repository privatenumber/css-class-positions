import { describe, test, expect } from 'manten';
import { cssClassPositions } from '../../../src/index.ts';

describe('edge cases', () => {
	test('empty string', () => {
		const result = cssClassPositions('');
		expect(result.size).toBe(0);
	});

	test('property value .bar after colon is not a class', () => {
		// .bar in "content: .bar" is a property value, not a selector
		const css = '.card { content: .bar; }\n.bar {}';
		const result = cssClassPositions(css);
		expect(result.get('bar')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});

	test('minified property value after colon is not a class', () => {
		const css = '.card{color:.bar}\n.bar{}';
		const result = cssClassPositions(css);
		expect(result.get('bar')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});

	test('custom property value after colon is not a class', () => {
		const css = '.card { --my-var: .bar; }\n.bar {}';
		const result = cssClassPositions(css);
		expect(result.get('bar')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});

	test(':hover .bar is still a selector (not property value)', () => {
		const result = cssClassPositions(':hover .bar {}');
		expect(result.get('bar')).toStrictEqual({
			line: 1,
			column: 8,
		});
	});

	test(':hover.bar compound is still a selector', () => {
		const result = cssClassPositions(':hover.bar {}');
		expect(result.get('bar')).toStrictEqual({
			line: 1,
			column: 7,
		});
	});

	test(':global(.bar) is still a selector', () => {
		const result = cssClassPositions(':global(.bar) {}');
		expect(result.get('bar')).toStrictEqual({
			line: 1,
			column: 9,
		});
	});

	test('SCSS nested .child after { is still a selector', () => {
		const result = cssClassPositions('.card { .nested {} }');
		expect(result.get('nested')).toStrictEqual({
			line: 1,
			column: 9,
		});
	});

	test('property value with newline before .bar is not a class', () => {
		const css = '.card {\n  color:\n    .bar;\n}\n.bar {}';
		const result = cssClassPositions(css);
		expect(result.get('bar')).toStrictEqual({
			line: 5,
			column: 1,
		});
	});

	test('property value with comment before .bar is not a class', () => {
		const css = '.card {\n  color: /* comment */\n    .bar;\n}\n.bar {}';
		const result = cssClassPositions(css);
		expect(result.get('bar')).toStrictEqual({
			line: 5,
			column: 1,
		});
	});

	test('no class selectors', () => {
		const result = cssClassPositions('div { color: red; }');
		expect(result.size).toBe(0);
	});

	test('only comments', () => {
		const result = cssClassPositions('/* .button {} */');
		expect(result.size).toBe(0);
	});

	test('only strings', () => {
		const result = cssClassPositions('".button"');
		expect(result.size).toBe(0);
	});

	test('decimal in margin/opacity', () => {
		const css = '.button { margin: 0.5em; opacity: 0.75; }';
		const result = cssClassPositions(css);
		expect(result.has('5em')).toBe(false);
		expect(result.has('75')).toBe(false);
	});

	test('decimal in border width', () => {
		const result = cssClassPositions('.box { border: 1.5px solid red; }');
		expect(result.has('5px')).toBe(false);
	});

	test('shorthand decimal without leading zero', () => {
		const result = cssClassPositions('.box { opacity: .5; }');
		expect(result.has('5')).toBe(false);
	});

	test('decimal in transform', () => {
		const result = cssClassPositions('.box { transform: scale(1.5); }');
		expect(result.has('5')).toBe(false);
	});

	test('decimal in rgba alpha', () => {
		const result = cssClassPositions('.box { color: rgba(0, 0, 0, 0.5); }');
		expect(result.has('5')).toBe(false);
	});

	test('decimal in calc', () => {
		const result = cssClassPositions('.box { width: calc(100% - 0.5rem); }');
		expect(result.has('5rem')).toBe(false);
	});

	test('decimal in line-height shorthand', () => {
		const result = cssClassPositions('.box { font: 16px/1.5 sans-serif; }');
		expect(result.has('5')).toBe(false);
	});

	test('decimal in multiple values', () => {
		const result = cssClassPositions('.box { margin: 0.5em 1.2em 0.75em 1.0em; }');
		expect(result.has('5em')).toBe(false);
		expect(result.has('2em')).toBe(false);
		expect(result.has('75em')).toBe(false);
		expect(result.has('0em')).toBe(false);
	});

	test('decimal in transition', () => {
		const result = cssClassPositions('.box { transition: all 0.3s ease; }');
		expect(result.has('3s')).toBe(false);
	});

	test('decimal in animation', () => {
		const result = cssClassPositions('.box { animation: fade 0.5s 0.2s ease-in; }');
		expect(result.has('5s')).toBe(false);
		expect(result.has('2s')).toBe(false);
	});

	test('minified CSS (no whitespace)', () => {
		const css = '.a{color:red}.b{color:blue}.c{color:green}';
		const result = cssClassPositions(css);
		expect(result.get('a')).toStrictEqual({
			line: 1,
			column: 1,
		});
		expect(result.get('b')).toStrictEqual({
			line: 1,
			column: 14,
		});
		expect(result.get('c')).toStrictEqual({
			line: 1,
			column: 28,
		});
	});

	test('very long file scans completely', () => {
		const lines = Array.from(
			{ length: 1000 },
			(_, index) => `.class-${index} { color: red; }`,
		);
		const css = lines.join('\n');
		const result = cssClassPositions(css);
		expect(result.get('class-0')).toStrictEqual({
			line: 1,
			column: 1,
		});
		expect(result.get('class-999')).toStrictEqual({
			line: 1000,
			column: 1,
		});
		expect(result.size).toBe(1000);
	});

	test('.foo-{} trailing hyphen class is not dropped', () => {
		// .foo-{} is valid CSS — the { is a rule body, not Stylus interpolation
		const result = cssClassPositions('.foo-{}');
		expect(result.get('foo-')).toStrictEqual({
			line: 1,
			column: 1,
		});
	});

	test('.-digit is not a valid class selector', () => {
		const css = String.raw`.-5 {}
.-\35 {}`;
		const result = cssClassPositions(css);
		expect(result.get('-5')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});

	test('Less @{} interpolation is skipped', () => {
		const css = '.item-@{name} {}\n.item-primary {}';
		const result = cssClassPositions(css);
		expect(result.has('item-')).toBe(false);
		expect(result.get('item-primary')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});

	test('// inside non-url() function args is suppressed in auto mode', () => {
		const css = '.icon{background:image-set(http://a//b.png 1x)}.button{}';
		const result = cssClassPositions(css);
		expect(result.get('button')).toBeDefined();
	});
});
