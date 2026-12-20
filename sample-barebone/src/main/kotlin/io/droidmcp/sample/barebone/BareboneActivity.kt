package io.droidmcp.sample.barebone

import android.app.Activity
import android.os.Bundle
import android.widget.TextView

class BareboneActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val status = BareboneBootstrap.initialize(applicationContext)
        val label =
            TextView(this).apply {
                text = "DroidMCP Barebone Sample\n$status"
            }
        setContentView(label)
    }
}
