Pod::Spec.new do |s|
  s.name           = 'BeaconWake'
  s.version        = '1.0.0'
  s.summary        = 'Lets iOS wake the app near a school beacon.'
  s.description    = 'Watches the iBeacon signal of the school beacons, also while the app is closed.'
  s.author         = 'OtaMaps'
  s.homepage       = 'https://otamaps.fi'
  s.license        = { :type => 'UNLICENSED' }
  s.platforms      = { :ios => '15.1' }
  s.source         = { :git => '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files = '**/*.{h,m,mm,swift}'
end
