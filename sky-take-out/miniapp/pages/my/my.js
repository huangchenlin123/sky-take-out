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
