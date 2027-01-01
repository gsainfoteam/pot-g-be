const path = require("path");

/**
 * @param {import("webpack").Configuration} options
 * @returns {import("webpack").Configuration}
 */
module.exports = function (options) {
  return {
    ...options,
    entry: {
      main: path.resolve(__dirname, "src/main.ts"),
      instrumentation: path.resolve(__dirname, "src/instrumentation.mts"),
    },
    output: {
      filename: "[name].js",
      path: path.resolve(__dirname, "dist", "src"),
      clean: true,
    },
  };
};
