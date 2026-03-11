/*
 * Heuristic scanner that finds CSS class selector positions across any
 * CSS-like syntax (CSS, SCSS, Less, Sass indented, Stylus, SugarSS).
 *
 * Design choice: scan character-by-character instead of parsing an AST.
 * AST parsers (PostCSS, etc.) only handle one syntax each. A scanner
 * works on all of them because it only needs to recognize `.className`
 * patterns while skipping non-selector contexts.
 *
 * The scanner skips: comments, strings, url(), @extend/@apply references,
 * @layer/@supports/@scope/@container/@import/@document headers, attribute
 * selectors, :export blocks, and Less :extend() / mixin calls.
 *
 * Known limitation: the scanner is context-free — it doesn't track whether
 * it's inside { } (declaration block) vs selector position. This means
 * `.identifier` in property values (e.g. `content: .bar`) can be a false
 * positive. See BUGS.md BUG-001 for details.
 *
 * CSS identifier spec: https://drafts.csswg.org/css-syntax-3/#consume-name
 * CSS escape spec: https://drafts.csswg.org/css-syntax-3/#consume-escaped-code-point
 */

import {
	isCssWhitespace,
	isIdentifierStart,
	isIdentifierChar,
	startsWithIgnoreAsciiCase,
	isNewline,
	isUrlStart,
	peekPastTrivia,
	scanLineForTerminator,
	isLessMixinStatement,
	readCssIdentifier,
} from './utils/css-chars.ts';
import {
	type ScanState,
	advance,
	skipBlockComment,
	skipLineComment,
	skipQuotedString,
	skipUrlFunction,
	skipUrlContent,
	skipLessVariableValue,
	skipTo,
} from './utils/scan-state.ts';

export type Position = {
	line: number;
	column: number;
};

export type Options = {

	/**
	 * Whether to treat // as a line comment.
	 * - `true` — always (SCSS/Less/Sass/Stylus)
	 * - `false` — never (pure CSS)
	 * - `'auto'` — heuristic: // is a comment unless inside parenthesized
	 *   at-rule headers after non-whitespace (URL path suppression)
	 *
	 * When not set, inferred from `fileName` if provided:
	 * `.css` → `false`, `.scss/.less/.sass/.styl/.sss` → `true`.
	 *
	 * @default 'auto'
	 */
	lineComments?: boolean | 'auto';

	/**
	 * File name or path of the CSS source. Used to infer `lineComments`
	 * from the file extension when `lineComments` is not explicitly set.
	 */
	fileName?: string;
};

// --- At-rule policy ---
// All handled at-rules and their behavior in one place.
// headerRules: skip header content (dotted names, selector conditions, etc.)
// semicolonOnly: subset that ends at ; not { (statement-only, no block body)
const headerRules = new Set(['layer', 'supports', 'when', 'else', 'scope', 'container', 'document', 'nest', 'import', 'apply', 'variant', 'custom-selector', 'custom-variant']);
const semicolonOnlyRules = new Set(['import', 'apply', 'custom-selector', 'custom-variant']);

// Fast guard: first chars of handled at-rules (both cases) plus \ and -
const atRuleFirstChars = new Set(String.raw`aAcCdDeEiIlLnNsSvVwW\-`);

const pagePseudoClasses = new Set(['first', 'left', 'right', 'blank']);

const lineCommentExtensions = new Set(['.scss', '.less', '.sass', '.styl', '.sss']);

const indentedSyntaxExtensions = new Set(['.sass', '.styl', '.sss']);

const getExtension = (fileName: string | undefined) => {
	if (!fileName) {
		return '';
	}
	const dot = fileName.lastIndexOf('.');
	return dot === -1 ? '' : fileName.slice(dot).toLowerCase();
};

const inferLineComments = (extension: string): boolean | 'auto' => {
	if (extension === '.css') {
		return false;
	}
	if (lineCommentExtensions.has(extension)) {
		return true;
	}
	return 'auto';
};

