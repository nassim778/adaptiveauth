package com.example.fingerprintdemo

import android.os.Bundle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.fragment.app.FragmentActivity
import com.example.fingerprintdemo.console.ConsoleApp
import com.example.fingerprintdemo.ui.theme.FingerprintDemoTheme

class MainActivity : FragmentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            FingerprintDemoTheme {
                ConsoleApp()
            }
        }
    }
}
