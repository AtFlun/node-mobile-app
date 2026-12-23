/**
 * @flun/node-mobile-app 配置文件
 * 放置在用户 Node.js 项目根目录,CLI 会自动读取
 * 如不提供此文件,CLI 使用默认配置
 * 所有路径相对于用户项目根目录
 *
 * ===== 常用命令 =====
 *   npx node-mobile-app test            编译并安装到设备(需连 USB,走 Metro 热更新)
 *   npx node-mobile-app test --ios      iOS 版(仅 macOS)
 *   npx node-mobile-app build           打 debug APK(离线可用)
 *   npx node-mobile-app build --release 打 release APK(默认 debug keystore 签名,可安装;上架需配 android.signing)
 *   npx node-mobile-app build --ios     打 IPA(仅 macOS)
 *   npx node-mobile-app clean           清理构建缓存
 *   npx node-mobile-app example         重新生成此配置文件;误删时使用
 *
 *   任意命令加 --debug 可显示详细日志(优化各阶段明细、各命令完整输出)
 *
 * ===== 服务地址说明 =====
 *   CLI 会自动识别 server.js 实际监听的协议和端口(拦截 listen 调用),
 *   App 使用该地址加载页面,无需在此配置;
 *   若 5 秒内未能识别,App 显示启动失败并可在页面展开详情查看原因;
 *   动态端口(listen(0))会自动获取系统分配的真实端口;
 *
 * >查看定义:@see {@link mobileAppConfig}
 */
