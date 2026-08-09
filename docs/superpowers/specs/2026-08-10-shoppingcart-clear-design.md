# 购物车清空功能前端修复设计

日期：2026-08-10
范围：`miniapp/`（微信小程序前端），后端零改动

## 背景与现状（实测）

对购物车清空功能进行查看与全链路测试，结论如下：

1. **后端清空功能已存在且完全正常**（用户指出，实测确认）：
   - `ShoppingCartController` 已有 `@DeleteMapping("/clean")` → `cleanShoppingCart()`
   - `ShoppingCartServiceImpl.cleanShoppingCart()` 按 `BaseContext.getCurrentId()` 清空用户购物车
   - `ShoppingCartMapper.deleteByUserId()` 执行 `delete from shopping_cart where user_id = #{userId}`
   - 实测链路：添加菜品46/47 → list 返回 2 条 → `DELETE /user/shoppingCart/clean` 返回 200 → list 返回空 ✅

2. **前端存在 3 个问题**：
   - **路径不匹配（核心 bug）**：`api/index.js:23` 的 `clearShoppingCart` 调用 `DELETE /user/shoppingCart`（无 `/clean`），实测 404。后端实际路径是 `/user/shoppingCart/clean`。
   - **清空按钮被隐藏**：上一任务（按"隐藏减购/清空"决策）从 `cart.wxml` 移除了"清空"按钮。
   - **`cart.js` 无 `clearCart` 方法**：上一任务一并删除了该方法。

## 用户决策

1. 清空按钮交互：**带确认弹窗**（`wx.showModal`，防误触）。
2. 范围：**仅清空**，减购按钮保持隐藏。
3. 后端零改动（接口已存在且验证通过）。

## 设计方案（仅前端 3 个文件）

### 1. `miniapp/api/index.js`

将 `clearShoppingCart` 路径由 `/user/shoppingCart` 改为 `/user/shoppingCart/clean`：

```js
clearShoppingCart: () => request({ url: '/user/shoppingCart/clean', method: 'DELETE' }),
```

### 2. `miniapp/pages/cart/cart.wxml`

底部栏加回"清空"按钮（置于合计左侧）：

```xml
<view class="bottom-bar safe-bottom">
  <view class="clear-btn" bindtap="clearCart">清空</view>
  <view class="total"><text class="rmb">￥</text>{{total}}</view>
  <view class="submit-btn {{cartList.length > 0 ? '' : 'disabled'}}" bindtap="goOrder">去结算</view>
</view>
```

> `clear-btn` 样式在 `cart.wxss` 中仍存在（上一任务只删了按钮与 JS，未删样式），无需改动样式。

### 3. `miniapp/pages/cart/cart.js`

加回 `clearCart` 方法（带确认弹窗，成功后再刷新列表）：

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

## 改动文件清单

| 文件 | 改动 |
|---|---|
| `miniapp/api/index.js` | `clearShoppingCart` 路径 → `/user/shoppingCart/clean` |
| `miniapp/pages/cart/cart.wxml` | 底部栏加回"清空"按钮 |
| `miniapp/pages/cart/cart.js` | 加回 `clearCart`（确认弹窗） |

**后端零改动。**

## 错误处理与边界

- 清空失败：`clearCart` 的 `.catch(() => {})` 静默处理，列表保持原状。
- 购物车为空时点"清空"：无副作用（后端 DELETE 对空表幂等，返回 200）。
- 确认弹窗取消：不调用接口，列表不变。

## 验证方式

1. 后端已实测通过（添加→清空→查空，见"背景与现状"）。
2. 前端 `node --check` 验证 `cart.js` 语法。
3. 用户在微信开发者工具验证：
   - 购物车页有商品时显示"清空"按钮
   - 点"清空"→ 弹确认框 → 确认后列表清空、合计归零
   - 取消确认框则列表不变
