// 请求封装：自动携带 authentication 令牌，统一处理业务码
const app = getApp();

function request(options) {
  return new Promise((resolve, reject) => {
    wx.request({
      url: app.globalData.baseUrl + options.url,
      method: options.method || 'GET',
      data: options.data || {},
      header: {
        'Content-Type': 'application/json',
        'authentication': app.globalData.token || ''
      },
      success(res) {
        // 401：令牌无效，需要重新登录
        if (res.statusCode === 401) {
          wx.showToast({ title: '登录已过期，请重新登录', icon: 'none' });
          wx.removeStorageSync('token');
          app.globalData.token = '';
          reject({ code: 401, msg: '登录已过期' });
          return;
        }
        // HTTP 层错误（404/500 等）：静默拒绝，不弹业务提示
        if (res.statusCode < 200 || res.statusCode >= 300) {
          reject({ code: res.statusCode, msg: 'HTTP ' + res.statusCode });
          return;
        }
        const data = res.data;
        // 后端 Result 约定：code === 1 为成功
        if (data && (data.code === 1 || data.code === 200)) {
          resolve(data);
        } else {
          const msg = (data && data.msg) || '请求失败';
          wx.showToast({ title: msg, icon: 'none' });
          reject(data);
        }
      },
      fail() {
        // 网络层失败
        reject({ code: -1, msg: '网络请求失败' });
      }
    });
  });
}

module.exports = { request };
