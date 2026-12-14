const playRuntime = require('./scripts/play-android-runtime.json');

module.exports = ({ config }) => {
  // Only the compatibility-checked OTA command targets the existing Play binary.
  // Normal EAS builds retain the fingerprint policy from app.json.
  if (process.env.PLAY_STORE_OTA !== '1') return config;
  return {
    ...config,
    android: { ...config.android, runtimeVersion: playRuntime.runtimeVersion },
  };
};
