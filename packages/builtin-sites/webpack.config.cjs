const path = require('node:path');
const HtmlWebpackPlugin = require('html-webpack-plugin');

const provider = path.join(__dirname, 'src/Providers/Video');
const output = path.join(__dirname, 'dist/Providers/Video');
const typescript = {
  test: /\.tsx?$/,
  exclude: /node_modules/,
  use: { loader: 'ts-loader', options: {
    configFile: path.join(__dirname, 'tsconfig.renderer.json'), transpileOnly: true,
    compilerOptions: { module: 'ESNext' },
  } },
};
const common = {
  resolve: { extensions: ['.tsx', '.ts', '.js'], alias: {
    react: path.dirname(require.resolve('react/package.json')),
    'react-dom': path.dirname(require.resolve('react-dom/package.json')),
  } },
  module: { parser: { javascript: { createRequire: false } }, rules: [typescript] },
};
module.exports = [
  {
    ...common, name: 'video-provider-panel', target: 'web',
    entry: path.join(provider, 'Renderer/Menu/Index.tsx'),
    output: { path: path.join(output, 'Panels/Library'), filename: 'index.js', clean: true },
    module: { ...common.module, rules: [typescript,
      { test: /\.css$/, use: ['style-loader', 'css-loader'] },
      { test: /\.(png|jpe?g|gif|webp|svg)$/i, type: 'asset/resource' },
    ] },
    plugins: [new HtmlWebpackPlugin({
      template: path.join(provider, 'Renderer/Menu/Index.html'), filename: 'index.html',
    })],
  },

  {
    ...common, name: 'video-provider-renderer', target: 'web',
    entry: path.join(provider, 'Renderer/Index.tsx'),
    output: { path: path.join(output, 'Renderer'), filename: 'index.js', clean: true },
    module: { ...common.module, rules: [typescript,
      { test: /\.css$/, use: ['style-loader', 'css-loader'] },
      { test: /\.(png|jpe?g|gif|webp|svg)$/i, type: 'asset/resource' },
    ] },
    plugins: [new HtmlWebpackPlugin({
      template: path.join(provider, 'Renderer/Index.html'), filename: 'index.html',
    })],
  },
];
