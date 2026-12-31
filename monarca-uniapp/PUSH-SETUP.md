# 推送通知 (uni-push 2.0) 配置说明 / Push notification setup

管理后台新增「通知 / الإشعارات」页面，可以给所有安装 App 的用户发推送（优惠、新品、更新提醒）。
代码已完成，需要开发者在 DCloud / Apple / 服务器上完成以下配置：

1. **DCloud 开发者中心**：为应用 `__UNI__F62FACB` 开通 **uni-push 2.0**，关联一个 uniCloud 服务空间（阿里云）。
   - Android：配置厂商通道（至少 FCM，可选华为/小米/OPPO/vivo）。
   - iOS：上传 **APNs 推送证书**（生产环境 .p12 或 .p8 Key），Bundle ID `com.itsmonarca.shopping`。
2. **Apple Developer**：App ID 打开 *Push Notifications* 能力，重新生成描述文件。manifest 已加 `aps-environment: production`。
3. **云函数**：在 HBuilderX 里关联服务空间，上传 `uniCloud-aliyun/cloudfunctions/monarca-push`
   - 复制 `config.example.json` 为 `config.json`，`secret` 填一个 ≥32 位随机字符串。
   - 在 uniCloud 控制台给该云函数开启 **URL 化**，路径 `/monarca-push`，记下完整 https 地址。
4. **服务器**（/etc/... 的环境变量，和 DEPLOY 一样的位置）：
   - `MONARCA_PUSH_URL=https://<服务空间域名>/monarca-push`
   - `MONARCA_PUSH_SECRET=<和 config.json 相同的值>`
   - 重启服务。后台「通知」页面不再显示红色“未连接”提示即成功。
5. **打包 4.7.9 (47012)** 并提交 App Store / Google Play。只有 4.7.9 及以后的用户能收到推送。

测试：手机安装 4.7.9 后打开一次 App，后台「通知」页面里“已注册手机”数量会 +1；发一条测试通知即可。
