# 小程序登录 + 购物车功能完善 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 完善 `miniapp/` 小程序——抽取公共静默登录方法、完善"我的"页登录/退出、隐藏购物车减购/清空入口，后端代码零改动。

**Architecture:** 在 `app.js` 新增 `login()` 公共方法（封装 `wx.login` → 后端 `/user/user/login` → 存 token），首页与我的页复用；购物车页仅移除减购/清空按钮及对应 JS 方法。

**Tech Stack:** 微信小程序原生（WXML/WXSS/JS，CommonJS），无单元测试框架；用 `node --check` 做 JS 语法验证，最终由用户在微信开发者工具手动验证。

## Global Constraints

- **后端代码零改动**（用户决策）。
- 登录保持**静默登录**机制：`wx.login` → `POST /user/user/login`（请求头自动带 `authentication`，见 `utils/request.js`）。
- **`app.js` 中 api 模块必须在 `login()` 方法内部 require**，不能放文件顶部——`utils/request.js` 顶层执行 `getApp()`，若在 `App()` 构造前 require 会拿到 `undefined`。
- 减购/清空入口一律移除，不调用不存在的后端接口 `/user/shoppingCart/sub`、`DELETE /user/shoppingCart`。
- 后端购物车 `GET /user/shoppingCart/list` 修复（返回真实列表）需重启后端进程（PID 37400）后生效。

---

## 文件结构

| 文件 | 职责 | 改动 |
|---|---|---|
| `miniapp/app.js` | 应用入口 / 公共登录 | 新增 `login()` 方法 |
| `miniapp/pages/my/my.js` | 我的页逻辑 | 登录/退出、状态刷新 |
| `miniapp/pages/my/my.wxml` | 我的页结构 | 登录态 UI + 登录/退出按钮 |
| `miniapp/pages/my/my.wxss` | 我的页样式 | 新增 `.login-btn` 样式 |
| `miniapp/pages/index/index.js` | 首页逻辑 | `checkLogin` 复用公共方法、删 `subFromCart` |
| `miniapp/pages/cart/cart.js` | 购物车逻辑 | 删除 `subOne`/`clearCart` |
| `miniapp/pages/cart/cart.wxml` | 购物车结构 | 移除减购、清空按钮 |

---

### Task 1: app.js 新增公共 `login()` 方法

**Files:**
- Modify: `sky-take-out/miniapp/app.js`

**Interfaces:**
- Produces: `App.login() → Promise`（resolve `data.data` / 已有 token 时 resolve `{token}`；reject 错误对象）

- [ ] **Step 1: 在 `app.js` 末尾追加 `login()` 方法**

修改后完整文件（替换原有内容）：

```js
// app.js
App({
  globalData: {
    baseUrl: 'http://localhost:8080',
    token: '',
    userInfo: null
  },

  onLaunch() {
    // 启动时从本地恢复 token
    const token = wx.getStorageSync('token');
    if (token) {
      this.globalData.token = token;
    }
  },

  // 保存 token
  setToken(token) {
    this.globalData.token = token;
    wx.setStorageSync('token', token);
  },

  // 静默登录：wx.login 获取 code → 后端换取 token（返回 Promise）
  login() {
    return new Promise((resolve, reject) => {
      if (this.globalData.token) {
        resolve({ token: this.globalData.token });
        return;
      }
      // 方法内 require，避免 App() 构造前 getApp() 返回 undefined
      const api = require('./api/index');
      wx.login({
        success: (res) => {
          if (!res.code) {
            reject({ msg: '获取登录凭证失败' });
            return;
          }
          api.userLogin({ code: res.code })
            .then((data) => {
              this.setToken(data.data.token);
              resolve(data.data);
            })
            .catch(reject);
        },
        fail: reject
      });
    });
  }
});
```

- [ ] **Step 2: 语法验证**

Run: `node --check sky-take-out/miniapp/app.js`
Expected: 无输出（语法正确）

- [ ] **Step 3: 提交**

```bash
git add sky-take-out/miniapp/app.js
git commit -m "feat(miniapp): app.js 新增公共静默登录方法"
```

---

### Task 2: 我的页登录/退出

**Files:**
- Modify: `sky-take-out/miniapp/pages/my/my.js`
- Modify: `sky-take-out/miniapp/pages/my/my.wxml`
- Modify: `sky-take-out/miniapp/pages/my/my.wxss`

**Interfaces:**
- Consumes: `app.login()`（Task 1）
- Produces: 页面事件 `login`、`logout`；`data.isLogin` 布尔值

- [ ] **Step 1: 重写 `my.js`**

替换原文件内容：

