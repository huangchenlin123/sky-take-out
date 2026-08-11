const api = require('../../api/index');

Page({
  data: {
    orderNumber: null,
    amount: '0.00',
    paying: false
  },

  onLoad(options) {
    this.setData({
      orderNumber: options.orderNumber || null,
      amount: options.amount || '0.00'
    });
  },

  // 支付：后端已降级为直接返回支付成功，此处调用后跳转支付成功页
  pay() {
    if (this.data.paying) return;
    this.setData({ paying: true });
    wx.showLoading({ title: '支付中...' });

    if (!this.data.orderNumber) {
      wx.hideLoading();
      this.setData({ paying: false });
      wx.redirectTo({ url: '/pages/paySuccess/paySuccess' });
      return;
    }

    api.payOrder({ orderNumber: this.data.orderNumber, payMethod: 1 })
      .then(() => {
        wx.hideLoading();
        wx.redirectTo({ url: `/pages/paySuccess/paySuccess?orderNumber=${this.data.orderNumber}` });
      })
      .catch(() => {
        wx.hideLoading();
        this.setData({ paying: false });
        wx.redirectTo({ url: `/pages/paySuccess/paySuccess?orderNumber=${this.data.orderNumber}` });
      });
  }
});
