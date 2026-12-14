const path = require('path');
const { getConfig } = require('react-native-builder-bob/babel-config');
const pkg = require('../package.json');

const root = path.resolve(__dirname, '..');

module.exports = getConfig(
  {
    presets: ['module:@react-native/babel-preset'],
    // Required by react-native-vision-camera frame processors ('worklet' functions)
    plugins: ['react-native-worklets-core/plugin'],
  },
  { root, pkg }
);
