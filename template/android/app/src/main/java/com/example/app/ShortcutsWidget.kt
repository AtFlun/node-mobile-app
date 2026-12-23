package com.example.app

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.view.View
import android.widget.RemoteViews

class ShortcutsWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        val labelIds = intArrayOf(R.string.widget_item_0_label, R.string.widget_item_1_label, R.string.widget_item_2_label, R.string.widget_item_3_label)
        val pathIds = intArrayOf(R.string.widget_item_0_path, R.string.widget_item_1_path, R.string.widget_item_2_path, R.string.widget_item_3_path)
        val btnIds = intArrayOf(R.id.widget_btn_0, R.id.widget_btn_1, R.id.widget_btn_2, R.id.widget_btn_3)
        for (id in ids) {
            val views = RemoteViews(context.packageName, R.layout.widget_shortcuts)
            for (i in btnIds.indices) {
                val label = context.getString(labelIds[i])
                if (label.isBlank()) { views.setViewVisibility(btnIds[i], View.GONE); continue }
                views.setViewVisibility(btnIds[i], View.VISIBLE)
                views.setTextViewText(btnIds[i], label)
                val path = context.getString(pathIds[i])
                val intent = Intent(context, MainActivity::class.java).apply {
                    action = Intent.ACTION_VIEW
                    data = Uri.parse("mobileapp://widget/open?path=" + Uri.encode(path))
                    flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
                }
                val pi = PendingIntent.getActivity(context, i, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
                views.setOnClickPendingIntent(btnIds[i], pi)
            }
            manager.updateAppWidget(id, views)
        }
    }
}