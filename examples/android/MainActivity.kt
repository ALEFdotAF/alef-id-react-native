package com.example.app

import android.content.Intent
import com.facebook.react.ReactActivity
import com.rnappauth.RNAppAuthModule

class MainActivity : ReactActivity() {
    override fun getMainComponentName(): String = "ExampleApp"

    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        if (requestCode == RNAppAuthModule.AUTHORIZATION_REQUEST_CODE) {
            RNAppAuthModule.stashAuthorizationResult(data)
        }
        super.onActivityResult(requestCode, resultCode, data)
    }
}
