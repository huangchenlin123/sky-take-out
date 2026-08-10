# 小程序地址簿模块完善实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 修复并完善小程序 `miniapp/` 的地址簿页面（`pages/address` + `pages/addressEdit`）与 API 封装，使其与后端 7 个地址簿接口完全对齐，并通过 Node mock `wx` 环境的真实联调测试。

**Architecture:** 前端小程序（原生微信小程序，`api/index.js` + `utils/request.js` 封装）对接后端 sky-server（Spring Boot，8081 检测端口）。测试用 Node 脚本 mock 全局 `wx`/`getApp`，真实转发 HTTP 到后端，驱动 `api/index.js` 及 `addressEdit.js` 页面逻辑并断言。

**Tech Stack:** 微信小程序原生（WXML/WXSS/JS）、Node.js（仅测试脚本）、Sky 后端（Spring Boot + MyBatis）。

## Global Constraints

- 后端 `sky-server` 运行在 **8081** 端口（避免与用户 8080 的 IDEA 实例冲突），测试 token：`eyJhbGciOiJIUzI1NiJ9.eyJ1c2VySWQiOjEsImV4cCI6OTk5OTk5OTk5OX0.SZ1H_0AnAFKPUlEYWEjdwda9QyK254cYu7FkiHzAvK8`（userId=1，secret=`huang`）。
- **不改动后端任何代码**，不改 `pages/address` 的 wxml/wxss、`pages/my` 入口。
- 微信 `wx.request` 对 **DELETE 的 `data` 会作为请求体**而非 query 参数；后端 `deleteById(Long id)` 从 query 取参，故删除参数必须**显式拼接进 URL**。
- 保持现有 UI 风格（卡片式、黄色主题 `#ffd04b`）。
- 测试脚本放置于 `miniapp/test/`（不在 `app.json` pages 中注册，不影响小程序构建）。

---

### Task 1: 编写 Node 联调 + 页面逻辑测试脚本（先见红）

**Files:**
- Create: `miniapp/test/run-addressbook-test.js`

**Interfaces:**
- Consumes: 无（本任务仅建测试资产，测试当前未修复代码）
- Produces: `run-addressbook-test.js`，可独立执行，断言失败时以非零退出码结束；内部 mock `wx` 并记录 `wx.request` 调用日志（供后续任务断言 payload）。

**步骤：**

- [ ] **Step 1: 创建测试目录并编写脚本**

```bash
mkdir -p miniapp/test
```

写文件 `miniapp/test/run-addressbook-test.js`：

