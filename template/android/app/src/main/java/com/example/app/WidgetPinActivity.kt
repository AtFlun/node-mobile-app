package com.example.app

import android.app.Activity
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.os.Bundle

class WidgetPinActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val mgr = AppWidgetManager.getInstance(this)
        val provider = ComponentName(this, ShortcutsWidget::class.java)
        if (mgr.isRequestPinAppWidgetSupported) mgr.requestPinAppWidget(provider, null, null)
        finish()
    }
}