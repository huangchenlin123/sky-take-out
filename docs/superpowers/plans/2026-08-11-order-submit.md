# 下单功能修复与小程序完善实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 修复后端 `submitOrder` 的 6 个阻断性 bug，并完善小程序下单确认页，使"购物车→下单→提交→支付降级→成功"全流程可用且经测试验证。

**Architecture:** 后端 Spring Boot（sky-server）修复 `OrderServiceImpl`/`OrderController`/`OrderMapper.xml`；小程序原生（miniapp）完善 `pages/order` 页并新建 Node mock `wx` 联调测试脚本（复用地址簿测试模式）验证前后端对接。

**Tech Stack:** Spring Boot + MyBatis（后端）、微信小程序原生 WXML/JS、Node.js（仅测试脚本）。

## Global Constraints

- 后端 `sky-server` 运行在 **8081**（避开用户 8080 IDEA 实例）。测试 token：`eyJhbGciOiJIUzI1NiJ9.eyJ1c2VySWQiOjEsImV4cCI6OTk5OTk5OTk5OX0.SZ1H_0AnAFKPUlEYWEjdwda9QyK254cYu7FkiHzAvK8`（userId=1，secret=`huang`）。
- 订单金额策略：**金额=菜品合计**，由后端计算 `sum(cart.amount × cart.number)`，**前端不传 `amount`**（防篡改）。
- 只修改 5 个文件：`OrderServiceImpl.java`、`OrderController.java`、`OrderMapper.xml`、`miniapp/pages/order/order.js`、`miniapp/pages/order/order.wxml`；新建测试脚本 `miniapp/test/run-order-test.js`。**不改其他文件**（购物车/地址簿/Order 占位文件不动）。
- `miniapp/test/` 受 `**/test/` gitignore 影响，`git add` 需 `-f`。
- 数据库 `orders`/`order_detail`/`address_book`/`shopping_cart` 表已存在；`orders` 表**无 `pay_time` 列**。
- 注意：`OrderMapper.xml` 工作区为订单版（12 行），index/HEAD 为误暂存的 DishMapper 版（58 行）——修复后 `git add` 提交订单版即可覆盖。

---

### Task 1: 修复后端下单功能（3 文件）

**Files:**
- Modify: `sky-take-out/sky-server/src/main/java/com/sky/service/impl/OrderServiceImpl.java`
- Modify: `sky-take-out/sky-server/src/main/java/com/sky/controller/user/OrderController.java`
- Modify: `sky-take-out/sky-server/src/main/resources/mapper/OrderMapper.xml`

**Interfaces:**
- Consumes: 无（修复用户现有代码）
- Produces: `OrderService.submitOrder(OrdersSubmitDTO)` 正确工作；`POST /user/order/submit` 接收 JSON body；`orderMapper.insert` SQL 正确。供 Task 2 测试。

- [ ] **Step 1: 修改 `OrderServiceImpl.java`**

将整个文件替换为（完整代码，含全部修复）：