// Brace-based (.css/.scss/.less): newline is whitespace in headers.
// Indented (.sass/.styl/.sss): newline is a statement terminator.
// null: auto-detect via heuristic.
const inferIndentedSyntax = (extension: string): boolean | null => {
	if (indentedSyntaxExtensions.has(extension)) {
		return true;
	}
	if (extension === '.css' || lineCommentExtensions.has(extension)) {
		return false;
	}
	return null;
};

// Detect Less variable assignment: @ident: value; or @ident: { ... };
// Returns true if @ident is followed by : in a variable-assignment context.
// Exempt: @page:first/:left/:right/:blank (CSS page pseudo-classes).
const isLessVariableColon = (
	css: string,
	name: string,
	end: number,
	lineComments: boolean | 'auto',
): boolean => {
	if (css[end] === ':') {
		// Glued : — always variable unless @page:pseudo
		if (name === 'page') {
			const pseudoStart = peekPastTrivia(css, end + 1, true, lineComments);
			const pseudo = readCssIdentifier(css, pseudoStart).name.toLowerCase();
			return !pagePseudoClasses.has(pseudo);
		}
		return true;
	}
	// Spaced : — variable only if followed by { (detached ruleset),
	// not if followed by identifier (@page :first)
	const sameLine = peekPastTrivia(css, end, false, lineComments);
	if (css[sameLine] === ':') {
		const afterColon = peekPastTrivia(css, sameLine + 1, true, lineComments);
		return !isIdentifierStart(css.codePointAt(afterColon));
	}
	// Cross-line : — only for detached rulesets (: followed by {)
	const crossLine = peekPastTrivia(css, end, true, lineComments);
	if (css[crossLine] === ':') {
		return css[peekPastTrivia(css, crossLine + 1, true, lineComments)] === '{';
	}
	return false;
};

/*
 * Main scanner. Returns a Map of decoded class name → position of the '.' character.
 * Positions are 1-based. Records the first occurrence of each class (the definition site).
 */
