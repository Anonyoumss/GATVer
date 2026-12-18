package com.anonyoumss.gatver

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import com.anonyoumss.gatver.data.Bank
import com.anonyoumss.gatver.data.Store
import com.anonyoumss.gatver.ui.AppRoot

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        Bank.init(applicationContext)
        val store = Store(applicationContext)
        setContent {
            AppRoot(store)
        }
    }
}
