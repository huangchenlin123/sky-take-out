# 下单功能修复与小程序完善 —— 设计文档

日期：2026-08-11

## 背景与目标

用户编写的后端"用户下单"功能（`OrderController` / `OrderServiceImpl` / `OrderMapper.xml`）经功能测试确认存在 6 个阻断性 bug，应用无法启动、下单不可用。小程序已有下单确认页（`pages/order/order`），但金额逻辑与后端存在不一致。本次目标：**修复后端 submit 下单功能 + 完善小程序下单流程，并验证可用性**。

范围：聚焦下单提交功能。订单列表/详情/取消/支付等后端接口未实现，不在本次范围（`orderList`/`orderDetail`/`pay` 页保持现状）。

## 后端问题清单（已通过测试确认）

1. `OrderServiceImpl` 缺 `@Service` → 应用启动失败（`NoSuchBeanDefinitionException`）
2. `OrderController.submit` 参数缺 `@RequestBody` → JSON 请求体无法绑定
3. `OrderMapper.xml` insert SQL：`pay_time` 列不存在（ERROR 1054）、`order_time` 重复（ERROR 1110）
4. `BeanUtils.copyProperties` 复制 `Integer null → int` NPE（`packAmount`/`tablewareNumber`）
5. 订单金额 `amount` 未由后端计算，依赖前端传值（数据库 `amount` NOT NULL）
6. `submitOrder` 无 `@Transactional`

## 后端修复方案

### 1. `sky-server/.../service/impl/OrderServiceImpl.java`
- 类加 `@Service` 注解
- `submitOrder` 加 `@Transactional`
- **后端计算金额**：在 `copyProperties` 后、insert 前，根据 `shoppingCartList` 计算 `sum(amount × number)` 并 `orders.setAmount(total)`，覆盖 DTO 传入值（防篡改）
- **消除 NPE**：`copyProperties` 前，若 `ordersSubmitDTO.getPackAmount()==null` 设 0、`getTablewareNumber()==null` 设 0
- **地址拼接**：`orders.setAddress(addressBook.getProvinceName() + getCityName() + getDistrictName() + getDetail())`
- **订单号唯一**：`String.valueOf(System.currentTimeMillis())` 追加随机后缀（如 4 位随机数）

### 2. `sky-server/.../controller/user/OrderController.java`
- `submit(@RequestBody OrdersSubmitDTO ordersSubmitDTO)`

### 3. `sky-server/src/main/resources/mapper/OrderMapper.xml`
- insert SQL 移除重复的 `order_time` 列和 `pay_time` 列，与 orders 表结构对齐

## 小程序完善方案

### 1. `miniapp/pages/order/order.js`
- `submit` 请求体对齐后端：`{ addressBookId, payMethod, remark, tablewareStatus }`，**不再传 `amount`**（金额由后端计算，防篡改）
- `total` 保持菜品合计展示（与后端订单金额一致）

### 2. `miniapp/pages/order/order.wxml`
- 处理"配送费 ￥6"行：订单金额策略为**菜品合计**（与后端一致），将该行移除或改为"免配送费"，避免误导

### 3. 不动
- `pages/cart`、`pages/pay`、`pages/paySuccess`、`pages/orderList`、`pages/orderDetail`
- `api/index.js`（`submitOrder` 封装已存在且路径正确）

## 测试方案

### 1. 后端接口测试
- 编译 → 启动 8081
- 准备数据：地址簿（user_id=1）+ 购物车（王老吉 ×2 = 12.00）
- `POST /user/order/submit`：
  - 正常下单 → 验证响应 `orderAmount=12.0`、orders/order_detail 落库、购物车清空
  - 无地址（addressBookId=9999）→ `code=0 用户地址为空`
  - 无购物车 → `code=0 购物车数据为空`
- 验证数据库：orders 记录（status=1 待付款、pay_status=0、amount=12.00）、order_detail 记录、购物车清空

### 2. 小程序 Node 联调测试
- 复用地址簿测试模式：Node mock `wx`/`getApp`，真实转发到后端 8081
- 驱动 `pages/order/order.js` 的 `submit` 逻辑（mock `Page()` 捕获配置）：
  - 验证提交参数不含 `amount`、包含 `addressBookId/payMethod/tablewareStatus`
  - 验证下单成功后的跳转逻辑
- 驱动 `api/index.js` 的 `submitOrder` 真实请求后端，验证响应

## 成功标准

- 后端修复后：编译通过、应用启动成功、下单接口 3 个场景（正常/无地址/无购物车）全部正确
- 金额由后端计算且正确（2×6.00=12.00），订单/明细落库，购物车清空
- 小程序 `order` 页 `submit` 参数与后端对齐，Node 联调验证提交逻辑可用
- 用户原始代码在本次工作中被正确修复（非临时补丁）
