package com.orbit.controlcenter.mobile

import android.os.Bundle
import android.view.WindowManager
import com.facebook.react.ReactActivity
import com.facebook.react.defaults.DefaultReactActivityDelegate

class MainActivity : ReactActivity() {
    override fun getMainComponentName() = "OrbitMobile"
    override fun createReactActivityDelegate() = DefaultReactActivityDelegate(this,mainComponentName,true)
    override fun onCreate(state: Bundle?) {
        super.onCreate(null)
        window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
    }
}
