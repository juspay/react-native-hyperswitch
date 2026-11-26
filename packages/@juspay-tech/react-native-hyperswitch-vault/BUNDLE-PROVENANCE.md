# What the hosted bundles were built from

Written by `bundle/build.mjs`. Do not edit by hand: rebuild instead.

| | |
|---|---|
| Vault version | 1.0.5 |
| Vault source | commit `6700fb77368e092a73ecfcd60df3803dd4736c57` |
| Hosted JavaScript before bundling | `bundle/build/vault-fields.js`, 351932 bytes, sha1 `a30485c06dad97e45238b0211e2ad2c10f2c5646` |
| react-native | 0.86.0 |
| react | 19.2.3 |
| react-native-svg | 15.15.5 |
| @juspay-tech/react-native-hyperswitch-scancard | 0.3.1 |
| metro | 0.84.6 |
| node | v26.12.1 |
| Mode | production, minified, plain JavaScript (not Hermes bytecode) |

| Platform | File | Bytes | sha1 |
|---|---|---|---|
| android | `android/src/main/assets/hyperswitch-vault-fields.bundle` | 1178910 | `8b6219d3fb627d828f61e74745f1662a7e2b04fc` |
| ios | `ios/Resources/hyperswitch-vault-fields.bundle` | 1173561 | `26e98001b6c4c07300c1c7afc41647a6c0ae594c` |

The bundle carries the JavaScript of the react-native, react-native-svg and scan-card versions above.
It runs in the app's own native React Native, react-native-svg and scan-card (when the app has it),
so it is used only in apps whose React Native version is in the vault's tested range.
