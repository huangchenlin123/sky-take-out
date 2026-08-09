# 购物车清空功能前端修复 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 修复小程序购物车清空功能——修正 `clearShoppingCart` 接口路径并加回"清空"按钮，后端零改动。

**Architecture:** 后端 `DELETE /user/shoppingCart/clean` 接口已存在且实测通过；仅修复前端三处：`api/index.js` 路径、`cart.wxml` 按钮、`cart.js` 方法。

**Tech Stack:** 微信小程序原生（JS/WXML，CommonJS），无单元测试框架；用 `node --check` 验证 JS 语法，最终由用户在微信开发者工具手动验证。

## Global Constraints

- **后端零改动**——清空接口 `DELETE /user/shoppingCart/clean` 已存在且实测通过（添加→清空→查空全链路 200）。
- 后端实际清空路径为 `/user/shoppingCart/clean`（**带 `/clean`**），前端必须与之匹配。
- 清空按钮交互：**带确认弹窗**（`wx.showModal`），仅清空，减购按钮保持隐藏。
- 购物车为空时清空无副作用（后端 DELETE 幂等）。

---

## 文件结构

| 文件 | 职责 | 改动 |
|---|---|---|
| `miniapp/api/index.js` | 接口封装 | 修正 `clearShoppingCart` 路径 |
| `miniapp/pages/cart/cart.wxml` | 购物车结构 | 底部栏加回"清空"按钮 |
| `miniapp/pages/cart/cart.js` | 购物车逻辑 | 加回 `clearCart` 方法 |

---

### Task 1: 修正 `api/index.js` 的 `clearShoppingCart` 路径

**Files:**
- Modify: `sky-take-out/miniapp/api/index.js`（第 23 行）

**Interfaces:**
- Produces: `clearShoppingCart()` → `DELETE /user/shoppingCart/clean`（Task 3 消费）

- [ ] **Step 1: 修改路径**

将：

```js
clearShoppingCart: () => request({ url: '/user/shoppingCart', method: 'DELETE' }),
```

替换为：

```js
clearShoppingCart: () => request({ url: '/user/shoppingCart/clean', method: 'DELETE' }),
```

- [ ] **Step 2: 验证路径**

Run: `grep -n "clearShoppingCart" sky-take-out/miniapp/api/index.js`
Expected: 输出含 `/user/shoppingCart/clean`

- [ ] **Step 3: 提交**

```bash
git add sky-take-out/miniapp/api/index.js
git commit -m "fix(miniapp): 修正购物车清空接口路径为 /user/shoppingCart/clean"
```

---

### Task 2: `cart.wxml` 加回"清空"按钮

**Files:**
- Modify: `sky-take-out/miniapp/pages/cart/cart.wxml`（底部栏）

**Interfaces:**
- Produces: 底部栏含 `clear-btn`（`bindtap="clearCart"`，Task 3 提供方法）

- [ ] **Step 1: 在底部栏加回按钮**

将：

```xml
  <view class="bottom-bar safe-bottom">
    <view class="total"><text class="rmb">￥</text>{{total}}</view>
    <view class="submit-btn {{cartList.length > 0 ? '' : 'disabled'}}" bindtap="goOrder">去结算</view>
  </view>
```

替换为：

```xml
  <view class="bottom-bar safe-bottom">
    <view class="clear-btn" bindtap="clearCart">清空</view>
    <view class="total"><text class="rmb">￥</text>{{total}}</view>
    <view class="submit-btn {{cartList.length > 0 ? '' : 'disabled'}}" bindtap="goOrder">去结算</view>
  </view>
```

- [ ] **Step 2: 验证按钮**

Run: `grep -n "clear-btn\|clearCart" sky-take-out/miniapp/pages/cart/cart.wxml`
Expected: 输出含 `clear-btn` 与 `bindtap="clearCart"`

- [ ] **Step 3: 确认 `clear-btn` 样式仍存在**

Run: `grep -n "clear-btn" sky-take-out/miniapp/pages/cart/cart.wxss`
Expected: 有匹配（样式保留，无需改动）

- [ ] **Step 4: 提交**

```bash
git add sky-take-out/miniapp/pages/cart/cart.wxml
git commit -m "feat(miniapp): 购物车底部栏加回清空按钮"
```

---

### Task 3: `cart.js` 加回 `clearCart` 方法

**Files:**
- Modify: `sky-take-out/miniapp/pages/cart/cart.js`（在 `addOne` 之后插入）

**Interfaces:**
- Consumes: `api.clearShoppingCart()`（Task 1）、`this.loadCart()`（页面已有）
- Produces: `clearCart()` 页面方法（Task 2 的 `bindtap` 绑定）

- [ ] **Step 1: 插入 `clearCart` 方法**

在 `addOne` 方法结束的 `},` 与 `// 去下单` 之间插入：

```js
  // 清空
  clearCart() {
    wx.showModal({
      title: '提示',
      content: '确定清空购物车吗？',
      success: (res) => {
        if (res.confirm) {
          api.clearShoppingCart()
            .then(() => this.loadCart())
            .catch(() => {});
        }
      }
    });
  },
```

- [ ] **Step 2: 语法验证**

Run: `node --check sky-take-out/miniapp/pages/cart/cart.js`
Expected: 无输出（语法正确）

- [ ] **Step 3: 确认方法完整**

Run: `grep -n "clearCart" sky-take-out/miniapp/pages/cart/cart.js`
Expected: 输出 `clearCart()` 定义行

- [ ] **Step 4: 提交**

```bash
git add sky-take-out/miniapp/pages/cart/cart.js
git commit -m "feat(miniapp): 购物车加回 clearCart 清空方法（带确认弹窗）"
```

---

## 验证方式（用户在微信开发者工具执行）

1. 导入 `miniapp/` 目录运行。
2. 首页加购任意菜品，进入购物车页。
3. 底部栏应显示"清空"按钮；点"清空"弹确认框"确定清空购物车吗？"。
4. 点"确定"→ 列表清空、合计归零；点"取消"→ 列表不变。
5. 空购物车时点"清空"无报错。

## 自审记录

- 规格覆盖：路径修复（Task 1）、按钮（Task 2）、方法（Task 3）、后端零改动（约束）、验证（验证节）——全覆盖。
- 占位符：无 TBD/TODO；每步含完整代码。
- 类型一致：`api.clearShoppingCart()`（Task 1 定义路径）被 Task 3 消费；`clearCart`（Task 3 定义）被 Task 2 的 `bindtap` 绑定——签名与名称一致。