```java
package com.sky.service.impl;

import com.sky.constant.MessageConstant;
import com.sky.context.BaseContext;
import com.sky.dto.OrdersSubmitDTO;
import com.sky.entity.AddressBook;
import com.sky.entity.OrderDetail;
import com.sky.entity.Orders;
import com.sky.entity.ShoppingCart;
import com.sky.exception.AddressBookBusinessException;
import com.sky.exception.ShoppingCartBusinessException;
import com.sky.mapper.AddressBookMapper;
import com.sky.mapper.OrderMapper;
import com.sky.mapper.OrderDetailMapper;
import com.sky.mapper.ShoppingCartMapper;
import com.sky.service.OrderService;
import com.sky.vo.OrderSubmitVO;
import org.springframework.beans.BeanUtils;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ThreadLocalRandom;

@Service
public class OrderServiceImpl implements OrderService {

    @Autowired
    private OrderMapper orderMapper;
    @Autowired
    private OrderDetailMapper orderDetailMapper;
    @Autowired
    private AddressBookMapper addressBookMapper;
    @Autowired
    private ShoppingCartMapper shoppingCartMapper;

    @Override
    @Transactional
    public OrderSubmitVO submitOrder(OrdersSubmitDTO ordersSubmitDTO) {

        AddressBook addressBook = addressBookMapper.getById(ordersSubmitDTO.getAddressBookId());
        if (addressBook == null){
            throw new AddressBookBusinessException(MessageConstant.ADDRESS_BOOK_IS_NULL);
        }

        Long userId = BaseContext.getCurrentId();
        ShoppingCart shoppingCart = new ShoppingCart();
        shoppingCart.setUserId(userId);
        List<ShoppingCart> shoppingCartList = shoppingCartMapper.list(shoppingCart);

        if (shoppingCartList == null || shoppingCartList.size() == 0){
            throw new ShoppingCartBusinessException(MessageConstant.SHOPPING_CART_IS_NULL);
        }

        // 补齐 int 字段默认值，避免 BeanUtils 将 null 解包到 int 触发 NPE
        if (ordersSubmitDTO.getPackAmount() == null) ordersSubmitDTO.setPackAmount(0);
        if (ordersSubmitDTO.getTablewareNumber() == null) ordersSubmitDTO.setTablewareNumber(0);

        Orders orders = new Orders();
        BeanUtils.copyProperties(ordersSubmitDTO, orders);
        orders.setOrderTime(LocalDateTime.now());
        orders.setPayStatus(Orders.UN_PAID);
        orders.setStatus(Orders.PENDING_PAYMENT);
        orders.setNumber(String.valueOf(System.currentTimeMillis()) + ThreadLocalRandom.current().nextInt(1000, 9999));
        orders.setPhone(addressBook.getPhone());
        orders.setConsignee(addressBook.getConsignee());
        orders.setUserId(userId);
        orders.setAddress(addressBook.getProvinceName() + addressBook.getCityName() + addressBook.getDistrictName() + addressBook.getDetail());

        // 后端计算订单总金额（覆盖前端传值，防篡改）
        BigDecimal totalAmount = shoppingCartList.stream()
                .map(c -> c.getAmount().multiply(BigDecimal.valueOf(c.getNumber())))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        orders.setAmount(totalAmount);

        orderMapper.insert(orders);

        ArrayList<OrderDetail> orderDetailList = new ArrayList<>();
        for (ShoppingCart cart : shoppingCartList) {
            OrderDetail orderDetail = new OrderDetail();
            BeanUtils.copyProperties(cart, orderDetail);
            orderDetail.setOrderId(orders.getId());
            orderDetailList.add(orderDetail);
        }
        orderDetailMapper.insertBatch(orderDetailList);

        shoppingCartMapper.deleteByUserId(userId);

        OrderSubmitVO orderSubmitVO = OrderSubmitVO.builder()
                .id(orders.getId())
                .orderNumber(orders.getNumber())
                .orderAmount(orders.getAmount())
                .orderTime(orders.getOrderTime())
                .build();
        return orderSubmitVO;
    }
}
```

- [ ] **Step 2: 修改 `OrderController.java`**

在 import 区 `import org.springframework.web.bind.annotation.PostMapping;` 之后加一行 `import org.springframework.web.bind.annotation.RequestBody;`，并将方法签名改为：

```java
    public Result<OrderSubmitVO> submit(@RequestBody OrdersSubmitDTO ordersSubmitDTO){
```

- [ ] **Step 3: 修改 `OrderMapper.xml`**

将 `<insert>` 块替换为（移除重复 `order_time` 列与不存在的 `pay_time` 列）：

```xml
    <insert id="insert" useGeneratedKeys="true" keyProperty="id">
        insert into orders (number,status,user_id,address_book_id,order_time,checkout_time,pay_method,pay_status,amount,remark,phone,address,consignee,estimated_delivery_time,delivery_status,pack_amount,tableware_number,tableware_status)
        values (#{number},#{status},#{userId},#{addressBookId},#{orderTime},#{checkoutTime},#{payMethod},#{payStatus},#{amount},#{remark},#{phone},#{address},#{consignee},#{estimatedDeliveryTime},#{deliveryStatus},#{packAmount},#{tablewareNumber},#{tablewareStatus})
    </insert>
```

- [ ] **Step 4: 编译验证**

```bash
cd "F:/java/github/cangqiong/a/sky-take-out/sky-take-out" && mvn compile
```

预期：`BUILD SUCCESS`，无编译错误。

- [ ] **Step 5: 提交**

```bash
git add sky-take-out/sky-server/src/main/java/com/sky/service/impl/OrderServiceImpl.java sky-take-out/sky-server/src/main/java/com/sky/controller/user/OrderController.java sky-take-out/sky-server/src/main/resources/mapper/OrderMapper.xml
git commit -m "fix(order): 修复下单功能——加@Service/@RequestBody/事务，后端计算金额，修SQL，补int默认值"
```

注意：`git add` 后 `git status` 应显示 OrderMapper.xml 从"工作区订单版"正确暂存（非 DishMapper 版）。

---

### Task 2: 后端接口测试（启动 + 3 场景）

