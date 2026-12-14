# OTA updates for the existing Google Play app

The production Android build `b4537717-3efe-4cea-83dd-39aa025752d1`
(version code 8) uses runtime `34438c59a91643d6161040ca49acef7e05a0a823`.
Updates published under a different runtime cannot reach that build.

Check compatibility and publish from this checkout:

```sh
npm run check:play:android
npm run update:play:android -- --message "Stories and admin correction replies"
```

The publish command verifies native dependency, autolinking, plugin, asset and
configuration inputs against the fingerprint retrieved from that Play build.
It ignores web-only Expo settings, Git ignore metadata and npm command scripts.
`expo-constants` is pinned to the build's `58.0.15` version.
If a native input changes, the command stops before uploading.

Only this command sets `PLAY_STORE_OTA=1`, which selects the existing Android
runtime through `app.config.js`. Normal builds continue using the automatic
fingerprint policy in `app.json`. Keep notification and multiple-photo work
stashed when publishing this release.

The command targets Android, the `production` channel and the `production` EAS
environment. After publishing, reopen the app with an internet connection and
accept its restart prompt, or close and reopen it after the update downloads.
The What's New stories appear once after dismissal for this story release.

Firestore rules are deployed separately from OTA bundles. The provider reply
feature also requires the updated `firestore.rules` to be deployed.

When publishing a new native Play build, replace this baseline using that build's
fingerprint before using this command for its users.
