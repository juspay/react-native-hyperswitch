require "json"

package = JSON.parse(File.read(File.join(__dir__, "package.json")))

core = "client-core/ios/hyperswitchSDK"
sync_core = File.join(__dir__, "scripts/sync-core-native.mjs")
in_repo = File.exist?(sync_core)
Pod::Executable.execute_command("node", [sync_core]) if in_repo

# Needs the new architecture and React Native 0.82+: fail at `pod install`, not at runtime.
rn_version = begin
  rn_package = Pod::Executable.execute_command("node", [
    "-p",
    "require.resolve('react-native/package.json', {paths: [process.argv[1]]})",
    Pod::Config.instance.installation_root.to_s,
  ]).strip
  JSON.parse(File.read(rn_package))["version"]
rescue StandardError => e
  Pod::UI.warn "[#{package["name"]}] Could not determine the React Native version: #{e.message}"
  nil
end
app_minor = nil
if rn_version && !rn_version.start_with?("0.0.0")
  rn_major, app_minor = rn_version.split(".").map(&:to_i)
  if rn_major == 0 && app_minor < 82
    raise Pod::Informative, "[#{package["name"]}] #{package["version"]} requires React Native 0.82 or newer; " \
                            "this app uses #{rn_version}. Use #{package["name"]}@1 for older React Native versions."
  end
end

# One SDK bundle per React Native minor; a newer React Native gets the newest.
bundles_dir = File.join(__dir__, "bundles")
bundle_minors = (Dir.exist?(bundles_dir) ? Dir.children(bundles_dir) : [])
  .select { |name| name.match?(/\A0\.\d+\z/) && File.directory?(File.join(bundles_dir, name)) }
  .sort_by { |name| name.split(".").last.to_i }
raise Pod::Informative, "[#{package["name"]}] No SDK bundles in #{bundles_dir}; the package is incomplete." if bundle_minors.empty?
bundle_minor = bundle_minors.last
if app_minor
  fitting = bundle_minors.select { |name| name.split(".").last.to_i <= app_minor }
  bundle_minor = fitting.empty? ? bundle_minors.first : fitting.last
  if bundle_minor != "0.#{app_minor}"
    Pod::UI.warn "[#{package["name"]}] No SDK bundle for React Native 0.#{app_minor} yet; using the one built for " \
                 "#{bundle_minor}. Check for a newer #{package["name"]}."
  end
else
  Pod::UI.warn "[#{package["name"]}] Using the SDK bundle built for React Native #{bundle_minor}."
end

Pod::Spec.new do |s|
  s.name         = "HyperswitchSdkReactNative"
  s.version      = package["version"]
  s.summary      = package["description"]
  s.homepage     = package["homepage"]
  s.license      = package["license"]
  s.authors      = package["author"]

  s.platforms    = { :ios => min_ios_version_supported }
  s.source       = { :git => "https://github.com/juspay/react-native-hyperswitch.git", :tag => "#{s.version}" }
  s.swift_version = "5.0"

  s.source_files = [
    "ios/Modules/**/*.{h,m,mm,swift}",
    "ios/Views/**/*.{h,m,mm,swift}",
    "ios/Host/**/*.{h,m,mm,swift}",
    "#{core}/Shared/**/*.{h,m,mm,swift}",
    "#{core}/ReactNative/**/*.{h,m,mm,swift}",
    "#{core}/Core/**/*.{h,m,mm,swift}",
    "#{core}/Include/**/*.h",
  ]
  # client-core's host policy for its own (native SDK) builds; ios/Host replaces it.
  s.exclude_files = [
    "#{core}/ReactNative/HostEnvironment/**/*",
    # Warms the host up with React Native 0.84's API; this pod's HostEnvironment does not warm up.
    "#{core}/ReactNative/ReactNativeFactory+Host.swift",
  ]
  s.private_header_files = [
    "ios/**/*.h",
    "#{core}/**/*.h",
  ]

  # Built from client-core by scripts/build-bundles.mjs.
  s.resources = ["bundles/#{bundle_minor}/ios/hyperswitch.payments.bundle"]
  s.resource_bundles = {
    "HyperswitchSdkReactNativePrivacyInfo" => ["#{core}/Shared/PrivacyInfo.xcprivacy"],
  }

  if in_repo
    s.script_phase = {
      :name => "Sync client-core sources",
      :script => 'for env in "$PODS_ROOT/../.xcode.env" "$PODS_ROOT/../.xcode.env.local"; do [ -f "$env" ] && . "$env"; done' "\n" \
                 '"${NODE_BINARY:-node}" "$PODS_TARGET_SRCROOT/scripts/sync-core-native.mjs"',
      :execution_position => :before_compile,
      :always_out_of_date => "1",
      :output_files => Dir.glob("#{core}/**/*.{h,m,mm,swift}", base: __dir__)
        .map { |file| "${PODS_TARGET_SRCROOT}/#{file}" },
    }
  end

  s.pod_target_xcconfig = {
    "DEFINES_MODULE" => "YES",
    "SWIFT_INCLUDE_PATHS" => "$(inherited) \"${PODS_TARGET_SRCROOT}/ios/ModuleStubs\"",
    "GCC_PREPROCESSOR_DEFINITIONS" => "$(inherited) ApplePayButtonComponentView=HyperswitchApplePayButtonComponentView",
    "OTHER_SWIFT_FLAGS" => "$(inherited) -package-name HyperswitchSDK -enable-experimental-feature AccessLevelOnImport " \
                           "-Xfrontend -emit-clang-header-min-access -Xfrontend internal",
    "HEADER_SEARCH_PATHS" => "$(inherited) \"${PODS_TARGET_SRCROOT}/#{core}/Include\" \"${PODS_TARGET_SRCROOT}/ios/Host\"",
  }

  s.dependency "ReactAppDependencyProvider"
  add_dependency(s, "React-RCTAppDelegate")

  install_modules_dependencies(s)
end