**Files:**
- 无代码修改（验证）

**Interfaces:**
- Consumes: Task 1 修复的后端
- Produces: 后端下单接口可用性证据

- [ ] **Step 1: 启动后端 8081**

```bash
cd "F:/java/github/cangqiong/a/sky-take-out/sky-take-out/sky-server" && mvn spring-boot:run -Dspring-boot.run.arguments="--server.port=8081" > /tmp/sky-order-run.log 2>&1 &
```

轮询日志直到出现 `Started SkyApplication`（约 15s）。

- [ ] **Step 2: 准备测试数据**

```bash
mysql --default-character-set=utf8mb4 -uroot -p123456 sky_take_out << 'EOF'
DELETE FROM orders; DELETE FROM order_detail; DELETE FROM shopping_cart WHERE user_id=1; DELETE FROM address_book WHERE user_id=1;
INSERT INTO address_book (user_id, consignee, phone, sex, province_name, city_name, district_name, detail, label, is_default) VALUES (1, '张三', '13800138000', '男', '北京市', '北京市', '朝阳区', '望京SOHO T1', '公司', 1);
INSERT INTO shopping_cart (name, user_id, dish_id, number, amount, image, create_time) VALUES ('王老吉', 1, 46, 2, 6.00, 'img', NOW());
EOF
```

- [ ] **Step 3: 测试正常下单**

```bash
curl -s -X POST "http://127.0.0.1:8081/user/order/submit" -H "Content-Type: application/json" -H "authentication: <TOKEN>" -d '{"addressBookId":1,"payMethod":1,"remark":"测试","tablewareStatus":1}'
```

预期：`{"code":1,"msg":null,"data":{"id":N,"orderNumber":"...","orderAmount":12.0,"orderTime":"..."}}`

- [ ] **Step 4: 验证数据库**

```bash
mysql --default-character-set=utf8mb4 -uroot -p123456 sky_take_out -e "SELECT id,number,status,pay_status,amount,consignee,phone,address FROM orders; SELECT order_id,dish_id,name,number,amount FROM order_detail; SELECT COUNT(*) AS cart FROM shopping_cart WHERE user_id=1;"
```

预期：orders 1 条（status=1 待付款、pay_status=0、amount=12.00、address 含省市区）、order_detail 1 条（王老吉×2×6.00）、cart=0。

- [ ] **Step 5: 测试异常场景**

```bash
# 无地址
curl -s -X POST "http://127.0.0.1:8081/user/order/submit" -H "Content-Type: application/json" -H "authentication: <TOKEN>" -d '{"addressBookId":9999}'
# 无购物车（先清购物车再测）
mysql -uroot -p123456 sky_take_out -e "DELETE FROM shopping_cart WHERE user_id=1;"
curl -s -X POST "http://127.0.0.1:8081/user/order/submit" -H "Content-Type: application/json" -H "authentication: <TOKEN>" -d '{"addressBookId":1}'
```

预期：分别返回 `{"code":0,"msg":"用户地址为空，不能下单"}` 和 `{"code":0,"msg":"购物车数据为空，不能下单"}`。

- [ ] **Step 6: 清理测试数据**

```bash
mysql -uroot -p123456 sky_take_out -e "DELETE FROM orders; DELETE FROM order_detail; DELETE FROM shopping_cart WHERE user_id=1; DELETE FROM address_book WHERE user_id=1;"
```

- [ ] **Step 7: 停止后端 8081**

```bash
netstat -ano | grep ':8081' | grep LISTENING | head -1 | awk '{print $NF}'  # 取 PID
taskkill //PID <PID> //F
```

---

### Task 3: 完善小程序下单确认页（order 页）

**Files:**
- Modify: `sky-take-out/miniapp/pages/order/order.js`
- Modify: `sky-take-out/miniapp/pages/order/order.wxml`

**Interfaces:**
- Consumes: Task 1 后端 `submitOrder`（金额由后端计算）
- Produces: `order.js` 的 `submit` 请求体 `{addressBookId, payMethod, remark, tablewareStatus}`（不含 `amount`），供 Task 4 测试断言。

- [ ] **Step 1: 修改 `order.js` 的 `submit` 请求体**

将 `pages/order/order.js` 中：

```js
    const order = {
      addressBookId: this.data.address.id,
      payMethod: 1,
      amount: Number(this.data.total),
      remark: ''
    };
```

替换为：

```js
    const order = {
      addressBookId: this.data.address.id,
      payMethod: 1,
      remark: '',
      tablewareStatus: 1
    };
```

