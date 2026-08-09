Page({
  data: {
    orderId: null
  },

  onLoad(options) {
    this.setData({ orderId: options.orderId || null });
  },

  goHome() {
    wx.reLaunch({ url: '/pages/index/index' });
  },

  goOrderList() {
    wx.redirectTo({ url: '/pages/orderList/orderList' });
  }
});
