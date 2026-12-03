# What the hosted bundles were built from

Written by `bundle/build.mjs`. Do not edit by hand: rebuild instead.

| | |
|---|---|
| Vault version | 1.0.5 |
| Vault source | commit `4e666ce9129988d265659dbaa7f2c0a093330e1e` |
| Hosted JavaScript before bundling | `bundle/build/vault-fields.js`, 361157 bytes, sha1 `a769a4709407575798a6f0ceb0e5db2f67ac2766` |
| react-native | 0.86.0 |
| react | 19.2.3 |
| react-native-svg | 15.15.5 |
| @juspay-tech/react-native-hyperswitch-scancard | 0.3.1 |
| metro | 0.84.6 |
| node | v26.12.1 |
| Mode | production, minified, plain JavaScript (not Hermes bytecode) |

| Platform | File | Bytes | sha1 |
|---|---|---|---|
| android | `android/src/main/assets/hyperswitch-vault-fields.bundle` | 1180321 | `eaab6332475ff0071bf8abc217c47833ce2e112f` |
| ios | `ios/Resources/hyperswitch-vault-fields.bundle` | 1174972 | `c11c1bd726587592aab2640161b9dc5603ace7ef` |

The bundle carries the JavaScript of the react-native, react-native-svg and scan-card versions above.
It runs in the app's own native React Native, react-native-svg and scan-card (when the app has it),
so it is used only in apps whose React Native version is in the vault's tested range.
