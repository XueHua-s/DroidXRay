package io.droidxray.sample.barebone

import android.app.Activity
import android.database.sqlite.SQLiteDatabase
import android.graphics.Color
import android.os.Bundle
import android.view.View
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import java.io.File

class BareboneActivity : Activity() {
    private lateinit var statusView: TextView
    private var runtimeStatus: String = ""

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        seedNativeDomains()
        runtimeStatus = BareboneBootstrap.initialize(applicationContext)

        val root =
            LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                setBackgroundColor(Color.parseColor("#0F1117"))
                setPadding(48, 64, 48, 48)
                tag = "barebone_root"
            }

        val titleView =
            TextView(this).apply {
                id = View.generateViewId()
                text = "DroidXRay Barebone Sample"
                textSize = 20f
                setTextColor(Color.WHITE)
                tag = "barebone_title"
                contentDescription = "DroidXRay Barebone Sample Title"
            }

        statusView =
            TextView(this).apply {
                id = View.generateViewId()
                textSize = 14f
                setTextColor(Color.parseColor("#B8C0CC"))
                setPadding(0, 24, 0, 24)
                tag = "barebone_status"
                contentDescription = "Barebone Native Storage Status"
            }

        val refreshButton =
            Button(this).apply {
                id = View.generateViewId()
                text = "Refresh Native State"
                tag = "barebone_refresh_btn"
                contentDescription = "Refresh Barebone Native State"
                setOnClickListener { refreshStatusText() }
            }

        root.addView(titleView)
        root.addView(statusView)
        root.addView(refreshButton)
        setContentView(root)
        refreshStatusText()
    }

    private fun seedNativeDomains() {
        openOrCreateDatabase(DB_NAME, MODE_PRIVATE, null).use { db ->
            db.execSQL("CREATE TABLE IF NOT EXISTS notes (id INTEGER PRIMARY KEY, title TEXT NOT NULL)")
            db.execSQL("INSERT OR IGNORE INTO notes (id, title) VALUES (1, 'First barebone note')")
            db.execSQL("INSERT OR IGNORE INTO notes (id, title) VALUES (2, 'Second barebone note')")
        }

        val prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE)
        if (!prefs.contains(PREF_KEY_WELCOME)) {
            prefs.edit().putString(PREF_KEY_WELCOME, "hello").commit()
        }

        val readmeFile = File(filesDir, README_FILE_NAME)
        if (!readmeFile.exists()) {
            readmeFile.writeText("DroidXRay Barebone Sample\nZero third-party dependencies.\n")
        }
    }

    private fun refreshStatusText() {
        val welcome = getSharedPreferences(PREFS_NAME, MODE_PRIVATE).getString(PREF_KEY_WELCOME, "<missing>")
        val notesCount = queryNotesCount()
        val readmeExists = File(filesDir, README_FILE_NAME).isFile
        statusView.text =
            buildString {
                appendLine(runtimeStatus)
                appendLine("sqlite($DB_NAME).notes = $notesCount")
                appendLine("prefs($PREFS_NAME).welcome = $welcome")
                append("files/$README_FILE_NAME exists = $readmeExists")
            }
    }

    private fun queryNotesCount(): Int =
        openOrCreateDatabase(DB_NAME, MODE_PRIVATE, null).use { db: SQLiteDatabase ->
            db.rawQuery("SELECT COUNT(*) FROM notes", null).use { cursor ->
                if (cursor.moveToFirst()) cursor.getInt(0) else 0
            }
        }

    private companion object {
        const val DB_NAME: String = "barebone.db"
        const val PREFS_NAME: String = "barebone_prefs"
        const val PREF_KEY_WELCOME: String = "welcome"
        const val README_FILE_NAME: String = "readme.txt"
    }
}