```js
const app = getApp();

Page({
  data: {
    isLogin: false,
    userInfo: null
  },

  onShow() {
    this.refreshLoginState();
  },

  // 刷新登录状态
  refreshLoginState() {
    this.setData({
      isLogin: !!app.globalData.token,
      userInfo: app.globalData.userInfo
    });
  },

  // 登录
  login() {
    wx.showLoading({ title: '登录中...' });
    app.login()
      .then(() => {
        wx.hideLoading();
        this.refreshLoginState();
        wx.showToast({ title: '登录成功', icon: 'success' });
      })
      .catch(() => {
        wx.hideLoading();
        wx.showToast({ title: '登录失败，请稍后重试', icon: 'none' });
      });
  },

  // 退出登录
  logout() {
    wx.showModal({
      title: '提示',
      content: '确定退出登录吗？',
      success: (res) => {
        if (res.confirm) {
          wx.removeStorageSync('token');
          app.globalData.token = '';
          app.globalData.userInfo = null;
          this.refreshLoginState();
        }
      }
    });
  },

  goAddress() {
    wx.navigateTo({ url: '/pages/address/address' });
  },

  goOrderList() {
    wx.navigateTo({ url: '/pages/orderList/orderList' });
  }
});
```

- [ ] **Step 2: 修改 `my.wxml` 的 `user-card` 区域**

将 `<view class="user-tip">登录后享受点餐服务</view>` 替换为：

```xml
<view class="user-tip" wx:if="{{!isLogin}}">登录后享受点餐服务</view>
<view class="user-tip" wx:else>已登录</view>
```

并在 `</view>`（user-info 结束标签）之后、`</view>`（user-card 结束标签）之前插入登录/退出按钮：

```xml
<view class="login-btn" wx:if="{{!isLogin}}" bindtap="login">登录</view>
<view class="login-btn logout" wx:else bindtap="logout">退出登录</view>
```

修改后 `user-card` 完整片段：

```xml
<view class="user-card">
  <image class="avatar" src="/images/logo.png" mode="aspectFill" />
  <view class="user-info">
    <view class="user-name">微信用户</view>
    <view class="user-tip" wx:if="{{!isLogin}}">登录后享受点餐服务</view>
    <view class="user-tip" wx:else>已登录</view>
  </view>
  <view class="login-btn" wx:if="{{!isLogin}}" bindtap="login">登录</view>
  <view class="login-btn logout" wx:else bindtap="logout">退出登录</view>
</view>
```

- [ ] **Step 3: 在 `my.wxss` 末尾追加 `.login-btn` 样式**

```css
.login-btn {
  margin-left: auto;
  padding: 12rpx 32rpx;
  background: #fff;
  color: #ffb800;
  font-size: 28rpx;
  border-radius: 32rpx;
}

.login-btn.logout {
  color: #666;
}
```

- [ ] **Step 4: 语法验证**

Run: `node --check sky-take-out/miniapp/pages/my/my.js`
Expected: 无输出（语法正确）

- [ ] **Step 5: 提交**

```bash
git add sky-take-out/miniapp/pages/my/my.js sky-take-out/miniapp/pages/my/my.wxml sky-take-out/miniapp/pages/my/my.wxss
git commit -m "feat(miniapp): 我的页支持登录/退出及登录状态展示"
```

---

### Task 3: 首页复用公共登录方法

**Files:**
- Modify: `sky-take-out/miniapp/pages/index/index.js`

**Interfaces:**
- Consumes: `app.login()`（Task 1）

- [ ] **Step 1: 替换 `checkLogin` 方法**

将：

```js
  checkLogin() {
    if (app.globalData.token) {
      this.init();
      return;
    }
    // 静默登录：wx.login 获取 code → 后端换取 openid + token
    wx.login({
      success: (res) => {
        if (res.code) {
          api.userLogin({ code: res.code })
            .then((data) => {
              app.setToken(data.data.token);
              this.init();
            })
            .catch(() => {});
        }
      }
    });
  },
```

替换为：

```js
  checkLogin() {
    // 静默登录：复用 app.js 公共方法，登录成功后再初始化数据
    app.login()
      .then(() => this.init())
      .catch(() => {});
  },
```

- [ ] **Step 2: 删除未绑定的 `subFromCart` 死代码**

删除整个方法（约 9 行）：

```js
  // 减购
  subFromCart(e) {
    const dish = e.currentTarget.dataset.dish;
    const data = dish.type === 2
      ? { setmealId: dish.id, number: 1 }
      : { dishId: dish.id, number: 1 };
    api.subShoppingCart(data)
      .then(() => this.loadCart())
      .catch(() => {});
  },
```

- [ ] **Step 3: 语法验证**

Run: `node --check sky-take-out/miniapp/pages/index/index.js`
Expected: 无输出（语法正确）

- [ ] **Step 4: 确认无残留引用**

Run: `grep -rn "subFromCart\|subShoppingCart" sky-take-out/miniapp/pages/index/`
Expected: 无匹配

- [ ] **Step 5: 提交**

