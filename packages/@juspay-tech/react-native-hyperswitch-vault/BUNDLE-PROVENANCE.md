# What the hosted bundles were built from

Written by `bundle/build.mjs`. Do not edit by hand: rebuild instead.

| | |
|---|---|
| Vault version | 1.0.5 |
| Vault source | commit `9f27670bd23ad7cd44a7d195d4582fe5ee2aca01` |
| Hosted JavaScript before bundling | `bundle/build/vault-fields.js`, 360292 bytes, sha1 `4c8bed0e4b7422d73b014a3910605e6872669c77` |
| react-native | 0.86.0 |
| react | 19.2.3 |
| react-native-svg | 15.15.5 |
| @juspay-tech/react-native-hyperswitch-scancard | 0.3.1 |
| metro | 0.84.6 |
| node | v26.12.1 |
| Mode | production, minified, plain JavaScript (not Hermes bytecode) |

| Platform | File | Bytes | sha1 |
|---|---|---|---|
| android | `android/src/main/assets/hyperswitch-vault-fields.bundle` | 1180275 | `594aab0c38cab2cb486599e8b6c01df12f5181e1` |
| ios | `ios/Resources/hyperswitch-vault-fields.bundle` | 1174926 | `4b4d89474d2956a4d7e59a6561c2cbe784ff7491` |

The bundle carries the JavaScript of the react-native, react-native-svg and scan-card versions above.
It runs in the app's own native React Native, react-native-svg and scan-card (when the app has it),
so it is used only in apps whose React Native version is in the vault's tested range.
