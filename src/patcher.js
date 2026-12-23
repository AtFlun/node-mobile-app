import chalk from 'chalk';
import fs from 'fs';
import path from 'path';
import { ensureDir, writeIfChanged } from './utils.js';

// 把字符串中所有非 ASCII 字符转成 \uXXXX(Java Properties 规范)
// gradle.properties 按 ISO-8859-1 读取,无法改为 UTF-8
const escapeProps = s =>
  String(s).replace(/[^\x00-\x7F]/g, ch => '\\u' + ch.charCodeAt(0).toString(16).padStart(4, '0')),
  /** 通用字符串转义基础:\\, ", \n, \r, \t */
  escapeStringBase = s => String(s)
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t'),
  escapeXml = s => String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

/**
 * Kotlin 字符串字面量转义:基础 + 转义 $
 * >查看定义:@see {@link escapeKotlinString}
 * @param {string} s 待转义字符串
 * @returns {string} 转义后的 Kotlin 字符串内容
 */
const escapeKotlinString = s => escapeStringBase(s).replace(/\$/g, '\\$');

/**
 * Swift 字符串字面量转义:基础 + 转义 \(
 * >查看定义:@see {@link escapeSwiftString}
 * @param {string} s 待转义字符串
 * @returns {string} 转义后的 Swift 字符串内容
 */
const escapeSwiftString = s => escapeStringBase(s).replace(/\(/g, '\\(');

/**
 * 把 mobileAppConfig.js 里的 Android 编译配置写入 buildDir:
 *   - android/build.gradle 的 ext 块:minSdkVersion / targetSdkVersion / compileSdkVersion / buildToolsVersion
 *   - android/app/build.gradle 的 manifestPlaceholders:usesCleartextTraffic
 *   - AndroidManifest.xml:permissions(去重,始终含 INTERNET)
 * >查看定义:@see {@link patchAndroidConfig}
 * @param {string} buildDir 构建目录
 * @param {object} config 用户配置
 * @returns {void}
 */
const patchAndroidConfig = (buildDir, config) => {
  const a = config.android || {}, rootGradle = path.join(buildDir, 'android', 'build.gradle'),
    manifestFile = path.join(buildDir, 'android', 'app', 'src', 'main', 'AndroidManifest.xml');
  // 1. 根 build.gradle 的 ext 块
  if (fs.existsSync(rootGradle)) {
    let c = fs.readFileSync(rootGradle, 'utf-8');
    if (Number.isInteger(a.minSdkVersion))
      c = c.replace(/minSdkVersion\s*=\s*\d+/, 'minSdkVersion = ' + a.minSdkVersion);
    if (Number.isInteger(a.targetSdkVersion))
      c = c.replace(/targetSdkVersion\s*=\s*\d+/, 'targetSdkVersion = ' + a.targetSdkVersion);
    if (Number.isInteger(a.compileSdkVersion))
      c = c.replace(/compileSdkVersion\s*=\s*\d+/, 'compileSdkVersion = ' + a.compileSdkVersion);
    if (a.buildToolsVersion)
      c = c.replace(/buildToolsVersion\s*=\s*"[^"]+"/, 'buildToolsVersion = "' + a.buildToolsVersion + '"');
    writeIfChanged(rootGradle, c);
  }
  // 2. AndroidManifest.xml: 直接写死 usesCleartextTraffic + tools:replace
  //    不用占位符,因为 AGP release 构建在 targetSdk>=28 时会强制 false
  if (fs.existsSync(manifestFile)) {
    let c = fs.readFileSync(manifestFile, 'utf-8');
    const ct = a.usesCleartextTraffic !== false ? 'true' : 'false';

    // manifest 根标签加 xmlns:tools
    if (!c.includes('xmlns:tools='))
      c = c.replace(
        /<manifest\s+xmlns:android="[^"]*"/, '<manifest xmlns:android="http://schemas.android.com/apk/res/android" ' +
      'xmlns:tools="http://schemas.android.com/tools"'
      );
    // 替换占位符值为实际值
    c = c.replace(/android:usesCleartextTraffic="\$\{usesCleartextTraffic\}"/, `android:usesCleartextTraffic="${ct}"`);
    // application 标签加 tools:replace
    if (!/tools:replace="[^"]*android:usesCleartextTraffic/.test(c))
      c = c.replace(/(<application)/, '$1\n    tools:replace="android:usesCleartextTraffic"');

    writeIfChanged(manifestFile, c);
  }
  // 3. AndroidManifest.xml 权限
  if (fs.existsSync(manifestFile)) {
    let c = fs.readFileSync(manifestFile, 'utf-8');
    const perms = new Set(['android.permission.INTERNET']);
    for (const p of a.permissions || []) perms.add(p);

    // 删掉现有的所有 <uses-permission ... /> 行
    c = c.replace(/^\s*<uses-permission[^>]*\/>\s*\r?\n/gm, '');
    // 在 <application 前插入
    const block = Array.from(perms).map((p) => `  <uses-permission android:name="${p}" />`).join('\n');
    c = c.replace(/(\r?\n)(\s*<application)/, `\n${block}\n\n$2`);
    writeIfChanged(manifestFile, c);
  }

  console.log(chalk.green(`    ✓ Android 配置:SDK ${a.minSdkVersion}/${a.targetSdkVersion}/${a.compileSdkVersion},
      权限 ${new Set(['android.permission.INTERNET', ...(a.permissions || [])]).size} 项`));
};

