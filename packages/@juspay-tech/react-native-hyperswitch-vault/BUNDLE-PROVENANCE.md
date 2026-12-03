# What the hosted bundles were built from

Written by `bundle/build.mjs`. Do not edit by hand: rebuild instead.

| | |
|---|---|
| Vault version | 1.0.5 |
| Vault source | commit `0aaadd29168517ec7a8262a4c7b2eec5732da22b` |
| Hosted JavaScript before bundling | `bundle/build/vault-fields.js`, 359622 bytes, sha1 `fccab80637f111c684ea6a54eab411014933e452` |
| react-native | 0.86.0 |
| react | 19.2.3 |
| react-native-svg | 15.15.5 |
| @juspay-tech/react-native-hyperswitch-scancard | 0.3.1 |
| metro | 0.84.6 |
| node | v26.12.1 |
| Mode | production, minified, plain JavaScript (not Hermes bytecode) |

| Platform | File | Bytes | sha1 |
|---|---|---|---|
| android | `android/src/main/assets/hyperswitch-vault-fields.bundle` | 1180266 | `bc5c5f70c47b9a8bc9459fdeabd647b527d0f659` |
| ios | `ios/Resources/hyperswitch-vault-fields.bundle` | 1174917 | `0b671570320fd4bbed6659099eb0fbd3b5c6bb08` |

The bundle carries the JavaScript of the react-native, react-native-svg and scan-card versions above.
It runs in the app's own native React Native, react-native-svg and scan-card (when the app has it),
so it is used only in apps whose React Native version is in the vault's tested range.
