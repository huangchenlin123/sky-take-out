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
