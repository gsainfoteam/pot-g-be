const tseslint = require("typescript-eslint");
const globals = require("globals");
const prettier = require("eslint-plugin-prettier/recommended");

module.exports = tseslint.config(
  { ignores: ["dist/**", "admin/**", "coverage/**"] },
  {
    files: ["**/*.ts", "**/*.mts"],
    extends: [...tseslint.configs.recommended, prettier],
    languageOptions: {
      globals: { ...globals.node, ...globals.jest },
      parserOptions: { project: "./tsconfig.json", tsconfigRootDir: __dirname },
    },
    rules: {
      "@typescript-eslint/no-explicit-any": "off",
      "prettier/prettier": ["error", { endOfLine: "auto" }],
    },
  },
);