（其余逻辑不变：`total` 仍为菜品合计展示。）

- [ ] **Step 2: 修改 `order.wxml` 处理配送费行**

将 `pages/order/order.wxml` 中：

```xml
    <view class="remark-row">
      <text class="label">配送费</text>
      <text class="value">￥{{deliveryFee}}</text>
    </view>
```

替换为：

```xml
    <view class="remark-row">
      <text class="label">配送费</text>
      <text class="value">免配送费</text>
    </view>
```

- [ ] **Step 3: 提交**

```bash
git add sky-take-out/miniapp/pages/order/order.js sky-take-out/miniapp/pages/order/order.wxml
git commit -m "feat(order): 下单页金额由后端计算，提交参数对齐后端，配送费改为免配送费"
```

---

### Task 4: 小程序 Node 联调测试（验证可用性）

**Files:**
- Create: `sky-take-out/miniapp/test/run-order-test.js`

**Interfaces:**
- Consumes: Task 1 后端 + Task 3 的 order.js
- Produces: 前端提交逻辑可用性证据（提交参数正确、下单成功、购物车清空）

- [ ] **Step 1: 启动后端 8081**

同 Task 2 Step 1。

- [ ] **Step 2: 创建测试脚本**

写文件 `sky-take-out/miniapp/test/run-order-test.js`：

```js
// 下单功能联调测试：mock wx/getApp，驱动 api.submitOrder 与 order.js 提交逻辑
// 运行前：后端 sky-server 启动于 127.0.0.1:8081
const http = require('http');

const TOKEN = 'eyJhbGciOiJIUzI1NiJ9.eyJ1c2VySWQiOjEsImV4cCI6OTk5OTk5OTk5OX0.SZ1H_0AnAFKPUlEYWEjdwda9QyK254cYu7FkiHzAvK8';
const BASE = 'http://127.0.0.1:8081';

let PASS = 0, FAIL = 0;
function assert(name, cond, extra) {
  if (cond) { PASS++; console.log('  PASS  ' + name); }
  else { FAIL++; console.log('  FAIL  ' + name + (extra ? '  -> ' + extra : '')); }
}

const requestLog = [];
global.wx = {
  request(opts) {
    const u = new URL(opts.url);
    let path = u.pathname + (u.search || '');
    let body = null;
    if (opts.data && Object.keys(opts.data).length) {
      if (opts.method === 'GET' || opts.method === 'DELETE') {
        const qs = Object.entries(opts.data).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
        path = u.pathname + (u.search ? u.search + '&' + qs : '?' + qs);
      } else {
        body = JSON.stringify(opts.data);
      }
    }
    requestLog.push({ method: opts.method || 'GET', path, body, data: opts.data });
    const req = http.request({
      host: '127.0.0.1', port: 8081, path, method: opts.method || 'GET',
      headers: { 'Content-Type': 'application/json', 'authentication': (opts.header && opts.header.authentication) || '' }
    }, (res) => {
      let raw = '';
      res.on('data', (c) => { raw += c; });
      res.on('end', () => {
        let data = {};
        try { data = JSON.parse(raw || '{}'); } catch (e) { opts.fail && opts.fail({ errMsg: 'non-json' }); return; }
        opts.success({ statusCode: res.statusCode, data });
      });
    });
    req.on('error', () => opts.fail && opts.fail({ errMsg: 'network error' }));
    if (body) req.write(body);
    req.end();
  },
  showToast() {}, navigateBack() {}, redirectTo() {}, reLaunch() {},
  removeStorageSync() {}, getStorageSync() { return TOKEN; }, setStorageSync() {}
};
global.getApp = () => ({ globalData: { baseUrl: BASE, token: TOKEN } });

const api = require('../api/index');

let pageCfg = null;
global.Page = (cfg) => { pageCfg = cfg; };
function makePage(cfg) {
  const p = Object.assign({}, cfg, {
    data: JSON.parse(JSON.stringify(cfg.data)),
    setData(u) { Object.keys(u).forEach((k) => {
      const ks = k.split('.'); let o = this.data;
      for (let i = 0; i < ks.length - 1; i++) o = o[ks[i]];
      o[ks[ks.length - 1]] = u[k];
    }); }
  });
  return p;
}

async function main() {
  // 准备数据：地址 + 购物车
  const addrRes = await api.addAddress({ consignee: '张三', phone: '13800138000', provinceName: '北京市', cityName: '北京市', districtName: '朝阳区', detail: '望京SOHO T1' });
  assert('准备: 新增地址', addrRes.code === 1);
  const addCart = await api.addShoppingCart({ dishId: 46, number: 2 });
  assert('准备: 加购王老吉x2', addCart.code === 1);

  // ---- API 层：submitOrder ----
  const list = await api.getShoppingCartList();
  const cart = (list.data || [])[0];
  const addrList = await api.getAddressList();
  const addr = (addrList.data || [])[0];
  requestLog.length = 0;
  const sub = await api.submitOrder({ addressBookId: addr.id, payMethod: 1, remark: '测试', tablewareStatus: 1 });
  assert('A1 submitOrder 成功 code=1', sub.code === 1);
  assert('A2 返回金额=12.0', sub.data && Number(sub.data.orderAmount) === 12.0);
  assert('A3 订单号非空', sub.data && !!sub.data.orderNumber);
  const cartAfter = await api.getShoppingCartList();
  assert('A4 下单后购物车清空', (cartAfter.data || []).length === 0);

  // ---- order.js 页面逻辑 ----
  delete require.cache[require.resolve('../pages/order/order.js')];
  requestLog.length = 0;
  require('../pages/order/order.js');
  const orderPage = makePage(pageCfg);
  orderPage.setData({ address: addr, cartList: [cart], total: '12.00', submitDisabled: false });
  orderPage.submit();
  await new Promise((r) => setTimeout(r, 500));
  const subCall = requestLog.find((c) => c.method === 'POST' && c.path === '/user/order/submit');
  assert('B1 order.submit 调用 submitOrder', !!subCall);
  const bodyObj = subCall && subCall.data;
  assert('B2 请求体含 addressBookId', bodyObj && bodyObj.addressBookId === addr.id);
  assert('B3 请求体含 tablewareStatus', bodyObj && bodyObj.tablewareStatus === 1);
  assert('B4 请求体不含 amount（防篡改）', bodyObj && !('amount' in bodyObj));

  // 清理测试数据
  const l = await api.getAddressList();
  for (const a of (l.data || [])) { try { await api.deleteAddress(a.id); } catch (e) {} }

  console.log(`\n===== 结果: ${PASS} 通过, ${FAIL} 失败 =====`);
  process.exit(FAIL > 0 ? 1 : 0);
}
main().catch((e) => { console.error('脚本异常:', e); process.exit(2); });
```

