/** Colour literals live in src/ide/theme.css only (IDE-PACKAGE-R003.1). */
export default {
  rules: {
    'color-no-hex': true,
    'color-named': 'never',
    'function-disallowed-list': ['rgb', 'rgba', 'hsl', 'hsla', 'hwb', 'lab', 'lch', 'oklab', 'oklch', 'color', 'color-mix'],
  },
  overrides: [{ files: ['src/ide/theme.css'], rules: { 'color-no-hex': null, 'color-named': null, 'function-disallowed-list': null } }],
}