/**
 * 把 appShortcuts 写入 Android 工程:
 *   - res/xml/shortcuts.xml:每个 shortcut 一个 <shortcut>
 *   - res/values/strings.xml:每个 shortcut 一个 shortcut_<i>_short 字符串资源
 *   - AndroidManifest.xml:MainActivity 加 node-mobile-app scheme 的 intent-filter + meta-data
 * appShortcuts 为空时不做任何改动
 * >查看定义:@see {@link patchAndroidShortcuts}
 * @param {string} buildDir 构建目录
 * @param {object} config 用户配置
 * @returns {void}
 */
const patchAndroidShortcuts = (buildDir, config) => {
  const shortcuts = config.appShortcuts || [];
  if (shortcuts.length === 0) return;

  const resDir = path.join(buildDir, 'android', 'app', 'src', 'main', 'res'), xmlDir = path.join(resDir, 'xml'),
    shortcutsXmlFile = path.join(xmlDir, 'shortcuts.xml'), stringsFile = path.join(resDir, 'values', 'strings.xml'),
    manifestFile = path.join(buildDir, 'android', 'app', 'src', 'main', 'AndroidManifest.xml');

  ensureDir(xmlDir);
  const lines = [
    '<?xml version="1.0" encoding="utf-8"?>', '<shortcuts xmlns:android="http://schemas.android.com/apk/res/android">'
  ];
  const SHORTCUT_EXAMPLE_COLORS = ['#3D7EFF', '#12B76A', '#F79009', '#9E77ED'];
  shortcuts.forEach((sc, i) => {
    let scIcon;
    if (sc.icon && typeof sc.icon === 'string') {
      scIcon = sc.icon;
    } else {
      const drawableDir = path.join(resDir, 'drawable');
      ensureDir(drawableDir);
      const iname = 'ic_shortcut_example_' + (i + 1);
      const color = SHORTCUT_EXAMPLE_COLORS[i % SHORTCUT_EXAMPLE_COLORS.length];
      writeIfChanged(path.join(drawableDir, iname + '.xml'),
        '<?xml version="1.0" encoding="utf-8"?>' + '\n' +
        '<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24">' + '\n' +
        '    <path android:fillColor="' + color + '" android:pathData="M4,2 L20,2 A2,2 0 0 1 22,4 L22,20 A2,2 0 0 1 20,22 L4,22 A2,2 0 0 1 2,20 L2,4 A2,2 0 0 1 4,2 Z"/>' + '\n' +
        '</vector>' + '\n');
      scIcon = '@drawable/' + iname;
    }
    lines.push('    <shortcut');
    lines.push('        android:shortcutId="' + escapeXml(sc.id) + '"');
    lines.push('        android:enabled="' + (sc.enabled === false ? 'false' : 'true') + '"');
    lines.push('        android:icon="' + scIcon + '"');
    lines.push('        android:shortcutShortLabel="@string/shortcut_' + i + '_short"');
    lines.push('        android:shortcutLongLabel="@string/shortcut_' + i + '_long">');
    lines.push('        <intent');
    lines.push('            android:action="android.intent.action.VIEW"');
    lines.push('            android:targetPackage="' + escapeXml(config.appId) + '"');
    lines.push('            android:targetClass="' + escapeXml(config.appId) + '.MainActivity"');
    lines.push('            android:data="node-mobile-app://shortcut/' + encodeURIComponent(sc.id) + '" />');
    lines.push('    </shortcut>');
  });
  lines.push('</shortcuts>');
  writeIfChanged(shortcutsXmlFile, lines.join('\n'));

  if (fs.existsSync(stringsFile)) {
    let c = fs.readFileSync(stringsFile, 'utf-8');
    c = c.replace(/^[ \t]*<string name="shortcut_\d+_(?:short|long)">[^<]*<\/string>[ \t]*\r?\n/gm, '');
    const strLines = shortcuts.map((sc, i) =>
      '    <string name="shortcut_' + i + '_short">' + escapeXml(sc.title) + '</string>' + '\n' +
      '    <string name="shortcut_' + i + '_long">' + escapeXml(sc.longLabel || sc.title) + '</string>'
    ).join('\n');
    c = c.replace(/(\n?\s*<\/resources>)/, '\n' + strLines + '$1');
    writeIfChanged(stringsFile, c);
  }

  if (fs.existsSync(manifestFile)) {
    let c = fs.readFileSync(manifestFile, 'utf-8');
    c = c.replace(
      /\s*<intent-filter>[\s\S]*?android:scheme="node-mobile-app"[\s\S]*?<\/intent-filter>/g, '');
    c = c.replace(/\s*<meta-data android:name="android\.app\.shortcuts"[^>]*\/>/g, '');
    const block = '\n      <intent-filter>' +
      '\n        <action android:name="android.intent.action.VIEW" />' +
      '\n        <category android:name="android.intent.category.DEFAULT" />' +
      '\n        <category android:name="android.intent.category.BROWSABLE" />' +
      '\n        <data android:scheme="node-mobile-app" />' +
      '\n      </intent-filter>' +
      '\n      <meta-data android:name="android.app.shortcuts" android:resource="@xml/shortcuts" />',
      before = c;
    c = c.replace(
      /(<activity[^>]*android:name="\.MainActivity"[\s\S]*?)(\n\s*<\/activity>)/,
      '$1' + block + '$2'
    );
    if (c === before)
      console.warn(chalk.yellow('  ⚠️  未匹配到 MainActivity 插入位置,快捷方式 manifest 未注入'));
    writeIfChanged(manifestFile, c);
  }

  console.log(chalk.green('    ✓ Android 快捷方式:' + shortcuts.length + ' 项'));
};

