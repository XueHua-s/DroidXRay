package io.droidmcp.sample

import android.app.Activity
import android.os.Bundle
import android.widget.TextView

class MainActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val status = DroidMcpSampleBootstrap.initialize(applicationContext)
        val label =
            TextView(this).apply {
                text = "DroidMCP Sample App\n$status"
            }
        setContentView(label)
    }
}