```js
// 地址簿小程序 API/页面逻辑联调测试
// 运行前：后端 sky-server 已启动于 127.0.0.1:8081
// 用法：node run-addressbook-test.js
const http = require('http');

const TOKEN = 'eyJhbGciOiJIUzI1NiJ9.eyJ1c2VySWQiOjEsImV4cCI6OTk5OTk5OTk5OX0.SZ1H_0AnAFKPUlEYWEjdwda9QyK254cYu7FkiHzAvK8';
const BASE = 'http://127.0.0.1:8081';

let PASS = 0, FAIL = 0;
function assert(name, cond, extra) {
  if (cond) { PASS++; console.log('  PASS  ' + name); }
  else { FAIL++; console.log('  FAIL  ' + name + (extra ? '  -> ' + extra : '')); }
}

// ---- mock 全局 wx / getApp ----
const requestLog = []; // 记录所有 wx.request 调用
global.wx = {
  request(opts) {
    const u = new URL(opts.url);
    let path = u.pathname;
    let body = null;
    if (opts.data && Object.keys(opts.data).length) {
      if (opts.method === 'GET' || opts.method === 'DELETE') {
        const qs = Object.entries(opts.data).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
        path = u.pathname + '?' + qs;
      } else {
        body = JSON.stringify(opts.data);
      }
    }
    requestLog.push({ method: opts.method || 'GET', path, body, data: opts.data });
    const req = http.request({
      host: '127.0.0.1', port: 8081, path, method: opts.method || 'GET',
      headers: { 'Content-Type': 'application/json', 'authentication': opts.header.authentication }
    }, (res) => {
      let raw = '';
      res.on('data', (c) => { raw += c; });
      res.on('end', () => {
        const data = JSON.parse(raw || '{}');
        opts.success({ statusCode: res.statusCode, data });
      });
    });
    req.on('error', () => opts.fail && opts.fail({ errMsg: 'network error' }));
    if (body) req.write(body);
    req.end();
  },
  showToast() {}, showModal(o) { o.success && o.success({ confirm: true }); },
  navigateBack() {}, setNavigationBarTitle() {},
  removeStorageSync() {}, getStorageSync() { return TOKEN; }, setStorageSync() {}
};
global.getApp = () => ({ globalData: { baseUrl: BASE, token: TOKEN } });

const api = require('../api/index');

// ---- mock Page 以驱动页面逻辑 ----
let pageCfg = null;
global.Page = (cfg) => { pageCfg = cfg; };
function makePage(cfg) {
  return Object.assign({}, cfg, {
    data: JSON.parse(JSON.stringify(cfg.data)),
    setData(u) { Object.keys(u).forEach((k) => {
      const keys = k.split('.'); let o = this.data;
      for (let i = 0; i < keys.length - 1; i++) o = o[keys[i]];
      o[keys[keys.length - 1]] = u[k];
    }); }
  });
}

async function main() {
  console.log('== A. API 层联调（api/index.js） ==');

  const list1 = await api.getAddressList();
  assert('A1 list 初始为空', (list1.data || []).length === 0);

  const addRes = await api.addAddress({ consignee: '张三', phone: '13800138000', sex: '男', provinceName: '北京市', cityName: '北京市', districtName: '朝阳区', detail: '望京SOHO T1', label: '公司', isDefault: 0 });
  assert('A2 add 带 label 成功', addRes.code === 1);
  const call = requestLog.find((c) => c.method === 'POST' && c.path === '/user/addressBook');
  assert('A3 add 请求体含 label', call && call.body && call.body.indexOf('"label":"公司"') !== -1);

  const list2 = await api.getAddressList();
  const recs = list2.data || [];
  assert('A4 list 返回 1 条', recs.length === 1);
  assert('A5 label 已落库', recs[0] && recs[0].label === '公司');
  const id = recs[0].id;

  const byId = await api.getAddressById(id);
  assert('A6 getById 返回该地址', byId.data && byId.data.id === id);

  const editRes = await api.editAddress({ id, consignee: '张三', phone: '13800138000', sex: '男', detail: '望京SOHO T2', label: '家', isDefault: 1 });
  assert('A7 edit 成功', editRes.code === 1);

  const defRes = await api.setDefaultAddress({ id });
  assert('A8 setDefault 成功', defRes.code === 1);
  const gd = await api.getDefaultAddress();
  assert('A9 getDefault 返回默认地址', gd.data && gd.data.isDefault === 1);

  const delRes = await api.deleteAddress(id);
  assert('A10 delete 成功(code=1)', delRes.code === 1);
  const delCall = requestLog.find((c) => c.method === 'DELETE');
  assert('A11 delete URL 含 query id', delCall && delCall.path === '/user/addressBook?id=' + id);
  const list3 = await api.getAddressList();
  assert('A12 删除后 list 为空', (list3.data || []).length === 0);

  console.log('== B. addressEdit 页面逻辑 ==');
  // 重新加载 addressEdit.js（清缓存以触发 Page 注册）
  delete require.cache[require.resolve('../pages/addressEdit/addressEdit.js')];
  requestLog.length = 0;
  require('../pages/addressEdit/addressEdit.js');
  const editPage = makePage(pageCfg);

  // 新增模式
  editPage.onLoad({});
  editPage.setData({ 'form.label': '公司' });
  editPage.setData({ 'form.consignee': '李四', 'form.phone': '13900139000' });
  editPage.setData({ 'form.provinceName': '上海市', 'form.cityName': '上海市', 'form.districtName': '浦东新区' });
  editPage.setData({ 'form.detail': '世纪大道100号' });
  editPage.save();
  await new Promise((r) => setTimeout(r, 300));
  const addCall2 = requestLog.find((c) => c.method === 'POST' && c.path === '/user/addressBook');
  assert('B1 新增模式调用 addAddress', !!addCall2);
  assert('B2 新增 payload 含 label=公司', addCall2 && addCall2.body && addCall2.body.indexOf('"label":"公司"') !== -1);
  // 新增模式不渲染默认开关（wxml 层面，逻辑标记）
  assert('B3 新增模式 id 为空', editPage.data.id === null);

  const listB = await api.getAddressList();
  const recB = (listB.data || [])[0];
  assert('B4 新增(李四)已落库', recB && recB.consignee === '李四');

  // 编辑模式加载（用刚新增的地址 id）
  delete require.cache[require.resolve('../pages/addressEdit/addressEdit.js')];
  requestLog.length = 0;
  require('../pages/addressEdit/addressEdit.js');
  const editPage2 = makePage(pageCfg);
  editPage2.onLoad({ id: String(recB.id) });
  await new Promise((r) => setTimeout(r, 300));
  const getCall = requestLog.find((c) => c.method === 'GET' && c.path === '/user/addressBook/' + recB.id);
  assert('B5 编辑加载用 getAddressById', !!getCall);
  assert('B6 编辑 form.label 已填充', editPage2.data.form.label === '公司');

  // 清理：删除测试地址
  await api.deleteAddress(recB.id);

  console.log(`\n===== 结果: ${PASS} 通过, ${FAIL} 失败 =====`);
  process.exit(FAIL > 0 ? 1 : 0);
}
main().catch((e) => { console.error('脚本异常:', e); process.exit(2); });
```

