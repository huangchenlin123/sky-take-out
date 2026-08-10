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
  // 后端 ShoppingCartDTO 无 number 字段，需调用两次才能加购 2 份
  const addCart1 = await api.addShoppingCart({ dishId: 46 });
  const addCart2 = await api.addShoppingCart({ dishId: 46 });
  assert('准备: 加购王老吉x2', addCart1.code === 1 && addCart2.code === 1);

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
  // 后端无删除订单接口，下单测试产生的 orders/order_detail 行需手动清理: DELETE FROM orders; DELETE FROM order_detail;
  const l = await api.getAddressList();
  for (const a of (l.data || [])) { try { await api.deleteAddress(a.id); } catch (e) {} }

  console.log(`\n===== 结果: ${PASS} 通过, ${FAIL} 失败 =====`);
  process.exit(FAIL > 0 ? 1 : 0);
}
main().catch((e) => { console.error('脚本异常:', e); process.exit(2); });