```bash
git add sky-take-out/miniapp/pages/index/index.js
git commit -m "refactor(miniapp): 首页复用公共登录方法并清理死代码"
```

---

### Task 4: 购物车页移除减购/清空

**Files:**
- Modify: `sky-take-out/miniapp/pages/cart/cart.js`
- Modify: `sky-take-out/miniapp/pages/cart/cart.wxml`

- [ ] **Step 1: 删除 `cart.js` 中 `subOne`、`clearCart` 方法**

删除整个方法：

```js
  // 减购
  subOne(e) {
    const item = e.currentTarget.dataset.item;
    const data = item.dishId
      ? { dishId: item.dishId, number: 1 }
      : { setmealId: item.setmealId, number: 1 };
    api.subShoppingCart(data).then(() => this.loadCart()).catch(() => {});
  },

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

- [ ] **Step 2: 修改 `cart.wxml`**

将商品行操作区：

```xml
<view class="item-action">
  <view class="action-btn minus" data-item="{{item}}" bindtap="subOne">−</view>
  <text class="action-num">{{item.number}}</text>
  <view class="action-btn plus" data-item="{{item}}" bindtap="addOne">+</view>
</view>
```

替换为（移除 minus 按钮）：

```xml
<view class="item-action">
  <text class="action-num">{{item.number}}</text>
  <view class="action-btn plus" data-item="{{item}}" bindtap="addOne">+</view>
</view>
```

将底部栏：

```xml
<view class="bottom-bar safe-bottom">
  <view class="clear-btn" bindtap="clearCart">清空</view>
  <view class="total"><text class="rmb">￥</text>{{total}}</view>
  <view class="submit-btn {{cartList.length > 0 ? '' : 'disabled'}}" bindtap="goOrder">去结算</view>
</view>
```

替换为（移除清空按钮）：

```xml
<view class="bottom-bar safe-bottom">
  <view class="total"><text class="rmb">￥</text>{{total}}</view>
  <view class="submit-btn {{cartList.length > 0 ? '' : 'disabled'}}" bindtap="goOrder">去结算</view>
</view>
```

- [ ] **Step 3: 语法验证**

Run: `node --check sky-take-out/miniapp/pages/cart/cart.js`
Expected: 无输出（语法正确）

- [ ] **Step 4: 确认无残留引用**

Run: `grep -rn "subOne\|clearCart\|subShoppingCart\|clearShoppingCart" sky-take-out/miniapp/pages/cart/`
Expected: 无匹配（`api/index.js` 中的定义保留，不在本目录）

- [ ] **Step 5: 提交**

```bash
git add sky-take-out/miniapp/pages/cart/cart.js sky-take-out/miniapp/pages/cart/cart.wxml
git commit -m "refactor(miniapp): 购物车移除减购/清空入口（后端无对应接口）"
```

---

### Task 5: 重启后端使 list 修复生效（需用户确认）

**Files:** 无代码改动。

**背景:** 后端 `GET /user/shoppingCart/list` 已修复（返回真实列表），但 8080 端口当前运行的是修复前的旧进程（PID 37400）。

- [ ] **Step 1: 与用户确认后杀掉旧进程**

```bash
taskkill //PID 37400 //F
```

- [ ] **Step 2: 重启 sky-server**

```bash
cd sky-take-out && mvn -pl sky-server -am spring-boot:run
```

（以后台方式运行，确认端口 8080 恢复监听。）

- [ ] **Step 3: 回归验证购物车接口**

```bash
# 未带 token 应 401；list 应返回 JSON 而非空数组逻辑错误
curl -s -X GET "http://localhost:8080/user/shoppingCart/list" -w "HTTP: %{http_code}\n"
```

Expected: 无 token 返回 401；带有效 token 返回 `{"code":1,...,"data":[...]}`（有数据时非空）。

---

## 验证方式（用户在微信开发者工具执行）

1. 微信开发者工具导入 `miniapp/` 目录（确保 `project.config.json` 的 appid 与后端微信配置一致）。
2. **首页**：打开自动静默登录（无报错），正常加载店铺状态、分类、菜品。
3. **加购**：点击菜品 **+**，底部购物车栏数量/金额随之变化。
4. **购物车页**：点击底部购物车栏进入，商品正常展示，每行只有 **+** 无 **−**，底部无"清空"按钮。
5. **我的页**：
   - 静默登录后应显示"已登录" + 可点"退出登录"。
   - 点"退出登录"确认后显示"登录后享受点餐服务" + "登录"按钮。
   - 点"登录"重新登录，回到"已登录"。

## 自审记录

- 规格覆盖：登录（Task 1-3）、购物车隐藏减购清空（Task 4）、后端零改动（约束）、验证（Task 5 + 验证节）——全覆盖。
- 占位符：无 TBD/TODO；每步含完整代码。
- 类型一致：`app.login()` 在 Task 1 定义，Task 2/3 以 Promise 方式消费，签名一致。