/**
 * 把 mobileAppConfig.js 里的应用信息写入 buildDir 的 RN 工程
 *   - android/app/build.gradle: namespace / applicationId / versionCode / versionName
 *   - app.json: name / displayName
 *   - res/values/strings.xml: app_name
 *   - MainActivity.kt / MainApplication.kt: package 声明
 * >查看定义:@see {@link patchAppConfig}
 * @param {string} buildDir 构建目录
 * @param {string} userProjectDir 用户项目目录
 * @param {object} config 用户配置
 * @returns {void}
 */
const patchAppConfig = (buildDir, userProjectDir, config) => {
  const appName = resolveAppName(userProjectDir, config), appId = config.appId,
    versionCode = config.versionCode, versionName = config.versionName,
    gradleFile = path.join(buildDir, 'android', 'app', 'build.gradle'), appJsonFile = path.join(buildDir, 'app.json'),
    stringsFile = path.join(buildDir, 'android', 'app', 'src', 'main', 'res', 'values', 'strings.xml'), ktFiles = [
      path.join(buildDir, 'android', 'app', 'src', 'main', 'java', 'com', 'myapp', 'MainActivity.kt'),
      path.join(buildDir, 'android', 'app', 'src', 'main', 'java', 'com', 'myapp', 'MainApplication.kt')
    ];
  // 1. build.gradle
  if (fs.existsSync(gradleFile)) {
    let c = fs.readFileSync(gradleFile, 'utf-8');
    c = c.replace(/namespace\s+"[^"]+"/, 'namespace "' + appId + '"');
    c = c.replace(/applicationId\s+"[^"]+"/, 'applicationId "' + appId + '"');
    c = c.replace(/versionCode\s+\d+/, 'versionCode ' + versionCode);
    c = c.replace(/versionName\s+"[^"]+"/, 'versionName "' + versionName + '"');
    writeIfChanged(gradleFile, c);
  }
  // 2. app.json
  if (fs.existsSync(appJsonFile)) {
    const obj = { name: appName, displayName: appName };
    writeIfChanged(appJsonFile, JSON.stringify(obj, null, 2) + '\n');
  }
  // 3. strings.xml
  if (fs.existsSync(stringsFile)) {
    let c = fs.readFileSync(stringsFile, 'utf-8');
    c = c.replace(/(<string name="app_name">)[^<]*(<\/string>)/, '$1' + escapeXml(appName) + '$2');
    writeIfChanged(stringsFile, c);
  }
  // 4. MainActivity.kt / MainApplication.kt 的 package 声明
  for (const f of ktFiles) {
    if (!fs.existsSync(f)) continue;
    let c = fs.readFileSync(f, 'utf-8');
    c = c.replace(/^package\s+[\w.]+/m, 'package ' + appId);
    // MainActivity.kt: getMainComponentName 要和 app.json.name 一致
    c = c.replace(
      /(override\s+fun\s+getMainComponentName\(\)\s*:\s*String\s*=\s*)"[^"]*"/, `$1"${escapeKotlinString(appName)}"`
    );
    writeIfChanged(f, c);
  }

  // 5. react-native.config.js packageName: RN autolinking 读它,漏改会导致 com.example.app 不存在
  const rnConfigFile = path.join(buildDir, 'react-native.config.js');
  if (fs.existsSync(rnConfigFile)) {
    let c = fs.readFileSync(rnConfigFile, 'utf-8');
    c = c.replace(/(packageName:\s*')[^']*(')/, `$1${appId}$2`);
    writeIfChanged(rnConfigFile, c);
  }

  console.log(chalk.green(`    ✓ 应用信息:${appName} (${appId}) v${versionName}(${versionCode})`));
};

/**
 * 应用图标:把用户提供的 PNG 缩放到 5 个 Android 密度,覆盖各 mipmap 目录下的 ic_launcher 与 ic_launcher_round
 * 未配置或文件不存在时保持默认
 * >查看定义:@see {@link patchIcon}
 * @param {string} buildDir 构建目录
 * @param {string} userProjectDir 用户项目目录
 * @param {object} config 用户配置
 * @returns {Promise<void>}
 */
const patchIcon = async (buildDir, userProjectDir, config) => {
  const iconPath = config.android && config.android.icon;
  if (!iconPath) return;

  const iconAbs = path.resolve(userProjectDir, iconPath);
  if (!fs.existsSync(iconAbs)) return console.warn(chalk.yellow('  ⚠️  图标文件不存在,保持默认: ' + iconAbs));

  const { default: sharp } = await import('sharp'), densities = [
    { dir: 'mipmap-mdpi', size: 48 },
    { dir: 'mipmap-hdpi', size: 72 },
    { dir: 'mipmap-xhdpi', size: 96 },
    { dir: 'mipmap-xxhdpi', size: 144 },
    { dir: 'mipmap-xxxhdpi', size: 192 }
  ], resDir = path.join(buildDir, 'android', 'app', 'src', 'main', 'res');

  for (const { dir, size } of densities) {
    const targetDir = path.join(resDir, dir);
    if (!fs.existsSync(targetDir)) continue;

    const buf = await sharp(iconAbs).resize({ width: size, height: size, fit: 'cover' }).png().toBuffer();
    fs.writeFileSync(path.join(targetDir, 'ic_launcher.png'), buf);
    fs.writeFileSync(path.join(targetDir, 'ic_launcher_round.png'), buf);
  }

  console.log(chalk.green(`    ✓ 图标已应用: ${path.basename(iconAbs)}`));
};

/**
 * 写入 iOS 工程配置:
 *   - Info.plist: CFBundleDisplayName
 *   - project.pbxproj: PRODUCT_BUNDLE_IDENTIFIER / MARKETING_VERSION / CURRENT_PROJECT_VERSION
 *     / IPHONEOS_DEPLOYMENT_TARGET
 * 只在 buildDir 里存在 ios/ 时执行(其余平台跳过);
 * >查看定义:@see {@link patchIosConfig}
 * @param {string} buildDir 构建目录
 * @param {string} userProjectDir 用户项目目录
 * @param {object} config 用户配置
 * @returns {void}
 */
const patchIosConfig = (buildDir, userProjectDir, config) => {
  const iosDir = path.join(buildDir, 'ios');
  if (!fs.existsSync(iosDir)) return;

  const appName = resolveAppName(userProjectDir, config), appId = config.appId, versionName = config.versionName,
    versionCode = config.versionCode, deploymentTarget = (config.ios?.deploymentTarget) || '15.1',
    plist = path.join(iosDir, 'MyApp', 'Info.plist'), pbx = path.join(iosDir, 'MyApp.xcodeproj', 'project.pbxproj'),
    appDelegate = path.join(iosDir, 'MyApp', 'AppDelegate.swift');
  // 1. Info.plist:CFBundleDisplayName + ATS (对应 Android 的 usesCleartextTraffic)
  if (fs.existsSync(plist)) {
    let c = fs.readFileSync(plist, 'utf-8');

    // CFBundleDisplayName
    c = c.replace(/(<key>CFBundleDisplayName<\/key>\s*<string>)[^<]*(<\/string>)/, '$1' + escapeXml(appName) + '$2');
    // ATS: usesCleartextTraffic=true → 放行本地 HTTP; false → 全部禁用
    const allowCleartext = config.android.usesCleartextTraffic !== false, tab = '\t', atsBlock = allowCleartext
      ? [
        '<key>NSAppTransportSecurity</key>',
        tab + '<dict>',
        tab + tab + '<key>NSAllowsArbitraryLoads</key>',
        tab + tab + '<false/>',
        tab + tab + '<key>NSAllowsLocalNetworking</key>',
        tab + tab + '<true/>',
        tab + tab + '<key>NSExceptionDomains</key>',
        tab + tab + '<dict>',
        tab + tab + tab + '<key>localhost</key>',
        tab + tab + tab + '<dict>',
        tab + tab + tab + tab + '<key>NSExceptionAllowsInsecureHTTPLoads</key>',
        tab + tab + tab + tab + '<true/>',
        tab + tab + tab + tab + '<key>NSIncludesSubdomains</key>',
        tab + tab + tab + tab + '<true/>',
        tab + tab + tab + '</dict>',
        tab + tab + tab + '<key>127.0.0.1</key>',
        tab + tab + tab + '<dict>',
        tab + tab + tab + tab + '<key>NSExceptionAllowsInsecureHTTPLoads</key>',
        tab + tab + tab + tab + '<true/>',
        tab + tab + tab + '</dict>',
        tab + tab + '</dict>',
        tab + '</dict>',
      ].join('\n')
      : [
        '<key>NSAppTransportSecurity</key>',
        tab + '<dict>',
        tab + tab + '<key>NSAllowsArbitraryLoads</key>',
        tab + tab + '<false/>',
        tab + tab + '<key>NSAllowsLocalNetworking</key>',
        tab + tab + '<false/>',
        tab + '</dict>',
      ].join('\n');

    c = c.replace(
      /<key>NSAppTransportSecurity<\/key>[\s\S]*?(?=<key>NSLocationWhenInUseUsageDescription<\/key>)/, atsBlock + '\n\t'
    );
    writeIfChanged(plist, c);
  }

  // 2. project.pbxproj
  if (fs.existsSync(pbx)) {
    let c = fs.readFileSync(pbx, 'utf-8');
    c = c.replace(/PRODUCT_BUNDLE_IDENTIFIER = "[^"]+";/g, `PRODUCT_BUNDLE_IDENTIFIER = "${appId}";`);
    c = c.replace(/MARKETING_VERSION = [^;]+;/g, `MARKETING_VERSION = ${versionName};`);
    c = c.replace(/CURRENT_PROJECT_VERSION = [^;]+;/g, `CURRENT_PROJECT_VERSION = ${versionCode};`);
    c = c.replace(/IPHONEOS_DEPLOYMENT_TARGET = [^;]+;/g, `IPHONEOS_DEPLOYMENT_TARGET = ${deploymentTarget};`);
    writeIfChanged(pbx, c);
  }

  // 3. AppDelegate.swift: withModuleName 要和 app.json.name 一致
  if (fs.existsSync(appDelegate)) {
    let c = fs.readFileSync(appDelegate, 'utf-8');
    c = c.replace(/(withModuleName:\s*)"[^"]*"/, `$1"${escapeSwiftString(appName)}"`);
    writeIfChanged(appDelegate, c);
  }

  console.log(chalk.green(`    ✓ iOS 配置:${appName} (${appId}) v${versionName}(${versionCode})` +
    `, target ${deploymentTarget}`));
};

/**
 * iOS 应用图标:把用户提供的 PNG 缩放到 9 个尺寸,写入 AppIcon.appiconset
 * 同时改写 Contents.json 加 filename 字段
 * 未配置或文件不存在时保持默认(无图标,Xcode 会用系统占位)
 * >查看定义:@see {@link patchIosIcon}
 * @param {string} buildDir 构建目录
 * @param {string} userProjectDir 用户项目目录
 * @param {object} config 用户配置
 * @returns {Promise<void>}
 */
const patchIosIcon = async (buildDir, userProjectDir, config) => {
  const iconPath = config.ios && config.ios.icon;
  if (!iconPath) return;

  const iconAbs = path.resolve(userProjectDir, iconPath);
  if (!fs.existsSync(iconAbs)) return console.warn(chalk.yellow('  ⚠️  iOS 图标文件不存在,保持默认: ' + iconAbs));

  const iconDir = path.join(buildDir, 'ios', 'MyApp', 'Images.xcassets', 'AppIcon.appiconset');
  if (!fs.existsSync(iconDir)) return;

  // Apple 规范:每项 (idiom, size, scale) 对应的像素尺寸与文件名
  const { default: sharp } = await import('sharp'), variants = [
    { idiom: 'iphone', size: '20x20', scale: '2x', px: 40, name: 'Icon-App-20x20@2x.png' },
    { idiom: 'iphone', size: '20x20', scale: '3x', px: 60, name: 'Icon-App-20x20@3x.png' },
    { idiom: 'iphone', size: '29x29', scale: '2x', px: 58, name: 'Icon-App-29x29@2x.png' },
    { idiom: 'iphone', size: '29x29', scale: '3x', px: 87, name: 'Icon-App-29x29@3x.png' },
    { idiom: 'iphone', size: '40x40', scale: '2x', px: 80, name: 'Icon-App-40x40@2x.png' },
    { idiom: 'iphone', size: '40x40', scale: '3x', px: 120, name: 'Icon-App-40x40@3x.png' },
    { idiom: 'iphone', size: '60x60', scale: '2x', px: 120, name: 'Icon-App-60x60@2x.png' },
    { idiom: 'iphone', size: '60x60', scale: '3x', px: 180, name: 'Icon-App-60x60@3x.png' },
    { idiom: 'ios-marketing', size: '1024x1024', scale: '1x', px: 1024, name: 'Icon-App-1024x1024@1x.png' },
  ], contentsFile = path.join(iconDir, 'Contents.json'),
    contents = {
      images: variants.map(v => ({ idiom: v.idiom, scale: v.scale, size: v.size, filename: v.name, })),
      info: { author: 'xcode', version: 1 }
    };

  for (const v of variants) {
    const buf = await sharp(iconAbs).resize({ width: v.px, height: v.px, fit: 'cover' }).png().toBuffer();
    fs.writeFileSync(path.join(iconDir, v.name), buf);
  }

  // 改写 Contents.json,给每项加 filename
  writeIfChanged(contentsFile, JSON.stringify(contents, null, 2) + '\n');
  console.log(chalk.green(`    ✓ iOS 图标已应用: ${path.basename(iconAbs)}`));
};

/**
 * 把 appShortcuts 写入 iOS 工程:
 *   - Info.plist:CFBundleURLTypes(node-mobile-app scheme) + UIApplicationShortcutItems
 *   - AppDelegate.swift:import React_RCTLinking;冷启动 didFinishLaunching 识别 shortcutItem;
 *     热启动 performActionFor 转发到 RCTLinkingManager
 * appShortcuts 为空时不做任何改动
 * >查看定义:@see {@link patchIosShortcuts}
 * @param {string} buildDir 构建目录
 * @param {object} config 用户配置
 * @returns {void}
 */
const patchIosShortcuts = (buildDir, config) => {
  const shortcuts = config.appShortcuts || [];
  if (shortcuts.length === 0) return;

  const iosDir = path.join(buildDir, 'ios');
  if (!fs.existsSync(iosDir)) return;

  const [plist, appDelegate] = ['Info.plist', 'AppDelegate.swift'].map(file => path.join(iosDir, 'MyApp', file));
  if (fs.existsSync(plist)) {
    let c = fs.readFileSync(plist, 'utf-8');
    c = c.replace(
      new RegExp('\\s*<key>CFBundleURLTypes</key>\\s*<array>\\s*<dict>\\s*<key>CFBundleURLSchemes' +
        '</key>\\s*<array>[\\s\\S]*?</array>\\s*</dict>\\s*</array>'),
      ''
    );
    c = c.replace(/\s*<key>UIApplicationShortcutItems<\/key>\s*<array>[\s\S]*?<\/array>/, '');

    const urlTypesBlock = [
      '<key>CFBundleURLTypes</key>',
      '        <array>',
      '                <dict>',
      '                        <key>CFBundleURLSchemes</key>',
      '                        <array>',
      '                                <string>node-mobile-app</string>',
      '                        </array>',
      '                </dict>',
      '        </array>',
    ].join('\n'),
      shortcutItems = shortcuts.map(sc => [
        '                <dict>',
        '                        <key>UIApplicationShortcutItemType</key>',
        '                        <string>' + escapeXml(sc.id) + '</string>',
        '                        <key>UIApplicationShortcutItemTitle</key>',
        '                        <string>' + escapeXml(sc.title) + '</string>',
        '                </dict>',
      ].join('\n')).join('\n'),
      shortcutBlock = [
        '<key>UIApplicationShortcutItems</key>',
        '        <array>',
        shortcutItems,
        '        </array>',
      ].join('\n');

    c = c.replace(/(\n<\/dict>\n<\/plist>)/, '\n        ' + urlTypesBlock + '\n        ' + shortcutBlock + '$1');
    writeIfChanged(plist, c);
  }

  if (fs.existsSync(appDelegate)) {
    let c = fs.readFileSync(appDelegate, 'utf-8');

    if (!c.includes('import React_RCTLinking')) c = c.replace(/(import React\n)/, '$1import React_RCTLinking\n');
    if (!c.includes('performActionFor shortcutItem'))
      c = c.replace(
        /(\n  var reactNativeFactory: RCTReactNativeFactory\?\n)/,
        '$1\n' +
        '  func application(\n' +
        '    _ application: UIApplication,\n' +
        '    performActionFor shortcutItem: UIApplicationShortcutItem,\n' +
        '    completionHandler: @escaping (Bool) -> Void\n' +
        '  ) {\n' +
        '    if let url = URL(string: "node-mobile-app://shortcut/\\(shortcutItem.type)") {\n' +
        '      RCTLinkingManager.application(application, open: url, options: [:])\n' +
        '    }\n' +
        '    completionHandler(true)\n' +
        '  }\n'
      );

    if (!c.includes('launchOptions?[.shortcutItem]'))
      c = c.replace(
        /(\n    factory\.startReactNative\()/,
        '\n    if let shortcutItem = launchOptions?[.shortcutItem] as? UIApplicationShortcutItem {\n' +
        '      if let url = URL(string: "node-mobile-app://shortcut/\\(shortcutItem.type)") {\n' +
        '        RCTLinkingManager.application(application, open: url, options: [:])\n' +
        '      }\n' +
        '    }\n' +
        '$1'
      );

    writeIfChanged(appDelegate, c);
  }

  console.log(chalk.green('    ✓ iOS 快捷方式:' + shortcuts.length + ' 项'));
};

/**
 * 按 config.android.mavenRepositories 重写 settings.gradle 与根 build.gradle 的仓库列表
 * - 未配置(null)时保持模板原样
 * - 配置时按数组顺序写入,替换原有 maven/google/mavenCentral 条目
 * >查看定义:@see {@link patchMavenRepositories}
 * @param {string} buildDir 构建目录
 * @param {object} config 用户配置
 * @returns {void}
 */
const patchMavenRepositories = (buildDir, config) => {
  const repos = config && config.android && config.android.mavenRepositories;
  if (!Array.isArray(repos) || repos.length === 0) return;
  const body = repos.map(u => "        maven { url '" + u + "' }").join('\n'),
    settingsFile = path.join(buildDir, 'android', 'settings.gradle');
  if (fs.existsSync(settingsFile)) {
    const src = fs.readFileSync(settingsFile, 'utf-8'),
      next = src.replace(/(pluginManagement\s*\{\s*repositories\s*\{)[\s\S]*?(\n    \})/, '$1\n' + body + '$2');
    if (next !== src) writeIfChanged(settingsFile, next);
  }

  const rootFile = path.join(buildDir, 'android', 'build.gradle');
  if (fs.existsSync(rootFile)) {
    const src = fs.readFileSync(rootFile, 'utf-8'),
      next = src.replace(/(buildscript\s*\{[\s\S]*?repositories\s*\{)[\s\S]*?(\n    \})/, '$1\n' + body + '$2');
    if (next !== src) writeIfChanged(rootFile, next);
  }
  console.log(chalk.green('    ✓ 已应用自定义 Maven 仓库(' + repos.length + ' 项)'));
};

/**
 * 处理 Release 签名:
 * - config.android.signing 有值 -> 写 keystore 路径到 gradle.properties,
 * 加 signingConfigs.release 块,release buildType 用它
 *   - 没值 -> 不动(release 沿用 debug,可装但不可发布)
 *
 * keystore 路径以用户项目根为基准;
 * >查看定义:@see {@link patchSigning}
 * @param {string} buildDir 构建目录
 * @param {string} userProjectDir 用户项目目录
 * @param {object} config 用户配置
 * @returns {void}
 */
const patchSigning = (buildDir, userProjectDir, config) => {
  const signing = config.android && config.android.signing;
  if (!signing || !signing.keystore) return; // 未配置签名 → 保持默认

  // 启用签名后 4 项均为必填,缺项时提前报错,避免 Gradle 报"password incorrect"误导排查
  const _missing = ['storePassword', 'keyAlias', 'keyPassword'].filter((k) => !signing[k]);
  if (_missing.length > 0) {
    throw new Error(
      'android.signing.keystore 已配置,但以下字段为空:' + _missing.join(', ') + '\n' +
      '  启用签名后,keystore / storePassword / keyAlias / keyPassword 四项均为必填;\n' +
      '  如仅需本地测试(不签名上架),可注释掉整个 signing 块--模板默认用 debug keystore 签名;'
    );
  }

  const keystoreAbs = path.resolve(userProjectDir, signing.keystore);
  if (!fs.existsSync(keystoreAbs))
    return console.warn(chalk.yellow('  ⚠️  签名 keystore 不存在,跳过签名配置: ' + keystoreAbs));

  // 1. 写 gradle.properties(追加或覆盖 MYAPP_RELEASE_*)
  const propsFile = path.join(buildDir, 'android', 'gradle.properties');
  if (fs.existsSync(propsFile)) {
    let c = fs.readFileSync(propsFile, 'utf-8');
    // 删掉旧的 4 行
    c = c.replace(/^\s*MYAPP_RELEASE_STORE_FILE=.*\r?\n/gm, '');
    c = c.replace(/^\s*MYAPP_RELEASE_STORE_PASSWORD=.*\r?\n/gm, '');
    c = c.replace(/^\s*MYAPP_RELEASE_KEY_ALIAS=.*\r?\n/gm, '');
    c = c.replace(/^\s*MYAPP_RELEASE_KEY_PASSWORD=.*\r?\n/gm, '');
    // 追加新的
    // gradle.properties 按 ISO-8859-1 读取,非 ASCII 字符必须转 \uXXXX 转义,
    // 否则中文路径(如"桌面")会被读成乱码,导致 keystore 找不到;
    const esc = escapeProps(keystoreAbs.replace(/\\/g, '/'));
    c += `\nMYAPP_RELEASE_STORE_FILE=${esc}\n`;
    c += `MYAPP_RELEASE_STORE_PASSWORD=${escapeProps(signing.storePassword || '')}\n`;
    c += `MYAPP_RELEASE_KEY_ALIAS=${escapeProps(signing.keyAlias || '')}\n`;
    c += `MYAPP_RELEASE_KEY_PASSWORD=${escapeProps(signing.keyPassword || '')}\n`;
    writeIfChanged(propsFile, c);
  }

  // 2. app/build.gradle: 加 signingConfigs.release,并让 buildTypes.release 用它
  const gradleFile = path.join(buildDir, 'android', 'app', 'build.gradle');
  if (fs.existsSync(gradleFile)) {
    let c = fs.readFileSync(gradleFile, 'utf-8');

    // 加 release 签名块(先删旧的,避免重复)
    c = c.replace(/\s*release\s*\{\s*storeFile[\s\S]*?\}\r?\n(\s*\}\s*\r?\n)/, '$1');
    // 在 signingConfigs { 之后插入
    c = c.replace(/(signingConfigs\s*\{)/,
      `$1
        release {
            storeFile file(MYAPP_RELEASE_STORE_FILE)
            storePassword MYAPP_RELEASE_STORE_PASSWORD
            keyAlias MYAPP_RELEASE_KEY_ALIAS
            keyPassword MYAPP_RELEASE_KEY_PASSWORD
        }`
    );

    // 让 release buildType 用 signingConfigs.release
    // 只替换 release { 之后的第一个 signingConfig signingConfigs.debug
    c = c.replace(/(release\s*\{\s*\n\s*signingConfig\s+)signingConfigs\.debug/, '$1signingConfigs.release');
    writeIfChanged(gradleFile, c);
  }

  console.log(chalk.green('    ✓ Release 签名已配置: ' + path.basename(keystoreAbs)));
};

/**
 * 解析最终 appName:
 *   1. config.appName
 *   2. 用户项目 package.json 的 name
 *   3. 'MyApp'
 * >查看定义:@see {@link resolveAppName}
 * @param {string} userProjectDir 用户项目目录
 * @param {object} config 用户配置
 * @returns {string} 最终应用名
 */
const resolveAppName = (userProjectDir, config) => {
  if (config.appName) return String(config.appName);
  const pkgPath = path.join(userProjectDir, 'package.json');
  if (fs.existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
      if (pkg.name) return String(pkg.name);
    } catch { }
  }
  return 'MyApp';
};

export {
  escapeKotlinString, escapeSwiftString, patchAndroidConfig, patchAndroidShortcuts, patchAppConfig, patchIcon,
  patchIosConfig, patchIosIcon, patchIosShortcuts, patchMavenRepositories, patchSigning, resolveAppName
};