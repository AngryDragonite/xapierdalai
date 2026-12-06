package com.xapierdalai.screentime

import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider

/**
 * Registers [ScreenTimeModule]. `isTurboModule = false` → served via the TurboModule interop layer
 * (new architecture, bridgeless). See docs/notes/mobile-features.md.
 */
class ScreenTimePackage : BaseReactPackage() {
  override fun getModule(name: String, reactContext: ReactApplicationContext): NativeModule? =
      if (name == ScreenTimeModule.NAME) ScreenTimeModule(reactContext) else null

  override fun getReactModuleInfoProvider(): ReactModuleInfoProvider = ReactModuleInfoProvider {
    mapOf(
        ScreenTimeModule.NAME to
            ReactModuleInfo(
                name = ScreenTimeModule.NAME,
                className = ScreenTimeModule::class.java.name,
                canOverrideExistingModule = false,
                needsEagerInit = false,
                isCxxModule = false,
                isTurboModule = false,
            ),
    )
  }
}
