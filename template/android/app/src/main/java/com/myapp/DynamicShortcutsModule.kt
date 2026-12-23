package com.example.app

import android.content.Intent
import android.content.pm.ShortcutInfo
import android.content.pm.ShortcutManager
import android.net.Uri
import android.os.Build
import com.facebook.react.bridge.Callback
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.bridge.ReadableMap

class DynamicShortcutsModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = "DynamicShortcuts"

    private fun manager(): ShortcutManager? =
        reactContext.getSystemService(ShortcutManager::class.java)

    private fun buildIntent(id: String, path: String): Intent {
        val intent = Intent(reactContext, MainActivity::class.java)
        intent.action = Intent.ACTION_VIEW
        intent.data = Uri.parse("mobileapp://shortcut?id=" + Uri.encode(id) + "&path=" + Uri.encode(path))
        intent.flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
        return intent
    }

    @ReactMethod
    fun setShortcuts(items: ReadableArray, callback: Callback) {
        try {
            val sm = manager()
            if (sm == null) { callback.invoke(false); return }
            val list = ArrayList<ShortcutInfo>()
            for (i in 0 until items.size()) {
                val obj: ReadableMap = items.getMap(i) ?: continue
                val id = obj.getString("id") ?: continue
                val title = obj.getString("title") ?: id
                val path = obj.getString("path") ?: "/"
                val info = ShortcutInfo.Builder(reactContext, id)
                    .setShortLabel(title)
                    .setLongLabel(title)
                    .setIntent(buildIntent(id, path))
                    .build()
                list.add(info)
            }
            if (list.isNotEmpty()) { sm.dynamicShortcuts = list }
            callback.invoke(true)
        } catch (e: Exception) { callback.invoke(false) }
    }

    @ReactMethod
    fun removeShortcuts(ids: ReadableArray, callback: Callback) {
        try {
            val sm = manager()
            if (sm == null) { callback.invoke(false); return }
            val arr = ArrayList<String>()
            for (i in 0 until ids.size()) { val s = ids.getString(i); if (s != null) arr.add(s) }
            if (arr.isNotEmpty()) { sm.removeDynamicShortcuts(arr) }
            callback.invoke(true)
        } catch (e: Exception) { callback.invoke(false) }
    }

    @ReactMethod
    fun pinShortcut(id: String, title: String, path: String, callback: Callback) {
        try {
            val sm = manager()
            if (sm == null) { callback.invoke(false); return }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && sm.isRequestPinShortcutSupported) {
                val info = ShortcutInfo.Builder(reactContext, id)
                    .setShortLabel(title).setLongLabel(title)
                    .setIntent(buildIntent(id, path)).build()
                sm.requestPinShortcut(info, null)
                callback.invoke(true)
            } else { callback.invoke(false) }
        } catch (e: Exception) { callback.invoke(false) }
    }
}