const path = require('path');
const CopyPlugin = require('copy-webpack-plugin');
const HtmlWebpackPlugin = require('html-webpack-plugin');

const extensionConfig = {
  name: 'extension',
  entry: {
    background: './src/background/index.ts',
    popup: './src/popup/index.tsx',
    'content-scripts/diagnostics': './src/diagnostics/index.ts',
  },
  output: {
    path: path.resolve(__dirname, 'dist'),
    filename: '[name].js',
    clean: true,
  },
  module: {
    rules: [
      {
        test: /\.tsx?$/,
        use: 'ts-loader',
        exclude: [/node_modules/, /\.test\.tsx?$/, /setupTests\.ts$/],
      },
      {
        test: /\.css$/,
        use: ['style-loader', 'css-loader', 'postcss-loader'],
      },
    ],
  },
  resolve: {
    extensions: ['.tsx', '.ts', '.js'],
    alias: {
      '@': path.resolve(__dirname, 'src'),
      '@shared': path.resolve(__dirname, 'src/shared'),
      '@background': path.resolve(__dirname, 'src/background'),
      '@popup': path.resolve(__dirname, 'src/popup'),
    },
  },
  plugins: [
    new HtmlWebpackPlugin({
      template: './src/popup/popup.html',
      filename: 'popup.html',
      chunks: ['popup'],
    }),
    new CopyPlugin({
      patterns: [
        { from: 'src/manifest.json', to: 'manifest.json' },
        { from: 'src/assets', to: 'assets', noErrorOnMissing: true },
        { from: 'src/content-scripts', to: 'content-scripts' },
      ],
    }),
  ],
  devtool: 'cheap-module-source-map',
};

// Standalone web-page build of the popup (chrome.* stubbed with localStorage + demo data).
// Written to dist-web/ so it never ends up in the extension package.
const webConfig = {
  ...extensionConfig,
  name: 'web',
  entry: { app: './src/web/index.tsx' },
  output: {
    path: path.resolve(__dirname, 'dist-web'),
    filename: '[name].js',
    clean: true,
  },
  plugins: [
    new HtmlWebpackPlugin({
      template: './src/popup/popup.html',
      filename: 'index.html',
      chunks: ['app'],
    }),
  ],
};

module.exports = [extensionConfig, webConfig];
