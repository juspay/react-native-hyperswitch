# What the hosted bundles were built from

Written by `bundle/build.mjs`. Do not edit by hand: rebuild instead.

| | |
|---|---|
| Vault version | 1.0.5 |
| Vault source | commit `6caa824734f7304d0387c48da83cb097fa320366` |
| Hosted JavaScript before bundling | `bundle/build/vault-fields.js`, 356063 bytes, sha1 `a3dcf5c70200454b539898ba0b6554dddf230a51` |
| react-native | 0.86.0 |
| react | 19.2.3 |
| react-native-svg | 15.15.5 |
| @juspay-tech/react-native-hyperswitch-scancard | 0.3.1 |
| metro | 0.84.6 |
| node | v26.12.1 |
| Mode | production, minified, plain JavaScript (not Hermes bytecode) |

| Platform | File | Bytes | sha1 |
|---|---|---|---|
| android | `android/src/main/assets/hyperswitch-vault-fields.bundle` | 1179722 | `fd201e58c76726c3bcbf094722594f14ec2f9f7a` |
| ios | `ios/Resources/hyperswitch-vault-fields.bundle` | 1174373 | `21ae1c54fa019d7f56e4bfe1b368b227c67df9d1` |

The bundle carries the JavaScript of the react-native, react-native-svg and scan-card versions above.
It runs in the app's own native React Native, react-native-svg and scan-card (when the app has it),
so it is used only in apps whose React Native version is in the vault's tested range.
