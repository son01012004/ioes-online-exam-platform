module.exports = {
	env: {
		browser: true,
		es2021: true,
		node: true,
	},
	extends: [
		'eslint:recommended',
		'plugin:react/recommended',
		'plugin:@typescript-eslint/recommended',
		'plugin:react-hooks/recommended',
		'plugin:jsx-a11y/recommended',
	],
	parser: '@typescript-eslint/parser',
	parserOptions: {
		ecmaFeatures: { jsx: true },
		ecmaVersion: 'latest',
		sourceType: 'module',
	},
	plugins: ['react', '@typescript-eslint', 'jsx-a11y', 'import'],
	rules: {
		'react/react-in-jsx-scope': 'off',
		// Chống import trùng lặp và barrel re-export sai (gây lỗi TS2308/TS2614).
		// import/no-unresolved không bật vì eslint-import-resolver chưa hỗ trợ path alias của TS.
		'import/no-duplicates': 'error',
		'import/export': 'error',
	},
	settings: {
		react: { version: 'detect' },
	},
}