- [ ] **Step 2: 启动后端 8081 实例**

```bash
cd sky-server && mvn spring-boot:run -Dspring-boot.run.arguments="--server.port=8081" > /tmp/sky-server-test.log 2>&1 &
```

等待日志出现 `Started SkyApplication`（约 15s）。

- [ ] **Step 3: 运行测试脚本，确认当前代码失败（TDD 红线）**

```bash
node miniapp/test/run-addressbook-test.js
```

预期：`A10 delete 成功(code=1)` 失败（当前 `deleteAddress` 发 `DELETE /user/addressBook/{id}`，后端无匹配路径返回 404，`request.js` reject 导致未捕获异常或断言失败）；`A11`、`B1/B2/B5/B6` 同样因未修复而失败。

- [ ] **Step 4: 提交测试脚本**

```bash
git add miniapp/test/run-addressbook-test.js
git commit -m "test: 小程序地址簿联调测试脚本（当前应失败）"
```

---

### Task 2: 修复 `api/index.js` 的删除 URL 并新增 `getAddressById`

**Files:**
- Modify: `miniapp/api/index.js`（地址簿段落）

**Interfaces:**
- Consumes: Task 1 的测试脚本（断言 A10/A11/A5 依赖本任务）
- Produces: `deleteAddress(id)` 发 `DELETE /user/addressBook?id=<id>`；`getAddressById(id)` 发 `GET /user/addressBook/<id>`，供 addressEdit 编辑加载使用。

- [ ] **Step 1: 修改 `deleteAddress` 并新增 `getAddressById`**

将 `api/index.js` 中地址簿段落：

```js
  // ---------- 地址簿（需后端实现） ----------
  getAddressList: () => request({ url: '/user/addressBook/list' }),
  addAddress: (data) => request({ url: '/user/addressBook', method: 'POST', data }),
  editAddress: (data) => request({ url: '/user/addressBook', method: 'PUT', data }),
  deleteAddress: (id) => request({ url: `/user/addressBook/${id}`, method: 'DELETE' }),
  getDefaultAddress: () => request({ url: '/user/addressBook/default' }),
  setDefaultAddress: (data) => request({ url: '/user/addressBook/default', method: 'PUT', data }),
```

替换为：

```js
  // ---------- 地址簿 ----------
  getAddressList: () => request({ url: '/user/addressBook/list' }),
  addAddress: (data) => request({ url: '/user/addressBook', method: 'POST', data }),
  editAddress: (data) => request({ url: '/user/addressBook', method: 'PUT', data }),
  getAddressById: (id) => request({ url: '/user/addressBook/' + id }),
  // 后端 @DeleteMapping 从 query 取 id，而 wx.request 对 DELETE 的 data 作为请求体，故显式拼接 URL
  deleteAddress: (id) => request({ url: '/user/addressBook?id=' + id, method: 'DELETE' }),
  getDefaultAddress: () => request({ url: '/user/addressBook/default' }),
  setDefaultAddress: (data) => request({ url: '/user/addressBook/default', method: 'PUT', data }),
```

- [ ] **Step 2: 重跑测试脚本，验证 API 层修复**

```bash
node miniapp/test/run-addressbook-test.js
```

预期：`A10`、`A11`、`A12` 通过；`A5`（label 落库）通过（后端 insert 已支持 label）；B 组（页面逻辑）仍可能失败。

- [ ] **Step 3: 提交**

```bash
git add miniapp/api/index.js
git commit -m "fix(api): 修复 deleteAddress URL 与后端匹配，新增 getAddressById"
```

---

### Task 3: 完善 `addressEdit` 页面（label 字段 + getById 加载 + 默认开关逻辑）

**Files:**
- Modify: `miniapp/pages/addressEdit/addressEdit.js`
- Modify: `miniapp/pages/addressEdit/addressEdit.wxml`

