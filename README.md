# 有序列表编号

在 Windows 桌面版思源（3.8.12 起）通过块标调整当前一组有序列表的显示编号。

![从块标的插件菜单选择有序列表编号样式](./preview.png)

## 本地安装

1. 在思源的「设置 → 关于」查看工作空间目录。
2. 下载 [GitHub Release 的 package.zip](https://github.com/lisontowind/sy-list-style/releases/latest/download/package.zip)，解压到该工作空间的 `data/plugins/sy-list-style`。解压后 `plugin.json` 应直接位于 `sy-list-style` 文件夹中。
3. 重启思源，在「设置 → 集市 → 已下载 → 插件」启用「有序列表编号」。

## 使用

- 从有序列表项的「块标 → 插件 → 编号样式」选择 `1. 2.`、`a. b.`、`A. B.`、`i. ii.`、`I. II.`、`(1) (2)`、`[1] [2]`、`一. 二.` 或 `① ②`。同一组直接同级的项使用同一种样式，子列表按各自的样式显示。
- 样式保存在列表块的 `custom-sy-list-style` 属性中。选择「恢复思源默认」即可删除它。列表的起始编号及编辑后的重新编号仍由思源处理。
- 在插件设置打开「PDF 使用自定义编号」，再从思源的导出菜单打开 PDF 预览。
- 在插件设置打开「Word 使用自定义编号」，再从当前文档的「标题块标 → 插件 → 导出 Word」下载 `.docx`。Word 里的列表可以继续自动编号。导出使用思源配置的 Pandoc，Word 模板沿用插件能识别的 `--reference-doc` 或桌面版内置模板。
- 「超过 20 继续带圈」适用于编辑器和启用转换的 PDF。Word 保留原生编号，`⑲、⑳` 后显示 `21、22`。字母序列按 Word 的习惯使用 `z.、aa.、bb.`。

三个开关首次安装时均为关闭状态。

## 构建

```powershell
npm ci
npm test
npm run build
```

构建生成 `dist/sy-list-style/`、带版本号的安装包和供思源集市读取的 `dist/package.zip`。图标和说明图的排版源文件位于 `assets/preview.html`。

## 许可证

本插件使用 [MIT 许可证](./LICENSE)。
