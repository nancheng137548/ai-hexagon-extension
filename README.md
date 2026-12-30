# AI 六边形 · Chrome 学习助手

**原作者 [WNT](https://scriptcat.org/zh-CN/script-show-page/4748)** · 原作《AI 六边形》7.51.73 · [MIT 许可与版权声明](LICENSE)

这是 WNT 原作的非官方 Chrome 扩展改编版，当前版本为 **7.51.75**。项目保留了原版的题型判断、提示词、题卡选择器、面板样式和 AI 对话组件，整合了课程片段续播、分课计时、多标签任务管理和本机连接配置。

## 安装

**[下载 Chrome 扩展 v7.51.75（ZIP）](https://github.com/nancheng137548/ai-hexagon-extension/raw/refs/heads/main/dist/AI-Hexagon-v7.51.75.zip)** · [发行说明](https://github.com/nancheng137548/ai-hexagon-extension/releases)

1. 解压扩展 ZIP，找到含有 `manifest.json` 的 `KeFan` 文件夹。也可以通过 **Code → Download ZIP** 下载源码，解压后使用 [work/keFan](work/keFan)。
2. 打开 Chrome 120 或更高版本，在地址栏输入 `chrome://extensions/`，开启开发者模式，点击「加载已解压的扩展程序」，选择上一步找到的文件夹。
3. 进入扩展选项，按需启用平台和配置自己的服务。首次使用建议先确认启动方式和自动操作选项。使用前请遵守课程与平台的相关规定。

已安装旧版时，请先阅读[原位升级说明](work/keFan/使用说明.md#原位升级)。保留原来的加载目录，在原扩展上点「重新加载」，以便沿用本机设置。请避免同时启用原脚本和此扩展。

上方扩展 ZIP 的 SHA-256 校验值为 `7b01e8fdc501bc69f72bb96eb59d070e9d5519ed5297ea2ad865f983d58dfff8`。GitHub 自动生成的源码压缩包包含测试和其他文件，校验值会不同。

## 功能与数据

- **课程播放** 支持智慧树讲解片段、断点续播、定时停止及多标签任务管理。
- **题目识别** 7.51.75 修正了智慧树作业里把选项圆点当成题图的问题，分别读取题干、选项文字和选中状态。真实插图仍受图片识别开关控制。
- **可选的 AI 和题库服务** 需要自行配置。启用外部服务会把相关题目或提问发送给所选服务商，可能产生费用。请先核对目标地址和要发送的内容。
- **本机设置** 连接密钥加密保存在当前浏览器的扩展存储中。卸载或清除浏览器数据前请自行备份。请勿公开密钥、浏览器配置、课程数据或脚本猫备份。

更多平台设置、暂停与恢复、权限和故障排查见[使用说明](work/keFan/使用说明.md)。

## 源码与构建

扩展采用 Manifest V3。[work/keFan](work/keFan) 可直接加载。要生成分发包，在仓库根目录运行以下命令，需要 Python 3.10 以上版本和 Node.js。

```powershell
python work/bundle.py
```

构建脚本检查脚本语法、清单、权限和打包范围，生成 `outputs/KeFan/` 和 `outputs/AI六边形-v7.51.75.zip`。分发包保留 [WNT 的许可与改编说明](work/keFan/LICENSE.txt)。

## 离线测试

测试用模拟网页和模拟连接，在独立 Chromium 配置中运行。以下为 Windows PowerShell 示例，需先安装 FFmpeg 并完成上面的构建。首次安装开发依赖需要联网。

```powershell
Set-Location work
python -m pip install playwright
$env:PLAYWRIGHT_BROWSERS_PATH = Join-Path $PWD 'pw'
python -m playwright install chromium
npm install --no-save --package-lock=false eslint@9 globals@16
ffmpeg -v error -n -f lavfi -i "color=c=0x152C45:s=320x180:r=10:d=180" -an -c:v libvpx -g 10 -deadline realtime long.webm
node lint_kefan.cjs ../outputs/KeFan
python -B check_release.py
```

视频样本只需生成一次。只想检查智慧树题目识别时，可运行 `python -B check_release.py zhs_extract`。公开源码默认运行 33 组测试。第 34 组 `hex_upgrade` 需要将两份历史包 `KeFan-v0.8.3.zip` 和 `AI六边形-v7.51.74.zip` 放入 `work/rollback/`，测试前会校验文件摘要。仓库不附带历史备份。

离线用例覆盖模拟场景。网站布局变动、实际课程状态及第三方接口可用性仍需在使用时确认。