- [ ] **Step 3: 运行测试脚本**

```bash
cd "F:/java/github/cangqiong/a/sky-take-out" && node sky-take-out/miniapp/test/run-order-test.js
```

预期：A1-A4、B1-B4 全部 PASS，`===== 结果: 8 通过, 0 失败 =====`，退出码 0。若 A 组失败，检查后端是否启动/数据残留；若 B 组失败，检查 order.js 是否已按 Task 3 修改。

- [ ] **Step 4: 提交测试脚本**

```bash
git add -f sky-take-out/miniapp/test/run-order-test.js
git commit -m "test: 下单功能 Node 联调测试脚本"
```

- [ ] **Step 5: 清理并停止后端**

```bash
mysql -uroot -p123456 sky_take_out -e "DELETE FROM orders; DELETE FROM order_detail; DELETE FROM shopping_cart WHERE user_id=1; DELETE FROM address_book WHERE user_id=1;"
netstat -ano | grep ':8081' | grep LISTENING | head -1 | awk '{print $NF}' | xargs -r taskkill //PID //F
```

---

### Task 5: 全量回归与收尾

**Files:**
- 无（验证）

**Interfaces:**
- Consumes: Task 1-4 全部产物

- [ ] **Step 1: 确认后端可启动、下单 3 场景回归**

重复 Task 2 全部步骤（启动→3 场景→数据库验证→清理→停止），确认稳定通过。

- [ ] **Step 2: 复跑 Node 联调测试 2 次确认稳定**

重复 Task 4 启动后端 + 运行脚本 2 次，均 `0 失败`。

- [ ] **Step 3: 静态核对前后端字段一致**

逐条核对：
- [ ] `order.js` 提交参数 `addressBookId/payMethod/remark/tablewareStatus` 与 `OrdersSubmitDTO` 字段匹配
- [ ] 后端金额 `sum(cart.amount × number)` 与前端 `total`（菜品合计）一致
- [ ] `OrderMapper.xml` insert 列与 orders 表结构一致（无 pay_time、无重复列）

- [ ] **Step 4: 提交最终改动并汇报**

```bash
git add -A sky-take-out/miniapp/test
git commit -m "chore: 下单测试脚本更新" 2>/dev/null || true
```

汇总：修复项、测试 PASS/FAIL、后端 3 场景结果、需用户在微信开发者工具人工确认项。
