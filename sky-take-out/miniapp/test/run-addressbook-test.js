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
    let path = u.pathname + (u.search || '');
    let body = null;
    if (opts.data && Object.keys(opts.data).length) {
      if (opts.method === 'GET') {
        const qs = Object.entries(opts.data).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
        path = u.pathname + '?' + qs;
      } else if (opts.method === 'DELETE') {
        const qs = Object.entries(opts.data).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
        let query = (u.search || '').replace(/^\?/, '');
        query = query ? query + '&' + qs : qs;
        path = u.pathname + (query ? '?' + query : '');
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
        let data;
        try {
          data = JSON.parse(raw || '{}');
        } catch (e) {
          opts.fail && opts.fail({ errMsg: 'non-json response' });
          return;
        }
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
      for (let i = 0; i < keys.length - 1; i++) {
        if (o[keys[i]] == null) o[keys[i]] = {};
        o = o[keys[i]];
      }
      o[keys[keys.length - 1]] = u[k];
    }); }
  });
}

async function main() {
  console.log('== A. API 层联调（api/index.js） ==');

  let recB = null;
  let cleanupId = null;
  try {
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
    cleanupId = id;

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
    recB = (listB.data || [])[0];
    cleanupId = recB.id;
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
  } finally {
    // 清理：删除测试地址（即使中间断言抛错也执行）
    if (cleanupId) await api.deleteAddress(cleanupId);
  }

  console.log(`\n===== 结果: ${PASS} 通过, ${FAIL} 失败 =====`);
  process.exit(FAIL > 0 ? 1 : 0);
}
main().catch((e) => { console.error('脚本异常:', e); process.exit(2); });
