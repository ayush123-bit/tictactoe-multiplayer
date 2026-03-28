const path = require("path");

module.exports = {
  mode: "production",
  entry: "./main.ts",
  module: {
    rules: [
      {
        test: /\.tsx?$/,
        use: {
          loader: "ts-loader",
          options: {
            transpileOnly: true, // Skip type checks for faster build
          },
        },
        exclude: /node_modules/,
      },
    ],
  },
  resolve: {
    extensions: [".tsx", ".ts", ".js"],
  },
output: {
    filename: "main.js",
    path: path.resolve(__dirname, "build"),
    iife: false,  // Don't wrap in IIFE
},
  optimization: {
    minimize: false,
  },
  target: "node",
};
