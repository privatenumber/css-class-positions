import { describe } from 'manten';

describe('css-class-positions', () => {
	// Unit tests
	import('./units/css-chars.ts');
	import('./units/css-identifier.ts');
	import('./units/scan-state.ts');

	// Integration tests by syntax
	import('./specs/css.ts');
	import('./specs/scss.ts');
	import('./specs/less.ts');
	import('./specs/sass.ts');
	import('./specs/stylus.ts');
	import('./specs/escapes.ts');

	// Integration tests by feature
	import('./specs/at-rules.ts');
	import('./specs/at-rules-general.ts');
	import('./specs/export.ts');
	import('./specs/attribute-selectors.ts');
	import('./specs/line-endings.ts');
	import('./specs/edge-cases.ts');
	import('./specs/line-comments.ts');
});
