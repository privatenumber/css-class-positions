import { run, bench, summary } from 'mitata';
import postcss from 'postcss';
import postcssSCSS from 'postcss-scss';
import postcssLess from 'postcss-less';
import { cssClassPositions } from '../src/index.ts';

// Generate realistic CSS of varying sizes
const generateCss = (classCount: number) => {
	const lines: string[] = [];
	for (let i = 0; i < classCount; i += 1) {
		lines.push(`.class-${i} { color: red; background: url(http://example.com/img.png); }`);
	}
	return lines.join('\n');
};

const generateScss = (classCount: number) => {
	const lines: string[] = [];
	for (let i = 0; i < classCount; i += 1) {
		lines.push(`.component-${i} {
  color: red;
  // line comment
  &.active { color: blue; }
  &:hover { color: green; }
}`);
	}
	return lines.join('\n');
};

const generateLess = (classCount: number) => {
	const lines: string[] = [];
	for (let i = 0; i < classCount; i += 1) {
		lines.push(`.component-${i} {
  color: red;
  .mixin();
  &.active { color: blue; }
}`);
	}
	return lines.join('\n');
};

// PostCSS: parse + walk to extract class positions
// Processor hoisted outside timed iterations — benchmark measures parse + walk, not construction
const processor = postcss();
const postcssExtract = (source: string, syntax?: postcss.Syntax) => {
	const result = new Map<string, { line: number;
		column: number; }>();
	const { root } = processor.process(source, {
		syntax,
		from: undefined,
	});
	root.walkRules((rule) => {
		const selectorText = rule.selector;
		const ruleSource = rule.source;
		if (!ruleSource?.start) {
			return;
		}
		// Extract .className from selector
		const classRegex = /\.([a-z_-][\w-]*)/gi;
		let match = classRegex.exec(selectorText);
		while (match !== null) {
			const name = match[1]!;
			if (!result.has(name)) {
				result.set(name, {
					line: ruleSource.start.line,
					column: ruleSource.start.column,
				});
			}
			match = classRegex.exec(selectorText);
		}
	});
	return result;
};

const smallCss = generateCss(50);
const mediumCss = generateCss(500);
const largeCss = generateCss(5000);

const smallScss = generateScss(50);
const mediumScss = generateScss(500);

const smallLess = generateLess(50);

// Duplicate-heavy: same 10 classes repeated 500 times
const duplicateCss = Array.from({ length: 500 }, (_, i) => `.class-${i % 10} { color: red; background: url(http://example.com/img.png); }`).join('\n');

// URL-free variants — isolate scanner cost from URL skipping
const generateCssNoUrl = (count: number) => Array.from({ length: count }, (_, i) => `.class-${i} { color: red; margin: 10px; font-size: 14px; }`).join('\n');

const mediumCssNoUrl = generateCssNoUrl(500);
const duplicateCssNoUrl = Array.from({ length: 500 }, (_, i) => `.class-${i % 10} { color: red; margin: 10px; }`).join('\n');

// Header-heavy: lots of at-rule headers with selector() conditions
const headerCss = Array.from({ length: 200 }, (_, i) => `
@supports selector(.s${i}) and (display: grid) {
  @layer components {
    .class-${i} { color: red; }
  }
}`).join('\n');

summary(() => {
	bench('css-class-positions: 50 classes', () => {
		cssClassPositions(smallCss);
	});

	bench('postcss parse + walk: 50 classes', () => {
		postcssExtract(smallCss);
	});
});

summary(() => {
	bench('css-class-positions: 500 classes', () => {
		cssClassPositions(mediumCss);
	});

	bench('postcss parse + walk: 500 classes', () => {
		postcssExtract(mediumCss);
	});
});

summary(() => {
	bench('css-class-positions: 5000 classes', () => {
		cssClassPositions(largeCss);
	});

	bench('postcss parse + walk: 5000 classes', () => {
		postcssExtract(largeCss);
	});
});

summary(() => {
	bench('css-class-positions: SCSS 50 classes', () => {
		cssClassPositions(smallScss, { fileName: 'x.scss' });
	});

	bench('postcss-scss parse + walk: SCSS 50 classes', () => {
		postcssExtract(smallScss, postcssSCSS);
	});
});

summary(() => {
	bench('css-class-positions: SCSS 500 classes', () => {
		cssClassPositions(mediumScss, { fileName: 'x.scss' });
	});

	bench('postcss-scss parse + walk: SCSS 500 classes', () => {
		postcssExtract(mediumScss, postcssSCSS);
	});
});

summary(() => {
	bench('css-class-positions: Less 50 classes', () => {
		cssClassPositions(smallLess, { fileName: 'x.less' });
	});

	bench('postcss-less parse + walk: Less 50 classes', () => {
		postcssExtract(smallLess, postcssLess);
	});
});

summary(() => {
	bench('css-class-positions: 500 duplicates (10 unique)', () => {
		cssClassPositions(duplicateCss);
	});

	bench('postcss parse + walk: 500 duplicates (10 unique)', () => {
		postcssExtract(duplicateCss);
	});
});

// --- Workload isolation benchmarks ---

summary(() => {
	bench('500 unique, with url()', () => {
		cssClassPositions(mediumCss);
	});

	bench('500 unique, no url()', () => {
		cssClassPositions(mediumCssNoUrl);
	});
});

summary(() => {
	bench('500 duplicates, with url()', () => {
		cssClassPositions(duplicateCss);
	});

	bench('500 duplicates, no url()', () => {
		cssClassPositions(duplicateCssNoUrl);
	});
});

summary(() => {
	bench('200 header-heavy at-rules', () => {
		cssClassPositions(headerCss);
	});

	bench('postcss parse + walk: 200 header-heavy', () => {
		postcssExtract(headerCss);
	});
});

await run();