**Interfaces:**
- Consumes: Task 2 的 `api.getAddressById(id)`
- Produces: `form.label`（编辑/新增均支持）；新增模式（`id` 为空）不渲染"设为默认"开关；编辑加载走 `getAddressById`。

- [ ] **Step 1: 修改 `addressEdit.js`**

将 `data.form` 增加 `label: ''`：

```js
    form: {
      consignee: '',
      phone: '',
      provinceName: '',
      cityName: '',
      districtName: '',
      detail: '',
      label: '',
      isDefault: 0
    }
```

将 `loadAddress` 由列表遍历改为 `getAddressById`，并填充 `label`：

```js
  loadAddress(id) {
    api.getAddressById(id).then((res) => {
      const item = res.data;
      if (item) {
        this.setData({
          form: {
            consignee: item.consignee || '',
            phone: item.phone || '',
            provinceName: item.provinceName || '',
            cityName: item.cityName || '',
            districtName: item.districtName || '',
            detail: item.detail || '',
            label: item.label || '',
            isDefault: item.isDefault || 0
          }
        });
      }
    }).catch(() => {});
  },
```

（其余 `onInput`/`onRegionChange`/`onDefaultChange`/`save` 不变：`onInput` 用 `data-field` 已支持 `label`；`save` 的 `payload = { ...f }` 已自动携带 `label`。）

- [ ] **Step 2: 修改 `addressEdit.wxml`**

在"详细地址"行之后、"设为默认"行之前，插入"标签"行：

```xml
    <view class="form-row">
      <text class="label">标签</text>
      <input class="input" placeholder="如：家、公司、学校" value="{{form.label}}" data-field="label" bindinput="onInput" />
    </view>
```

将"设为默认"行加上 `wx:if="{{id}}"`（新增模式隐藏，后端 `save` 强制 `isDefault=0`）：

```xml
    <view class="form-row switch-row" wx:if="{{id}}">
      <text class="label">设为默认</text>
      <switch checked="{{form.isDefault === 1}}" color="#ffd04b" bindchange="onDefaultChange" />
    </view>
```

- [ ] **Step 3: 重跑测试脚本，验证全部通过**

```bash
node miniapp/test/run-addressbook-test.js
```

预期：A 组、B 组全部 PASS，输出 `===== 结果: N 通过, 0 失败 =====`。

- [ ] **Step 4: 提交**

```bash
git add miniapp/pages/addressEdit/addressEdit.js miniapp/pages/addressEdit/addressEdit.wxml
git commit -m "feat(addressEdit): 支持标签字段，编辑改用 getById，新增模式隐藏默认开关"
```

---

### Task 4: 全量回归与收尾

**Files:**
- Modify: 无（仅验证）
- Read: 后端数据库 `address_book` 表（确认测试数据已清理）

**Interfaces:**
- Consumes: Task 1-3 全部产物

- [ ] **Step 1: 全量重跑测试脚本（复跑确认稳定）**

```bash
node miniapp/test/run-addressbook-test.js && node miniapp/test/run-addressbook-test.js
```

预期：两次均 `0 失败`，退出码 0。

- [ ] **Step 2: 核对数据库无残留测试数据**

```bash
mysql -uroot -p123456 sky_take_out -e "SELECT COUNT(*) FROM address_book WHERE user_id=1;"
```

预期：`0`（脚本末尾已删除测试地址；如有残留，手动 `DELETE FROM address_book WHERE user_id=1` 清理）。

- [ ] **Step 3: 静态核对小程序代码与后端注解一致**

逐条核对（人工/读码确认后勾选）：
- [ ] `getAddressList` → `GET /user/addressBook/list`
- [ ] `addAddress` → `POST /user/addressBook`（body）
- [ ] `getAddressById` → `GET /user/addressBook/{id}`
- [ ] `editAddress` → `PUT /user/addressBook`（body）
- [ ] `setDefaultAddress` → `PUT /user/addressBook/default`
- [ ] `deleteAddress` → `DELETE /user/addressBook?id=`（query）
- [ ] `getDefaultAddress` → `GET /user/addressBook/default`

- [ ] **Step 4: 停止后端检测实例并提交测试脚本最终版**

```bash
# 终止 8081 上的 Java 进程
netstat -ano | grep ':8081' | grep LISTENING   # 取 PID
taskkill //PID <PID> //F
```

```bash
git add -A miniapp/test
git commit -m "test: 更新地址簿联调测试脚本" 2>/dev/null || true
```

- [ ] **Step 5: 汇报结果**

汇总：修复点、测试 PASS/FAIL 统计、残留验证、需用户在微信开发者工具中人工确认的 UI 渲染项。
