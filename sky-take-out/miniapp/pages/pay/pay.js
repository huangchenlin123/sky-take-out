const api = require('../../api/index');

Page({
  data: {
    orderId: null,
    amount: '0.00',
    paying: false
  },

  onLoad(options) {
    this.setData({
      orderId: options.orderId || null,
      amount: options.amount || '0.00'
    });
  },

  // 模拟支付：直接标记支付成功（后端支付接口实现后对接 wx.requestPayment）
  pay() {
    if (this.data.paying) return;
    this.setData({ paying: true });
    wx.showLoading({ title: '支付中...' });

    if (!this.data.orderId) {
      wx.hideLoading();
      this.setData({ paying: false });
      wx.redirectTo({ url: '/pages/paySuccess/paySuccess' });
      return;
    }

    api.payOrder({ id: this.data.orderId })
      .then(() => {
        wx.hideLoading();
        wx.redirectTo({ url: `/pages/paySuccess/paySuccess?orderId=${this.data.orderId}` });
      })
      .catch(() => {
        wx.hideLoading();
        this.setData({ paying: false });
        // 后端未实现支付时，直接进入成功页
        wx.redirectTo({ url: `/pages/paySuccess/paySuccess?orderId=${this.data.orderId}` });
      });
  }
});
