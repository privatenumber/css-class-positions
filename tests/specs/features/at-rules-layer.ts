import { describe, test, expect } from 'manten';
import { cssClassPositions } from '../../../src/index.ts';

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
