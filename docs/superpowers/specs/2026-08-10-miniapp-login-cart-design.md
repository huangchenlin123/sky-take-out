# 小程序登录 + 购物车功能完善设计

日期：2026-08-10
范围：`miniapp/`（微信小程序前端），后端代码不改动

## 背景与现状

探索 `miniapp/` 后发现，小程序前端已有登录和购物车的基础代码，但存在以下问题：

1. **登录**：首页 `checkLogin` 已实现静默登录（`wx.login` → `POST /user/user/login` → 存 token），但"我的"页登录功能不完整——登录按钮只是跳转首页，无退出登录，也不显示登录状态。
2. **购物车**：前端购物车页/首页调用了 `subShoppingCart`（`POST /user/shoppingCart/sub`）和 `clearShoppingCart`（`DELETE /user/shoppingCart`），但**后端没有这两个接口**（实测 404），减购、清空功能实际不可用。
3. **后端接口实测**：`/user/user/login`、`/user/shoppingCart/list`、`/user/shoppingCart/add` 均可用。

## 用户决策

1. **减购/清空**：隐藏按钮，完全不动后端（购物车仅保留加购与查看）。
2. **登录范围**：保持静默登录机制，完善"我的"页——显示登录/未登录状态、登录按钮、退出登录按钮；不追求微信昵称头像展示。
3. **验证方式**：用户在微信开发者工具中自行运行小程序验证，提供操作步骤。

## 设计方案（方案 A：抽取公共登录模块）

### 1. 登录功能

**`miniapp/app.js`** 新增 `login()` 公共方法：

- 已有 token → 直接 resolve（防重复登录）。
- 否则 `wx.login` 获取 code → 调 `api.userLogin({ code })` → `setToken(data.data.token)` → resolve 登录结果。
- 失败 reject，由调用方统一 `wx.showToast` 提示。
- **实现要点**：`api` 模块需在方法内部 `require`（而非文件顶部）。因为 `utils/request.js` 顶层执行 `getApp()`，若在 `app.js` 顶部 require，`App()` 尚未构造完成，`getApp()` 返回 `undefined`，后续请求会出错。

**`miniapp/pages/my/my.js` + `my.wxml`**：

- `data` 增加 `isLogin`；`onShow` 时根据 `app.globalData.token` 刷新。
- 未登录：显示提示文案 + 登录按钮（调 `app.login()`，成功后再刷状态）。
- 已登录：显示"已登录"状态 + 退出登录按钮（`wx.showModal` 确认 → 清除 token 与本地存储）。
- 登录失败：`wx.showToast` 提示。

**`miniapp/pages/index/index.js`**：

- `checkLogin` 改为调用 `app.login()` 复用公共方法。
- 删除未绑定到任何按钮的 `subFromCart` 死代码。

### 2. 购物车功能调整

**`miniapp/pages/cart/cart.wxml`**：

- 商品行内移除减购（−）按钮，保留数量显示与 +（加购）按钮。
- 底部栏移除"清空"按钮，保留合计与"去结算"。

**`miniapp/pages/cart/cart.js`**：

- 删除不再使用的 `subOne`、`clearCart` 方法。
- 保留 `loadCart`、`addOne`、`goOrder`、`goBack`。

**`miniapp/api/index.js`**：保留 `subShoppingCart`/`clearShoppingCart` 定义不动（无副作用，避免过度改动）。

## 改动文件清单

| 文件 | 改动 |
|---|---|
| `miniapp/app.js` | 新增 `login()` 公共方法 |
| `miniapp/pages/my/my.js` | 登录/退出逻辑 + 状态刷新 |
| `miniapp/pages/my/my.wxml` | 登录态 UI + 登录/退出按钮 |
| `miniapp/pages/index/index.js` | `checkLogin` 复用公共方法，删 `subFromCart` 死代码 |
| `miniapp/pages/cart/cart.js` | 删除 `subOne`/`clearCart` |
| `miniapp/pages/cart/cart.wxml` | 移除减购、清空按钮 |

**后端代码零改动。**

## 错误处理与边界

- 登录失败：统一 `wx.showToast` 提示，登录状态保持未登录。
- 重复登录：`login()` 已有 token 时直接返回，避免重复请求。
- 购物车为空：已有空状态与"去点餐"引导，保留。
- 后端未运行时：`utils/request.js` 已有网络失败静默处理，页面展示空态。

## 验证方式

1. 重启后端服务，使 `GET /user/shoppingCart/list` 的修复生效（实施阶段由开发者重启）。
2. 用户在微信开发者工具导入 `miniapp/` 目录，检查：
   - 首页自动静默登录（无报错），正常加载店铺状态、分类与菜品。
   - 首页点击菜品 **+** 加购，底部购物车栏数量/金额随之变化。
   - 进入购物车页，商品正常展示，只有 **+** 加购，无减购/清空入口。
   - "我的"页显示登录状态；登录按钮可用；退出登录后显示未登录态，再登录恢复已登录。
