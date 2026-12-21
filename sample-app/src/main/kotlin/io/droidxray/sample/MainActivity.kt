package io.droidxray.sample

import android.graphics.drawable.ColorDrawable
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.setBackgroundDrawable(ColorDrawable(CANVAS_BG_ARGB))
        val controller = DemoAppController.getInstance(applicationContext)
        setContent {
            HeroDemoScreen(controller = controller)
        }
    }
}