const mobileAppConfig = {
  // ===== 必填 =====
  serverPath: './server.js',            // Node.js 启动脚本路径

  // ===== 应用信息 =====
  appName: null,                        // 应用显示名称(默认从 package.json 的 name 读取)
  outputDir: null,                      // APK 输出目录(默认 ./out,相对于用户项目根)
  appId: 'com.example.app',             // 应用唯一标识(反向域名格式,Android/iOS 通用)
  versionCode: 1,                       // 内部版本号(整数,Android versionCode / iOS CFBundleVersion,每次发版递增)
  versionName: '1.0.0',                 // 用户可见版本名(Android versionName / iOS CFBundleShortVersionString)

  // ===== WebView 配置 =====
  webview: {
    showLoading: true,                // 是否显示加载指示器
    loadingText: '正在启动服务...',    // 加载提示文字
    enableJavaScript: true,           // 是否启用 JavaScript
    enableDomStorage: true,           // 是否启用 DOM Storage(localStorage 等)
    allowFileAccess: true,            // 是否允许访问本地文件
    mixedContentMode: 'always',       // 混合内容模式:never / always / compatibility
    // WebView 背景色,支持三种写法:
    //   '#ffffff' / 'white'              固定色
    //   'system'                         跟随系统(内部用默认浅/深色)
    //   { light: '#fff', dark: '#1a1a1a' }  按系统主题切换
    backgroundColor: '#ffffff',
    // 仅影响 HTTPS 场景下 App 是否加载自签证书的页面:
    //   - 用 HTTP:与本开关无关
    //   - 用 HTTPS + 真证书(如 Let's Encrypt):与本开关无关
    //   - 用 HTTPS + 自签证书 + 已装进设备信任库:与本开关无关
    //   - 用 HTTPS + 自签证书 + 未装设备(本地测试最常见):必须设为 true
    // ⚠️ 开启后仅对 127.0.0.1 / localhost 放行不受信任的 HTTPS 证书,其他域名仍严格校验
    //    用于本地自签证书测试,生产环境建议关闭
    allowSelfSignedCert: false,
  },

  // ===== Android 平台配置 =====
  android: {
    sdkPath: null,                    // Android SDK 路径(默认自动查找)
    adbPath: null,                    // adb.exe 路径(默认自动查找)
    minSdkVersion: 29,                // 最低 SDK(29=Android 10.0)
    targetSdkVersion: 36,             // 目标 SDK
    compileSdkVersion: 37,            // 编译 SDK
    buildToolsVersion: '37.0.0',      // 构建工具版本
    gradleDistributionUrl: null,      // 下载地址,示例:'https://mirrors.cloud.tencent.com/gradle/gradle-9.5.1-bin.zip'
    // Maven 仓库,用于 buildscript 插件与 allprojects 依赖;按顺序尝试,失败回退下一个
    // 未配置时使用内置默认:阿里云 public/google/gradle-plugin + 官方 google/mavenCentral
    mavenRepositories: null,          // 示例见下,按需取消注释
    // mavenRepositories: [
    //   'https://maven.aliyun.com/repository/public',         // Maven Central:通用开源库
    //   'https://maven.aliyun.com/repository/google',         // Google Maven:AGP、AndroidX
    //   'https://maven.aliyun.com/repository/gradle-plugin',  // Gradle 插件门户:插件本体
    // ],
    abiFilters: ['arm64-v8a'],        // 打包架构(真机用 arm64-v8a, 模拟器加 x86_64)
    icon: './build/icon.png',         // 应用图标(建议 512x512 PNG)
    usesCleartextTraffic: true,       // 是否允许明文流量(http)
    permissions: [                    // 额外权限(按需添加)
      // 'android.permission.INTERNET',   // INTERNET 始终包含,不需配置
      // 'android.permission.ACCESS_NETWORK_STATE',
      // 'android.permission.CAMERA',
      // 'android.permission.READ_EXTERNAL_STORAGE',
    ],
    // 签名配置(可选)
    //
    // 不配置也能打 release:模板默认用 debug keystore 签名(可安装、可本地测试,不可上架);
    // 需要上架时再配置下面任一种:
    //
    // 方式一:Android SDK 自带 debug keystore(本地测试常用)
    //   keystore:       %USERPROFILE%\.android\debug.keystore   (Windows)
    //                   ~/.android/debug.keystore                 (macOS/Linux)
    //   storePassword:  'android'
    //   keyAlias:       'androiddebugkey'
    //   keyPassword:    'android'
    //
    // 取消下方整块注释即视为"启用签名",此时 4 项均为必填(缺项会在构建前报错)
    signing: {
      // keystore:      './build/release.keystore', // 必填:keystore 路径(相对用户项目根)
      // storePassword: '',                         // 必填:keystore 密码
      // keyAlias:      '',                         // 必填:密钥别名
      // keyPassword:   '',                         // 必填:密钥密码(与 storePassword 相同可填同值)
    },
  },

  // ===== iOS 平台配置 =====
  // 说明: 当前仅支持 Node 18;Node 18+ 需自行适配 libnode.so
  ios: {
    deploymentTarget: '15.1',         // 最低 iOS 版本(RN 0.87 要求 15.1+)
    icon: './build/icon.png',         // 应用图标(建议 1024x1024 PNG)
    // 签名配置(仅 macOS,发布时必填):
    //   teamId              Apple Developer Team ID
    //   provisioningProfile 描述文件路径(写入 exportOptions.plist)
    //   certificate         P12 证书路径(导入临时 keychain 供 xcodebuild 签名用)
    //   certificatePassword P12 密码
    signing: {
      // teamId: '',
      // provisioningProfile: './build/profile.mobileprovision',
      // certificate: './build/cert.p12',
      // certificatePassword: '',
    },
  },

  // ===== 高级选项 =====
  advanced: {
    keepAlive: true,                  // 是否发送心跳保持 Node.js 进程活跃
    heartbeatInterval: 5000,          // 心跳间隔(毫秒)
  },

  // ===== node_modules 优化 =====
  // 构建时合并 JS + 清空已复制到项目根的资源 + 清平台二进制 + 清开发文件,加速启动
  // 默认开启;若构建或运行异常,可按下述方式关闭或排除问题包
  optimize: {
    enabled: true,                     // 是否启用(默认 true)
    // exclude: ['包名'],              // 排除优化时异常或不想优化的包(默认空)
  },

  // ===== 扩展点 =====
  // 不重置的模板文件(路径相对于 node-mobile-app-build/,如 'android/app/src/main/AndroidManifest.xml')
  keepFiles: [],
  // 额外 RN 原生依赖包名数组(用于 autolink 识别,含原生模块的包必须在此声明)
  // 安装命令用 --save-dev,这些是开发依赖,不会进移动端 Node 环境
  // 示例: npm install --save-dev react-native-camera
  //       extraRnDependencies: ['react-native-camera']
  // 未安装的包会在 test/build 时中断并提示安装命令
  extraRnDependencies: [],

  // ===== 长按图标快捷方式(可选)=====
  // Android 长按桌面图标弹出菜单 / iOS 主屏长按图标弹出菜单;
  // 点击后 App 加载 base URL + path,即 http://127.0.0.1:<port> + path
  // - id:   必填,唯一标识(用于 deep link,建议英文小写+下划线)
  // - title:必填,菜单里显示的文字
  // - longLabel:必填,菜单里显示的长文字
  // - icon: 可选,菜单里显示的图标(相对用户项目根目录的 PNG,建议 96x96)
  // - enabled:可选,是否启用(默认 true)
  // - path: 必填,以 / 开头,点击后拼接在服务地址后面
  // 最多 4 项(Android 静态快捷方式与 iOS 均限制 4 个)
  // 默认入口 cli-assets/server.js 已内置示例路由,取消下方注释即可验证或自定义修改
  appShortcuts: [
    // { id: 'settings', title: '示例快捷跳转1', longLabel: '示例快捷跳转1·设置页', icon: null, enabled: true, path: '/settings' },
    // { id: 'profile', title: '示例快捷跳转2', longLabel: '示例快捷跳转2·我的页', icon: null, enabled: true, path: '/profile' },
    // { id: 'orders', title: '示例快捷跳转3', longLabel: '示例快捷跳转3·订单页', icon: null, enabled: true, path: '/orders' },
    // { id: 'help', title: '示例快捷跳转4', longLabel: '示例快捷跳转4·帮助反馈', icon: null, enabled: true, path: '/help' },
  ],

  // ===== 桌面小部件(快捷跳转)=====
  // 长按图标菜单/小部件面板中出现,点击按钮跳转到对应 path
  // items 留空时默认复用 appShortcuts
  appWidget: {
    enabled: true,
    label: '快捷方式',
    description: '添加小部件',
    minWidth: 110,
    minHeight: 40,
    resizeMode: 'horizontal',
    items: [
      { id: 'w-settings', title: '设置', path: '/settings' },
      { id: 'w-profile', title: '我的', path: '/profile' },
    ],
  },
  // ===== 排除文件/目录(复制到壳工程时排除) =====
  excludeFiles: [
    '.git/',
    '.vscode/',
    '.idea/',
    '.vs/',
    'node_modules/',
    'sessions/',
    'users.json',
    '.env',
    '*.log',
    '*.md',
    '*.tgz',
    '*.bak',
    '.backup*',
    'dist/',
    'out/',
    'build/',
    'tests/',
    './mobileAppConfig.js'            // 配置文件本身不打包
  ],

  // ===== 允许执行安装脚本的包 =====
  allowScripts: {
    'node': true,
    'unrs-resolver': true,
    '@parcel/watcher': true,
    'bcrypt': true,
  }
};

export { mobileAppConfig, mobileAppConfig as default };