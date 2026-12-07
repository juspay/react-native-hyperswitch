# Rules for the app's release build (consumerProguardFiles in build.gradle).
#
# The vault's own engine (VaultEngine.kt) adds two of the app's packages when the app has them, and
# finds them BY CLASS NAME, so the build cannot see that they are used:
#   - react-native-svg, which draws the fields' icons;
#   - scan card, which runs the number field's scan button.
# R8 may rename a class or drop a constructor that nothing calls directly. These rules keep both
# names and their no-argument constructors. A rule for a class the app does not have matches
# nothing and does no harm.
-keep class com.horcrux.svg.SvgPackage { public <init>(); }
-keep class com.reactnativehyperswitchscancard.HyperswitchScancardPackage { public <init>(); }