export const cssClassPositions = (
	css: string,
	options?: Options,
): Map<string, Position> => {
	const extension = getExtension(options?.fileName);
	const lineComments = options?.lineComments ?? inferLineComments(extension);
	const indentedSyntax = inferIndentedSyntax(extension);
	const lessNamespaces = extension === '.less';
	// Map over Object.create(null): .get() is ~23x faster (V8 hash table vs dictionary mode)
	const positions = new Map<string, Position>();
	const state: ScanState = {
		i: 0,
		line: 1,
		column: 1,
	};

	let parenDepth = 0;

	while (state.i < css.length) {
		// --- Skip non-selector content ---
		// Order matters: url() must come before // to avoid treating :// as a comment.

		if (css[state.i] === '/' && css[state.i + 1] === '*') {
			skipBlockComment(css, state);
			continue;
		}

		// Fast path: raw url(
		// Identifier boundary: must not be a suffix of a larger name (e.g. myurl()
		if (isUrlStart(css.codePointAt(state.i)) && !isIdentifierChar(css.codePointAt(state.i - 1))
			&& startsWithIgnoreAsciiCase(css, state.i, 'url(')
			&& !startsWithIgnoreAsciiCase(css, state.i, 'url-prefix(')) {
			skipUrlFunction(css, state);
			continue;
		}

		// Fast path: raw url-prefix(, domain(, regexp(
		if (!isIdentifierChar(css.codePointAt(state.i - 1)) && (
			(isUrlStart(css.codePointAt(state.i)) && startsWithIgnoreAsciiCase(css, state.i, 'url-prefix('))
			|| ((css[state.i] === 'd' || css[state.i] === 'D') && startsWithIgnoreAsciiCase(css, state.i, 'domain('))
			|| ((css[state.i] === 'r' || css[state.i] === 'R') && startsWithIgnoreAsciiCase(css, state.i, 'regexp('))
		)) {
			let length = 11;
			if ((css[state.i] === 'd' || css[state.i] === 'D')) { length = 7; } else if ((css[state.i] === 'r' || css[state.i] === 'R')) { length = 7; }
			state.i += length;
			state.column += length;
			skipUrlContent(css, state);
			continue;
		}

		// Escaped or trivia-separated URL functions: url /*x*/(...), u\72l(...), etc.
		if (!isIdentifierChar(css.codePointAt(state.i - 1))
			&& (isUrlStart(css.codePointAt(state.i)) || css[state.i] === '\\' || css[state.i] === 'd' || css[state.i] === 'D' || css[state.i] === 'r' || css[state.i] === 'R')) {
			const urlId = readCssIdentifier(css, state.i);
			if (urlId.end > state.i) {
				const decoded = urlId.name.toLowerCase();
				if (
					(decoded === 'url' || decoded === 'url-prefix' || decoded === 'domain' || decoded === 'regexp')
					&& css[peekPastTrivia(css, urlId.end, true, lineComments)] === '('
				) {
					// Advance state past identifier + trivia + (
					if (urlId.consumedNewlines > 0) {
						state.line += urlId.consumedNewlines;
						state.column = urlId.end - urlId.lastNewlineEndIndex + 1;
					} else {
						state.column += urlId.end - state.i;
					}
					state.i = urlId.end;
					// Skip trivia between name and ( — use manual advance to avoid
					// skipTo's internal url() recognition triggering double-skip
					while (state.i < css.length && css[state.i] !== '(') {
						if (css[state.i] === '/' && css[state.i + 1] === '*') {
							skipBlockComment(css, state);
							continue;
						}
						advance(css, state);
					}
					if (state.i < css.length) {
						advance(css, state); // past (
					}
					skipUrlContent(css, state);
					continue;
				}
			}
		}

		// Line comment check — behavior depends on lineComments option.
		// In auto mode, suppress // inside parens (URL paths in image-set(), etc.)
		if (lineComments !== false
			&& css[state.i] === '/' && css[state.i + 1] === '/'
			&& css[state.i - 1] !== ':' && css[state.i - 1] !== '/'
			&& (lineComments === true || parenDepth === 0)) {
			skipLineComment(css, state);
			continue;
		}

		if (css[state.i] === '"' || css[state.i] === "'") {
			skipQuotedString(css, state);
			continue;
		}

		// Attribute selectors can contain dots that aren't class selectors: [data-type=.foo]
		if (css[state.i] === '[') {
			skipTo(css, state, ']', false, lineComments);
			continue;
		}

		// --- @-rule handling ---
		// Several @-rules contain class-like references that aren't definitions.
		// We skip their headers/bodies so they don't shadow real selectors.
		//
		// Fast char guard: only parse at-rules whose first char matches a handled rule
		if (css[state.i] === '@' && atRuleFirstChars.has(css[state.i + 1]!)) {
			const atRule = readCssIdentifier(css, state.i + 1);
			const atRuleName = atRule.name.toLowerCase().replace(/^-\w+-/, ''); // strip vendor prefix
			const hasSpaceAfter = isCssWhitespace(css.codePointAt(atRule.end))
			|| (css[atRule.end] === '/' && (css[atRule.end + 1] === '*' || css[atRule.end + 1] === '/'));

			// Less variable: @supports: value; or @layer: { .foo {} };
			if (isLessVariableColon(css, atRuleName, atRule.end, lineComments)) {
				skipTo(css, state, ':', false, lineComments);
				advance(css, state); // past :
				skipLessVariableValue(css, state, lineComments);
				continue;
			}

			// @extend / @extends (Stylus trailing-s variant)
			if (
				(atRuleName === 'extend' || atRuleName === 'extends')
			&& hasSpaceAfter
			) {
				let sawComma = false;
				while (state.i < css.length && css[state.i] !== ';') {
					if (css[state.i] === '/' && css[state.i + 1] === '*') {
						skipBlockComment(css, state);
						continue;
					}
					if (lineComments !== false
						&& css[state.i] === '/' && css[state.i + 1] === '/'
						&& css[state.i - 1] !== ':'
						&& css[state.i - 1] !== '/') {
						skipLineComment(css, state);
						continue;
					}
					// Skip strings so ; inside ";" doesn't terminate early
					if (css[state.i] === '"' || css[state.i] === "'") {
						skipQuotedString(css, state);
						continue;
					}
					if (isNewline(css[state.i]) && !sawComma) {
						// No comma seen → peek past whitespace/comments for one on next line
						const peek = peekPastTrivia(css, state.i + 1, true, lineComments);
						if (css[peek] !== ',') {
							break; // Sass: newline without comma = end of @extend
						}
					}
					if (!isNewline(css[state.i])) {
						if (css[state.i] === ',') {
							sawComma = true;
						} else if (!isCssWhitespace(css.codePointAt(state.i))) {
							sawComma = false;
						}
					}
					advance(css, state);
				}
				continue;
			}

			// @layer / @supports / @scope / @container / @document / @nest / @import /
			// @apply / @custom-selector / @custom-variant
			// These at-rules have headers that can contain dotted names, selector
			// conditions, or style queries — none of which are class definitions.
			//
			// The header can span multiple lines in CSS but not in Sass (no ; or {).
			// To handle both:
			// 1. Track paren depth: \n inside (...) is always whitespace
			// 2. After \n at depth 0, decide CSS vs Sass:
			//    - Definite CSS: comma-ended, or next token is (, ", ', and/or/not/to
			//    - Ambiguous: continue only if the line contains ; or trailing {
			//    - Otherwise: assume Sass body, stop
			//
			// Inside parens, suppress // as line comments (URL paths like a//b)
			if (headerRules.has(atRuleName)) {
				const semicolonOnly = semicolonOnlyRules.has(atRuleName);
				const baseTerminators = semicolonOnly ? ';\n' : ';{\n';
				// For semicolonOnly at-rules in Sass, deeper-indented lines are args
				const atRuleIndent = state.column - 1; // 0-based indent of the @ char
				let depth = 0;
				let lastNonWs = '';
				while (state.i < css.length) {
					const beforeSkip = state.i;
					// Inside parens, only stop at () — ; and { inside parens are data
					// (e.g. data URIs, selector arguments with escaped url)
					const terminators = depth > 0 ? '()' : `${baseTerminators}()`;
					skipTo(css, state, terminators, depth > 0, lineComments);
					// Track last non-ws char from what skipTo consumed (skipping comments)
					for (let scan = beforeSkip; scan < state.i; scan += 1) {
						if (css[scan] === '/' && css[scan + 1] === '/') {
							break;
						}
						if (css[scan] === '/' && css[scan + 1] === '*') {
							scan += 2;
							while (scan < state.i && !(css[scan] === '*' && css[scan + 1] === '/')) {
								scan += 1;
							}
							scan += 1;
							continue;
						}
						if (css[scan] !== ' ' && css[scan] !== '\t' && !isNewline(css[scan])) {
							lastNonWs = css[scan]!;
						}
					}
					if (css[state.i] === '(') {
						depth += 1;
						lastNonWs = '(';
						advance(css, state);
						continue;
					}
					if (css[state.i] === ')') {
						if (depth > 0) {
							depth -= 1;
						}
						lastNonWs = ')';
						advance(css, state);
						continue;
					}
					// Inside parens, \n is just whitespace (e.g. @supports selector(\n .foo\n))
					if (isNewline(css[state.i]) && depth > 0) {
						advance(css, state);
						continue;
					}
					if (!isNewline(css[state.i])) {
						break; // hit ; or { — header is done
					}

					// At a newline with depth 0 — decide: CSS continuation or Sass body?

					// Brace-based syntax (.css/.scss/.less): newline is whitespace
					// in block at-rule headers. semicolonOnly at-rules (@apply,
					// @import, etc.) still need \n as a terminator since they
					// end at ; not {.
					if (indentedSyntax === false && !semicolonOnly) {
						advance(css, state);
						continue;
					}

					const peek = peekPastTrivia(css, state.i + 1, true, lineComments);
					// Tier 1: Definite CSS header continuation tokens
					const keywordAt = (keyword: string) => (
						startsWithIgnoreAsciiCase(css, peek, keyword)
					&& !isIdentifierChar(css.codePointAt(peek + keyword.length))
					);
					const isDefiniteContinuation = lastNonWs === ','
					|| css[peek] === '('
					|| css[peek] === ','
					|| css[peek] === '"'
					|| css[peek] === "'"
					|| keywordAt('and')
					|| keywordAt('or')
					|| keywordAt('not')
					|| keywordAt('to');
					if (!isDefiniteContinuation) {
					// Indented syntax (.sass/.styl/.sss): only tier 1 tokens
					// continue headers — everything else is a new statement.
						if (indentedSyntax === true) {
							break;
						}
						// Sass indent check: for semicolonOnly at-rules, deeper-
						// indented lines are arguments, not new selectors.
						if (semicolonOnly) {
							let nextIndent = 0;
							let j = state.i + 1;
							if (css[state.i] === '\r' && css[j] === '\n') {
								j += 1;
							}
							while (j < css.length && (css[j] === ' ' || css[j] === '\t')) {
								nextIndent += 1;
								j += 1;
							}
							if (nextIndent <= atRuleIndent) {
								break;
							}
							// Deeper indent = args, continue scanning
							advance(css, state);
							continue;
						}
						// Tier 2: Ambiguous content — could be CSS header or Sass body.
						// For at-rules with bodies (@supports, @layer, @scope, etc.),
						// lines starting with selector chars are always new rules.
						// For statement-only at-rules (@apply, @import, @custom-*),
						// .className is valid header content (references, not definitions).
						const peekChar = css[peek];
						// @nest headers contain selectors — don't break on selector chars
						if (!semicolonOnly && atRuleName !== 'nest' && (peekChar === '.' || peekChar === '&' || peekChar === '#' || peekChar === '@')) {
							break;
						}
						// Scan the line for CSS terminators at depth 0.
						const lineScanResult = scanLineForTerminator(css, peek, semicolonOnly, lineComments);
						const { found: hasCssTerminator, end: scan } = lineScanResult;
						if (!hasCssTerminator) {
						// Tier 3: scan subsequent lines for { or ; to determine if
						// this is a CSS multi-line header (terminator on a later line).
						// Stop if we hit a non-indented line or selector start.
							let ahead = scan;
							let foundTerminator = false;
							while (ahead < css.length) {
								while (ahead < css.length && isNewline(css[ahead])) {
									ahead += 1;
								}
								const lineStart = ahead;
								while (ahead < css.length && (css[ahead] === ' ' || css[ahead] === '\t')) {
									ahead += 1;
								}
								const ch = css[ahead];
								// { or ; at start of line = terminator
								// { only counts for block at-rules (not semicolonOnly)
								if (ch === ';' || (!semicolonOnly && ch === '{')) {
									foundTerminator = true;
									break;
								}
								// Non-indented = not a header continuation.
								// Selector start (. & # @) breaks for block at-rules (except @nest).
								// semicolonOnly at-rules allow . in headers (class references).
								const selectorBreak = !semicolonOnly && atRuleName !== 'nest'
								&& (ch === '.' || ch === '&' || ch === '#' || ch === '@');
								if (ahead === lineStart || selectorBreak || ch === undefined) {
									break;
								}
								const lineScan = scanLineForTerminator(css, ahead, semicolonOnly, lineComments);
								ahead = lineScan.end;
								foundTerminator = lineScan.found;
								if (foundTerminator) {
									break;
								}
								// Advance past rest of line (// comment may have stopped mid-line)
								while (ahead < css.length && !isNewline(css[ahead])) {
									ahead += 1;
								}
							}
							if (!foundTerminator) {
								break;
							}
						}
					}
					advance(css, state);
				}
				continue;
			}
		}

		// Less variable assignment: @ident: value; or @ident: { .foo {} };
		if (css[state.i] === '@' && isIdentifierStart(css.codePointAt(state.i + 1))) {
			const variableId = readCssIdentifier(css, state.i + 1);
			if (isLessVariableColon(css, variableId.name.toLowerCase(), variableId.end, lineComments)) {
				skipTo(css, state, ':', false, lineComments);
				advance(css, state); // past :
				skipLessVariableValue(css, state, lineComments);
				continue;
			}
		}

		// :export { ... } — CSS Modules value mapping, not selectors
		// :extend(...) — Less syntax for extending selectors (reference, not definition)
		// Also match escaped forms like :\65 xport via \ check
		if (css[state.i] === ':' && (css[state.i + 1] === 'e' || css[state.i + 1] === 'E' || css[state.i + 1] === '\\')) {
			const pseudo = readCssIdentifier(css, state.i + 1);
			const pseudoName = pseudo.name.toLowerCase();
			if (pseudoName === 'export') {
				if (pseudo.consumedNewlines > 0) {
					state.line += pseudo.consumedNewlines;
					state.column = pseudo.end - pseudo.lastNewlineEndIndex + 1;
				} else {
					state.column += pseudo.end - state.i;
				}
				state.i = pseudo.end;
				// Skip to { (CSS) or \n (Sass indented — no braces)
				skipTo(css, state, '{\n', false, lineComments);
				// If we stopped at \n, peek for { on next line (Allman brace style)
				if (state.i < css.length && isNewline(css[state.i])) {
					// Peek past whitespace, newlines, and comments for { (Allman brace style)
					const peek = peekPastTrivia(css, state.i + 1, true, lineComments);
					if (css[peek] === '{') {
						// Use skipTo to advance to { — blind advance() would stop
						// at { inside comments (e.g. /* { } */ before the real {)
						skipTo(css, state, '{', false, lineComments);
					}
				}
				if (state.i < css.length && css[state.i] === '{') {
					skipTo(css, state, '}', false, lineComments);
				} else if (state.i < css.length && isNewline(css[state.i])) {
					// Sass indented :export — consume indented body lines
					while (state.i < css.length) {
						advance(css, state);
						if (state.i >= css.length || !isNewline(css[state.i])) {
							// Skip block comments that may span lines
							if (state.i < css.length && css[state.i] === '/' && css[state.i + 1] === '*') {
								skipBlockComment(css, state);
								continue;
							}
							// Check if next line is indented
							if (state.i < css.length && css[state.i] !== ' ' && css[state.i] !== '\t') {
								break; // Not indented — end of :export body
							}
							// Skip the rest of the indented line
							while (state.i < css.length && !isNewline(css[state.i])) {
								if (css[state.i] === '/' && css[state.i + 1] === '*') {
									skipBlockComment(css, state);
									continue;
								}
								advance(css, state);
							}
						}
					}
				}
				continue;
			}
			// Less :extend(...) — peek for ( past trivia, then use skipTo to
			// advance state (preserves line/column tracking across newlines)
			if (pseudoName === 'extend' && css[peekPastTrivia(css, pseudo.end, true, lineComments)] === '(') {
				skipTo(css, state, '(', false, lineComments); // advance past :extend and trivia to (
				// Skip to matching ) — tracks paren depth and skips strings/comments
				// so ) inside ")" or /* ) */ doesn't close early
				let extendDepth = 1;
				advance(css, state); // consume the opening (
				while (state.i < css.length && extendDepth > 0) {
					if (css[state.i] === '\\') {
						advance(css, state);
						if (state.i < css.length) {
							advance(css, state);
						}
						continue;
					}
					if (css[state.i] === '"' || css[state.i] === "'") {
						skipQuotedString(css, state);
						continue;
					}
					if (css[state.i] === '/' && css[state.i + 1] === '*') {
						skipBlockComment(css, state);
						continue;
					}
					if (lineComments !== false
						&& css[state.i] === '/' && css[state.i + 1] === '/'
						&& css[state.i - 1] !== ':'
						&& css[state.i - 1] !== '/') {
						skipLineComment(css, state);
						continue;
					}
					if (css[state.i] === '(') {
						extendDepth += 1;
					} else if (css[state.i] === ')') {
						extendDepth -= 1;
						if (extendDepth === 0) {
							break;
						}
					}
					advance(css, state);
				}
				continue;
			}
		}

		// --- Class selector detection ---
		// A class selector is . followed by a valid CSS identifier start character.
		// Additional checks filter out non-selector patterns:
		// - Property values: : before . means it's a value (content: .bar), not a selector
		// - .-digit: invalid per CSS spec (- must be followed by -, letter, escape, or non-ASCII)
		// - .name(): Less mixin call
		// - .name-#{}: SCSS/Sass/Stylus interpolation → unknowable, discard partial
		// - .name-@{}: Less interpolation → same
		// - First occurrence wins (definition site heuristic)
		if (
			css[state.i] === '.'
			&& isIdentifierStart(css.codePointAt(state.i + 1))
			&& !(css[state.i + 1] === '-' && !isIdentifierStart(css.codePointAt(state.i + 2)))
		) {
			const identifier = readCssIdentifier(css, state.i + 1);

			// Backward look: if the nearest non-trivia before . is :, this is
			// a property value (content: .bar, color:.bar), not a class selector.
			// Skips whitespace, newlines, and block comments (handles multi-line values).
			// Safe: pseudo-classes (:hover .bar) have identifier chars between : and .
			// and functional pseudos (:global(.bar)) have ( between : and .
			let back = state.i - 1;
			while (back >= 0) {
				if (css[back] === ' ' || css[back] === '\t' || isNewline(css[back])) {
					back -= 1;
				} else if (css[back] === '/' && css[back - 1] === '*') {
					// Reverse-skip block comment: */ ... /*
					back -= 2;
					while (back > 0 && !(css[back] === '*' && css[back - 1] === '/')) {
						back -= 1;
					}
					back -= 2;
				} else {
					break;
				}
			}
			const isPropertyValue = css[back] === ':';

			// Cheap rejections first, expensive isLessMixinStatement last
			if (
				identifier.name
				&& !isPropertyValue
				&& !positions.has(identifier.name)
				&& !(css[identifier.end] === '#' && css[identifier.end + 1] === '{') // SCSS #{}
				&& !(css[identifier.end] === '@' && css[identifier.end + 1] === '{') // Less @{}
				&& !(css[identifier.end] === '{' && identifier.name.endsWith('-') && isIdentifierChar(css.codePointAt(identifier.end + 1))) // Stylus -{var}
				&& !isLessMixinStatement(css, identifier.end, lineComments, lessNamespaces)
			) {
				positions.set(identifier.name, {
					line: state.line,
					column: state.column,
				});
			}

			if (identifier.end > state.i + 1) {
				// If escape sequences consumed newlines, sync line/column state
				if (identifier.consumedNewlines > 0) {
					state.line += identifier.consumedNewlines;
					// Column = distance from last newline to identifier end
					state.column = identifier.end - identifier.lastNewlineEndIndex;
				} else {
					state.column += identifier.end - (state.i + 1);
				}
				state.i = identifier.end - 1;
			}
		}

		// Track paren depth for // suppression inside function args
		if (css[state.i] === '(') {
			parenDepth += 1;
		} else if (css[state.i] === ')' && parenDepth > 0) {
			parenDepth -= 1;
		}

		advance(css, state);
	}

	return positions;
};
