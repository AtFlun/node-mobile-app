package com.myapp

import android.content.Intent
import android.net.Uri
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.bridge.ReadableMap
import androidx.core.content.pm.ShortcutInfoCompat
import androidx.core.content.pm.ShortcutManagerCompat
import androidx.core.graphics.drawable.IconCompat
import org.json.JSONArray
import org.json.JSONObject

class DynamicShortcutsModule(ctx: ReactApplicationContext) : ReactContextBaseJavaModule(ctx) {

  override fun getName(): String = "DynamicShortcuts"

  private fun buildCompat(map: ReadableMap): ShortcutInfoCompat? {
    val id = map.getString("id") ?: return null
    val title = map.getString("title") ?: id
    val path = map.getString("path") ?: "/"
    val icon = if (map.hasKey("icon")) map.getString("icon") else null
    val intent = Intent(reactApplicationContext, MainActivity::class.java).apply {
      action = Intent.ACTION_VIEW
      data = Uri.parse("node-mobile-app://shortcut/$id")
      flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
    }
    val b = ShortcutInfoCompat.Builder(reactApplicationContext, id)
      .setShortLabel(title)
      .setLongLabel(title)
      .setIntent(intent)
    if (!icon.isNullOrBlank()) {
      val resId = reactApplicationContext.resources.getIdentifier(icon, "drawable", reactApplicationContext.packageName)
      if (resId != 0) b.setIcon(IconCompat.createWithResource(reactApplicationContext, resId))
    }
    return b.build()
  }

  @ReactMethod
  fun setShortcuts(list: ReadableArray, promise: Promise) {
    try {
      val out = ArrayList<ShortcutInfoCompat>()
      for (i in 0 until list.size()) {
        val m = list.getMap(i) ?: continue
        buildCompat(m)?.let { out.add(it) }
      }
      val ok = ShortcutManagerCompat.addDynamicShortcuts(reactApplicationContext, out)
      promise.resolve(ok)
    } catch (e: Exception) { promise.reject("ERR", e.message) }
  }

  @ReactMethod
  fun removeShortcuts(ids: ReadableArray, promise: Promise) {
    try {
      val l = ArrayList<String>()
      for (i in 0 until ids.size()) ids.getString(i)?.let { l.add(it) }
      ShortcutManagerCompat.removeDynamicShortcuts(reactApplicationContext, l)
      promise.resolve(true)
    } catch (e: Exception) { promise.reject("ERR", e.message) }
  }

  @ReactMethod
  fun getShortcuts(promise: Promise) {
    try {
      val arr = JSONArray()
      for (s in ShortcutManagerCompat.getDynamicShortcuts(reactApplicationContext)) {
        val o = JSONObject()
        o.put("id", s.id)
        o.put("title", s.shortLabel?.toString() ?: s.id)
        arr.put(o)
      }
      promise.resolve(arr.toString())
    } catch (e: Exception) { promise.reject("ERR", e.message) }
  }

  @ReactMethod
  fun pinShortcut(id: String, title: String, path: String, promise: Promise) {
    try {
      val ctx = reactApplicationContext
      if (ShortcutManagerCompat.isRequestPinShortcutSupported(ctx)) {
        val m = Arguments.createMap().apply {
          putString("id", id); putString("title", title); putString("path", path)
        }
        val sc = buildCompat(m)
        if (sc != null) { ShortcutManagerCompat.requestPinShortcut(ctx, sc, null); promise.resolve(true) }
        else promise.resolve(false)
      } else promise.resolve(false)
    } catch (e: Exception) { promise.reject("ERR", e.message) }
  }

  @ReactMethod
  fun getMaxCount(promise: Promise) {
    try { promise.resolve(ShortcutManagerCompat.getMaxShortcutCountPerActivity(reactApplicationContext)) }
    catch (e: Exception) { promise.reject("ERR", e.message) }
  }
}