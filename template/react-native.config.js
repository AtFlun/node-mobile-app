// React Native 项目配置(ESM,与 metro.config.js 等保持一致)
// 包名是可配置项(android/app/build.gradle 用变量),react-native config 的正则抓不到字面量,
// 故在此显式声明,供 :app:generateAutolinkingPackageList 读取,避免 Could not find project.android.packageName
export default {
  project: {
    android: {
      packageName: 'com.example.app',
    },
  },
};