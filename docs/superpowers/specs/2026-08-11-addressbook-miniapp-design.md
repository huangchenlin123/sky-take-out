# 小程序地址簿模块完善 —— 设计文档

日期：2026-08-11

## 背景与目标

后端已导入 day08 地址簿模块（5 个文件，7 个接口），并经功能测试验证通过。小程序 `miniapp/` 中已存在地址簿页面（`pages/address` 列表页 + `pages/addressEdit` 编辑页），但存在与后端接口不匹配的问题。本次目标：**修复并完善现有小程序地址簿页面，使其与后端 7 个接口完全对齐，并完成可执行的测试验证。**

## 后端接口清单（对齐依据）

| 方法 | 路径 | 参数绑定 | 说明 |
|---|---|---|---|
| GET | `/user/addressBook/list` | - | 当前用户全部地址 |
| POST | `/user/addressBook` | body | 新增（后端强制 `isDefault=0`） |
| GET | `/user/addressBook/{id}` | 路径变量 | 按 id 查询 |
| PUT | `/user/addressBook` | body | 修改（XML 仅更新 consignee/sex/phone/detail/label/isDefault） |
| PUT | `/user/addressBook/default` | body | 设置默认（先全量置 0，再设目标为 1） |
| DELETE | `/user/addressBook?id=` | **query 参数** | 删除（无 `@PathVariable`） |
| GET | `/user/addressBook/default` | - | 查询默认地址（无则返回 code=0） |

## 现状与问题

1. **严重：`deleteAddress` URL 不匹配**。小程序发 `DELETE /user/addressBook/{id}`，后端为 `@DeleteMapping` + query 参数，导致删除返回 404，删除功能失效。
2. **表单缺 `label`（标签）字段**。后端 `insert`/`update` SQL 均含 `label` 列、实体含 `label`，但 `addressEdit` 页面无此字段。
3. **编辑加载低效**。用 `getAddressList()` 全列表遍历查找，后端已有 `GET /user/addressBook/{id}` 可用。
4. **新增时"设为默认"开关无效且误导**。后端 `save` 强制 `isDefault=0`，新增勾选不生效。

## 修改方案（最小改动）

### 1. `miniapp/api/index.js`
- 修复 `deleteAddress`：`url: '/user/addressBook?id=' + id`（**显式拼接 query 参数**。注意：微信 `wx.request` 对 DELETE 方法的 `data` 会作为请求体发送而非拼入 URL，而后端 `deleteById(Long id)` 从 query 取参，故必须显式拼接，不能依赖 `data` 传参）。
- 新增 `getAddressById(id)`：`GET /user/addressBook/{id}`。

### 2. `miniapp/pages/addressEdit/addressEdit.js`
- 表单 `form` 增加 `label` 字段；编辑加载时填充，保存时提交。
- 编辑加载改用 `getAddressById(id)`，替代列表遍历。
- 新增模式（`id` 为空）隐藏"设为默认"开关；编辑模式保留。
- 表单校验：标签为非必填。

### 3. `miniapp/pages/addressEdit/addressEdit.wxml`
- 增加"标签"输入行，`data-field="label"`，placeholder 提示"如：家、公司、学校"。
- 新增模式不渲染"设为默认"开关行。

### 4. `miniapp/pages/address/address.js`
- `deleteAddress` 调用签名不变（`api.deleteAddress(id)`），内部由封装层修复；删除成功后刷新列表（已有逻辑）。

### 5. 不改动
- 后端代码、`pages/address` 的 wxml/wxss、`pages/my` 入口、`getDefaultAddress` 封装。

## 测试方案

微信小程序需开发者工具运行，命令行无法直接启动。采用 **Node mock `wx` 环境 + 真实后端联调**：

1. 编写 Node 测试脚本，mock 全局 `wx`：
   - `wx.request` → 用 Node `http` 模块转发到本地后端（`http://127.0.0.1:8081`），保持 method/data/header
   - `wx.showToast` / `wx.removeStorageSync` / `wx.getStorageSync` / `wx.setStorageSync` 打桩
2. 加载 `miniapp/utils/request.js` + `miniapp/api/index.js`，注入测试 token（`userId=1`）。
3. 按序执行 7 个接口调用，验证：
   - 删除接口（修复后）`DELETE /user/addressBook?id=x` 返回 `code=1`，数据库记录被删
   - `getAddressById` 返回对应地址
   - 新增含 `label` 地址 → 后端 `insert` 成功，`label` 落库
   - 编辑含 `label` / `isDefault` → `update` 生效
   - list / setDefault / getDefault 接口响应正确
4. 前端表单校验与页面交互逻辑做静态核对；UI 渲染由用户在微信开发者工具中人工确认。

## 成功标准

- 修复后 7 个接口在小程序 API 层全部调用成功（HTTP 200 + `code=1`）。
- 删除、新增带标签、按 id 查询、编辑等关键场景在 Node 联调中验证通过。
- 小程序代码与后端注解（方法/路径/参数绑定）完全一致。
