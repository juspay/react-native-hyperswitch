# What the hosted bundles were built from

Written by `bundle/build.mjs`. Do not edit by hand: rebuild instead.

| | |
|---|---|
| Vault version | 1.0.5 |
| Vault source | commit `7d8784d47a6b12fcf0d81eb5ab9ed95350cd9a78` |
| Hosted JavaScript before bundling | `bundle/build/vault-fields.js`, 358327 bytes, sha1 `a2118a94549e6d6687e019897711994caec05ccd` |
| react-native | 0.86.0 |
| react | 19.2.3 |
| react-native-svg | 15.15.5 |
| @juspay-tech/react-native-hyperswitch-scancard | 0.3.1 |
| metro | 0.84.6 |
| node | v26.12.1 |
| Mode | production, minified, plain JavaScript (not Hermes bytecode) |

| Platform | File | Bytes | sha1 |
|---|---|---|---|
| android | `android/src/main/assets/hyperswitch-vault-fields.bundle` | 1179961 | `ce0d3c8ae4b203377da5a689ff3ef76af2de577d` |
| ios | `ios/Resources/hyperswitch-vault-fields.bundle` | 1174612 | `87734733477ba6f2cd8a01e6564cd6cd6287419b` |

The bundle carries the JavaScript of the react-native, react-native-svg and scan-card versions above.
It runs in the app's own native React Native, react-native-svg and scan-card (when the app has it),
so it is used only in apps whose React Native version is in the vault's tested range.
