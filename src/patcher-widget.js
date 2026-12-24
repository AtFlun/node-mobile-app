import chalk from 'chalk';
import fs from 'fs';
import path from 'path';

const DEF = {
        label: '快捷方式',
        description: '快捷跳转小部件',
        minWidth: 110,
        minHeight: 40,
        resizeMode: 'horizontal',
        widgetCategory: 'home_screen'
    },
    esc = s => String(s == null ? '' : s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');

const findKt = (main, name) => {
    const dir = path.join(main, 'java');
    if (!fs.existsSync(dir)) return null;
    const stack = [dir];
    while (stack.length) {
        const d = stack.pop();
        for (const e of fs.readdirSync(d, { withFileTypes: true })) {
            const p = path.join(d, e.name);
            if (e.isDirectory()) stack.push(p);
            else if (e.name === name) return p;
        }
    }
    return null;
};

const infoXml = w => [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"',
    `    android:minWidth="${w.minWidth}dp"`,
    `    android:minHeight="${w.minHeight}dp"`,
    '    android:updatePeriodMillis="0"',
    '    android:initialLayout="@layout/widget_shortcuts"',
    `    android:resizeMode="${esc(w.resizeMode)}"`,
    `    android:widgetCategory="${esc(w.widgetCategory)}"`,
    '    android:label="@string/widget_label"',
    '    android:description="@string/widget_desc" />',
    ''
].join('\n');

/**
 * 向 Android 工程注入快捷方式小部件的配置、清单项与 Kotlin 源码;
 * >查看定义:@see {@link patchAndroidWidget}
 * @param {string} buildDir 构建根目录,小部件文件写入其下的 android/app/src/main
 * @param {*} cfg 用户配置,读取 appWidget、appShortcuts、appId 等字段
 * @returns {void} 无返回值,以副作用方式改写工程文件
 */
const patchAndroidWidget = (buildDir, cfg) => {
    const w = resolve(cfg), main = path.join(buildDir, 'android', 'app', 'src', 'main'), resDir = path.join(main, 'res'),
        xmlDir = path.join(resDir, 'xml'), mf = path.join(main, 'AndroidManifest.xml');
    if (!w) {
        console.log('    · Android 小部件:已禁用');
        return;
    }
    writeIfChanged(path.join(xmlDir, 'shortcuts_widget_info.xml'), infoXml(w));
    patchStrings(resDir, w);
    patchReceiver(mf);
    patchPinShortcut(main, cfg.appId);
    patchPinActivity(main, cfg.appId);
    console.log(chalk.green('    ✓ Android 小部件:' + w.items.length + ' 项 · "' + w.label + '"'));
};

const patchPinActivity = (main, appId) => {
    const mf = path.join(main, 'AndroidManifest.xml');
    if (fs.existsSync(mf)) {
        let c = fs.readFileSync(mf, 'utf8');
        if (!c.includes('.WidgetPinActivity')) {
            const actEntry = '    <activity android:name=".WidgetPinActivity" android:exported="false" />\n  </application>';
            c = c.replace('</application>', actEntry);
            writeIfChanged(mf, c);
        }
        let m2 = fs.readFileSync(mf, 'utf8');
        if (!m2.includes('INSTALL_SHORTCUT')) {
            const perm = '  <uses-permission android:name="com.android.launcher.permission.INSTALL_SHORTCUT" />';
            m2 = m2.replace(/(<manifest[^>]*>)/, '$1\n' + perm);
            writeIfChanged(mf, m2);
        }
    }
    for (const name of ['WidgetPinActivity.kt', 'ShortcutsWidget.kt']) {
        const kf = findKt(main, name);
        if (!kf) continue;
        let k = fs.readFileSync(kf, 'utf8'), n = k.replace(/^package\s+[\w.]+/m, 'package ' + appId);
        if (n !== k) writeIfChanged(kf, n);
    }
};

const patchPinShortcut = (main, appId) => {
    const xmlDir = path.join(main, 'res', 'xml'), f = path.join(xmlDir, 'shortcuts.xml'),
        mf = path.join(main, 'AndroidManifest.xml');
    let c = fs.existsSync(f)
        ? fs.readFileSync(f, 'utf8')
        : '<?xml version="1.0" encoding="utf-8"?>\n'
        + '<shortcuts xmlns:android="http://schemas.android.com/apk/res/android">\n</shortcuts>';
    if (!c.includes('shortcutId="add_widget"')) {
        const item = [
            '    <shortcut android:shortcutId="add_widget" android:enabled="true"',
            '        android:shortcutShortLabel="@string/shortcut_add_widget_short"',
            '        android:shortcutLongLabel="@string/shortcut_add_widget_long">',
            '        <intent android:action="android.intent.action.VIEW"',
            `            android:targetPackage="${esc(appId)}"`,
            `            android:targetClass="${esc(appId)}.WidgetPinActivity" />`,
            '    </shortcut>'
        ].join('\n');
        c = c.replace('</shortcuts>', item + '\n</shortcuts>');
        writeIfChanged(f, c);
    }
    const sf = path.join(main, 'res', 'values', 'strings.xml');
    if (fs.existsSync(sf)) {
        let s = fs.readFileSync(sf, 'utf8');
        if (!s.includes('shortcut_add_widget_short')) {
            const add = '    <string name="shortcut_add_widget_short">添加小部件</string>\n'
                + '    <string name="shortcut_add_widget_long">添加小部件到桌面</string>';
            s = s.replace('</resources>', add + '\n</resources>');
            writeIfChanged(sf, s);
        }
    }
    if (fs.existsSync(mf)) {
        let m = fs.readFileSync(mf, 'utf8');
        if (!m.includes('android.app.shortcuts')) {
            const md = '      <meta-data android:name="android.app.shortcuts"'
                + ' android:resource="@xml/shortcuts" />';
            m = m.replace(/(<activity[^>]*android:name="\.MainActivity"[\s\S]*?)(\n\s*<\/activity>)/, '$1\n' + md + '$2');
            writeIfChanged(mf, m);
        }
    }
};

const patchReceiver = mf => {
    if (!fs.existsSync(mf)) return;
    let c = fs.readFileSync(mf, 'utf8');
    if (c.includes('.ShortcutsWidget')) return;
    const r = [
        '<receiver android:name=".ShortcutsWidget" android:exported="true">',
        '<intent-filter><action android:name="android.appwidget.action.APPWIDGET_UPDATE" /></intent-filter>',
        '<meta-data android:name="android.appwidget.provider" android:resource="@xml/shortcuts_widget_info" />',
        '<meta-data android:name="miuiWidget" android:value="true" /></receiver>'
    ].join('\n      ');
    if (c.includes('</application>')) {
        c = c.replace('</application>', '      ' + r + '\n  </application>');
        writeIfChanged(mf, c);
    }
};

const patchStrings = (resDir, w) => {
    const f = path.join(resDir, 'values', 'strings.xml');
    if (!fs.existsSync(f)) return;
    let c = fs.readFileSync(f, 'utf8');
    const reWidgetStr = new RegExp(
        '^[ \\t]*<string name="widget_(?:label|desc|item_\\d+_(?:label|path))">'
        + '[^<]*<\\/string>[ \\t]*\\r?\\n',
        'gm'
    );
    c = c.replace(reWidgetStr, '');
    const L = [
        `    <string name="widget_label">${esc(w.label)}</string>`,
        `    <string name="widget_desc">${esc(w.description)}</string>`
    ];
    for (let i = 0; i < 4; i++) {
        const it = w.items[i];
        L.push(`    <string name="widget_item_${i}_label">${esc(it ? it.label : '')}</string>`);
        L.push(`    <string name="widget_item_${i}_path">${esc(it ? it.path : '')}</string>`);
    }
    if (c.includes('</resources>')) c = c.replace('</resources>', L.join('\n') + '\n</resources>');
    writeIfChanged(f, c);
};

const resolve = cfg => {
    const w = (cfg && cfg.appWidget) || {};
    if (w.enabled === false) return null;
    const src = (Array.isArray(w.items) && w.items.length) ? w.items : (cfg.appShortcuts || []),
        items = src.slice(0, 4).map((it, i) => ({
            id: it.id || ('item_' + i),
            label: it.title || it.label || ('快捷方式 ' + (i + 1)),
            path: it.path || '/'
        }));
    return {
        label: w.label || DEF.label,
        description: w.description || DEF.description,
        minWidth: w.minWidth || DEF.minWidth,
        minHeight: w.minHeight || DEF.minHeight,
        resizeMode: w.resizeMode || DEF.resizeMode,
        widgetCategory: w.widgetCategory || DEF.widgetCategory,
        items
    };
};

const writeIfChanged = (f, c) => {
    try {
        if (fs.existsSync(f) && fs.readFileSync(f, 'utf8') === c) return false;
        fs.writeFileSync(f, c, 'utf8');
        return true;
    } catch (e) { return false; }
};

export { patchAndroidWidget, patchAndroidWidget as default };